const Post = require('../models/Post');
const Comment = require('../models/Comment');
const User = require('../models/User');
const Notification = require('../models/Notification');
const Report = require('../models/Report');
const { sendNotificationToUser } = require('../socket');
const { sendWebPushNotification } = require('../utils/webPush');
const { hasPermission, canDeletePost } = require('../config/permissions');
const mongoose = require('mongoose');

const isDbConnected = () => mongoose.connection.readyState === 1;

// Helper to extract @mentions from post content
const extractMentions = (text) => {
  if (!text) return [];
  const matches = text.match(/@([a-zA-Z0-9_]+)/g);
  if (!matches) return [];
  return matches.map(m => m.replace('@', '').toLowerCase());
};

// Helper to notify mentioned users
const sendMentionNotifications = async (text, senderUser, targetPost, isComment = false) => {
  if (!text) return;
  const mentionMatches = text.match(/@([a-zA-Z0-9_\.\-]+)/g);
  if (!mentionMatches || mentionMatches.length === 0) return;

  const handles = [...new Set(mentionMatches.map(m => m.substring(1)))];
  const { createAppNotification } = require('../services/notificationService');

  for (const handle of handles) {
    const mentionedUser = await User.findOne({
      $or: [
        { username: new RegExp(`^${handle}$`, 'i') },
        { email: new RegExp(`^${handle}@`, 'i') },
        { email: new RegExp(`^${handle}`, 'i') },
        { fullName: new RegExp(handle.replace(/_/g, ' '), 'i') }
      ]
    });

    if (mentionedUser && mentionedUser._id.toString() !== senderUser._id.toString()) {
      try {
        await createAppNotification({
          recipient: mentionedUser._id,
          sender: senderUser._id,
          type: 'MENTION',
          title: 'Mentioned You',
          content: `${senderUser.fullName || 'Campus Member'} mentioned you in a ${isComment ? 'comment' : 'post'}.`,
          link: `/posts/${targetPost._id}`,
          entityType: 'post',
          entityId: targetPost._id
        });
      } catch (err) {
        console.warn('Mention notification error:', err.message);
      }
    }
  }
};

// Multi-Tier Institutional Priority Ranking Score Calculation
const calculatePriorityScore = (post, user) => {
  let score = 0;

  // 1. Important Institution / Placement notices (Tier 1: +100 pts)
  const isInstitutional =
    post.isOfficial ||
    post.postType === 'announcement' ||
    post.postType === 'placement' ||
    ['management', 'department', 'faculty'].includes(post.authorRole);

  if (isInstitutional) {
    score += 100;
  }

  // 2. Posts from followed users / communities (Tier 2: +60 pts)
  const authorIdStr = post.author?._id ? post.author._id.toString() : post.author?.toString();
  if (user && user.following && authorIdStr && user.following.some(fId => fId.toString() === authorIdStr)) {
    score += 60;
  }

  // 3. Department posts matching user's department (Tier 3: +40 pts)
  if (
    user &&
    user.department &&
    post.department &&
    (post.department.toLowerCase().includes(user.department.toLowerCase()) ||
     user.department.toLowerCase().includes(post.department.toLowerCase()))
  ) {
    score += 40;
  }

  // 4. Student Achievements (Hackathon wins, project showcases) (Tier 4: +30 pts)
  if (post.postType === 'achievement') {
    score += 30;
  }

  // Base score
  score += 10;

  // Recency Decay: Gradually reduces score for older posts over 48h
  const ageHours = (Date.now() - new Date(post.createdAt).getTime()) / (1000 * 60 * 60);
  const decay = Math.min(40, Math.floor(ageHours / 3));
  score -= decay;

  return score;
};

// @desc    Get Feed Posts with Priority Ranking and Visibility Filtering
// @route   GET /api/posts
const getPosts = async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({ success: false, message: 'Database connecting...' });
    }

    const { tab } = req.query;
    const user = req.user;
    let query = { isDeleted: { $ne: true }, isArchived: { $ne: true } };

    if (tab === 'official' || tab === 'placements') {
      query.$or = [
        { isOfficial: true },
        { postType: 'placement' },
        { postType: 'announcement' },
        { authorRole: { $in: ['management', 'department', 'faculty'] } }
      ];
    } else if (tab === 'department') {
      if (user && user.department) {
        query.$or = [
          { department: { $regex: user.department, $options: 'i' } },
          { tag: { $regex: user.department, $options: 'i' } }
        ];
      }
    } else if (tab === 'following') {
      query.author = { $in: user?.following || [] };
    } else if (tab === 'saved') {
      query.savedBy = user?._id;
    }

    let posts = await Post.find(query)
      .populate('author', 'fullName email username avatarUrl role department titleOrDesignation rollNo')
      .populate({
        path: 'originalPost',
        populate: [
          { path: 'author', select: 'fullName email username avatarUrl role department titleOrDesignation rollNo' },
          { path: 'organization', select: 'name code avatarUrl type' }
        ]
      })
      .sort({ createdAt: -1 })
      .limit(100);

    // Filter Visibility based on user role and relations
    const visiblePosts = posts.filter(p => {
      if (p.isDeleted || p.isArchived) return false;
      if (!p.visibility || p.visibility === 'institution') return true;

      const authorIdStr = p.author?._id ? p.author._id.toString() : p.author?.toString();
      const isAuthor = user && authorIdStr === user._id.toString();
      if (isAuthor) return true;

      if (p.visibility === 'department') {
        return user && user.department && p.department &&
          (p.department.toLowerCase() === user.department.toLowerCase() ||
           p.department.toLowerCase().includes(user.department.toLowerCase()));
      }

      if (p.visibility === 'personal') {
        return user && user.following && authorIdStr && user.following.some(fId => fId.toString() === authorIdStr);
      }

      return true;
    });

    // Apply Priority Ranking for 'all' tab
    let rankedPosts = visiblePosts;
    if (!tab || tab === 'all') {
      rankedPosts = visiblePosts.sort((a, b) => calculatePriorityScore(b, user) - calculatePriorityScore(a, user));
    }

    // Attach viewer-specific permissions and flags
    const formattedPosts = rankedPosts.map(p => {
      const pObj = p.toObject ? p.toObject() : p;
      const authorIdStr = p.author?._id ? p.author._id.toString() : p.author?.toString();
      const isAuthor = user && authorIdStr === user._id.toString();
      const isDeptModerator = user && ['staff', 'faculty'].includes(user.role) &&
        p.department && user.department && p.department.toLowerCase().includes(user.department.toLowerCase());
      const isPlatformAdmin = user && user.role === 'admin';

      const canEdit = isAuthor;
      const canDelete = isAuthor || isDeptModerator || isPlatformAdmin;

      const isLiked = user && p.likes ? p.likes.some(id => id.toString() === user._id.toString()) : false;
      const isSaved = user && p.savedBy ? p.savedBy.some(id => id.toString() === user._id.toString()) : false;
      const isReposted = user && p.reposts ? p.reposts.some(id => id.toString() === user._id.toString()) : false;
      const likesCount = p.likes ? p.likes.length : 0;
      const repostsCount = p.reposts ? p.reposts.length : 0;
      const commentsCount = p.repliesCount || 0;

      return {
        ...pObj,
        likesCount,
        commentsCount,
        repostsCount,
        isLiked,
        isSaved,
        isBookmarked: isSaved,
        isReposted,
        canEdit,
        canDelete
      };
    });

    return res.status(200).json({
      success: true,
      count: formattedPosts.length,
      posts: formattedPosts
    });
  } catch (error) {
    console.error('Error fetching posts:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Create a new post with category, media, mentions, documents, poll, event and visibility
// @route   POST /api/posts
const createPost = async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({ success: false, message: 'Database connecting...' });
    }

    const { content, tag, postType, mediaUrl, videoUrl, department, visibility, documents, poll, event, structuredMentions, postedAsType, organizationId, postedAsName } = req.body;
    let rawContent = (typeof content === 'string' ? content : String(content || '')).trim();

    const user = req.user;

    const OrganizationMembership = require('../models/OrganizationMembership');
    const Organization = require('../models/Organization');

    const validRoles = ['student', 'staff', 'faculty', 'alumni', 'department', 'club', 'placement', 'management', 'admin'];

    let finalAuthorName = user.fullName || `${user.firstName || ''} ${user.lastName || ''}`.trim() || 'Campus Member';
    let finalAuthorHandle = user.email ? user.email.split('@')[0] : 'hive_user';
    let finalAuthorRole = validRoles.includes(user.role) ? user.role : 'student';
    let finalAuthorAvatar = user.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${user.email || 'user'}`;
    let targetOrgId = null;
    let isPostedAsOrg = false;

    if (postedAsType === 'organization' && (organizationId || department)) {
      let org = null;
      if (organizationId) {
        org = await Organization.findById(organizationId);
      } else if (department) {
        org = await Organization.findOne({
          $or: [
            { name: new RegExp(`^${department.trim()}$`, 'i') },
            { department: new RegExp(`^${department.trim()}$`, 'i') }
          ]
        });
      }

      if (org) {
        const { isOrgAdmin } = require('../middleware/roleMiddleware');
        const hasOrgAdminAccess = await isOrgAdmin(user._id, org._id);
        const membership = await OrganizationMembership.findOne({ user: user._id, organization: org._id, status: 'active' });
        const hasOrgPostPerm = membership && (membership.permissions.includes('post_as_organization') || membership.permissions.includes('create_department_post') || membership.role === 'admin' || membership.role === 'management');

        if (hasOrgAdminAccess || hasOrgPostPerm) {
          isPostedAsOrg = true;
          targetOrgId = org._id;
          finalAuthorName = postedAsName || org.name;
          finalAuthorHandle = org.code ? org.code.toLowerCase() : org.name.toLowerCase().replace(/[^a-z0-9]/g, '_');
          finalAuthorRole = org.type === 'department' ? 'department' : org.type === 'club' ? 'club' : 'management';
          finalAuthorAvatar = org.avatarUrl || finalAuthorAvatar;
        } else {
          return res.status(403).json({
            success: false,
            message: `Forbidden: You do not have permission to post on behalf of "${org.name}".`
          });
        }
      }
    }

    // CRITICAL RULE FOR EVENT POSTS: Must begin with "Event:"
    if (postType === 'event' || event?.title) {
      const eventTitle = event?.title || 'Campus Event';
      if (!rawContent.startsWith('Event:')) {
        rawContent = `Event: ${eventTitle}\n\n${rawContent}`.trim();
      }
    }

    if (!rawContent && (!documents || documents.length === 0) && (!poll || !poll.question) && (!event || !event.title) && !mediaUrl) {
      return res.status(400).json({ success: false, message: 'Post content or attachment is required' });
    }

    // Poll Validation
    if (postType === 'poll' || (poll && poll.question)) {
      if (!poll || !poll.question || !poll.options || poll.options.length < 2) {
        return res.status(400).json({ success: false, message: 'Poll post requires a question and at least two options.' });
      }
    }

    // Event Validation
    const { parseEventDateTime } = require('../services/eventScheduler');
    const eventDateValue = event?.date || event?.eventDate;
    let parsedStartDate = null;
    let parsedEndDate = null;

    if (postType === 'event' || (event && event.title)) {
      if (!event || !event.title || !eventDateValue) {
        return res.status(400).json({ success: false, message: 'Event post requires an event title and date.' });
      }

      parsedStartDate = event.startDate ? new Date(event.startDate) : parseEventDateTime(eventDateValue, event.startTime);
      if (event.endDate) {
        parsedEndDate = new Date(event.endDate);
      } else if (event.endTime || event.endDateValue) {
        parsedEndDate = parseEventDateTime(event.endDateValue || eventDateValue, event.endTime);
      } else {
        parsedEndDate = new Date(parsedStartDate.getTime() + 2 * 60 * 60 * 1000);
      }

      if (!parsedStartDate || isNaN(parsedStartDate.getTime())) {
        parsedStartDate = new Date(eventDateValue);
      }
      if (!parsedEndDate || isNaN(parsedEndDate.getTime())) {
        parsedEndDate = new Date(parsedStartDate.getTime() + 2 * 60 * 60 * 1000);
      }

      if (parsedEndDate <= parsedStartDate) {
        return res.status(400).json({ success: false, message: 'Event end time must be after start time.' });
      }
    }

    // PBAC Guard: Only department, faculty, placement, or management/admin can publish official announcements/placement notices
    if ((postType === 'announcement' || postType === 'placement') &&
        !hasPermission(finalAuthorRole, 'post:create_department') &&
        !hasPermission(finalAuthorRole, 'post:create_announcement') &&
        !hasPermission(finalAuthorRole, 'post:create_placement')) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Official campus announcements and placement notices can only be published by department, faculty, placement leads, or admin.'
      });
    }

    const { saveMediaBuffer } = require('./mediaController');

    const safeMediaUrl = mediaUrl ? saveMediaBuffer(mediaUrl, 'image_upload.jpg', 'image') : '';
    const safeVideoUrl = videoUrl ? saveMediaBuffer(videoUrl, 'video_upload.mp4', 'video') : '';

    const incomingMediaUrls = Array.isArray(req.body.mediaUrls) ? req.body.mediaUrls : [];
    let safeMediaUrls = incomingMediaUrls.map((u, i) => saveMediaBuffer(u, `image_${i + 1}.jpg`, 'image')).filter(Boolean);
    if (safeMediaUrls.length === 0 && safeMediaUrl) {
      safeMediaUrls = [safeMediaUrl];
    }

    const isOfficial =
      ['management', 'department', 'faculty'].includes(finalAuthorRole) &&
      (postType === 'announcement' || postType === 'placement');

    const mediaType = safeVideoUrl ? 'video' : (safeMediaUrls.length > 0 ? 'image' : 'none');
    let mentions = extractMentions(rawContent);

    // Resolve and Validate Mentions against User database
    const resolvedStructuredMentions = [];
    const processedUserIds = new Set();

    if (Array.isArray(structuredMentions)) {
      for (const m of structuredMentions) {
        if (!m) continue;
        const targetId = m.userId || m.targetId || m._id;
        const targetType = m.targetType || m.type || 'user';

        if (targetType === 'user' && targetId && mongoose.Types.ObjectId.isValid(targetId)) {
          const matchedUser = await User.findById(targetId).select('_id fullName username email role avatarUrl isActive');
          if (matchedUser && matchedUser.isActive !== false) {
            const uIdStr = matchedUser._id.toString();
            if (!processedUserIds.has(uIdStr)) {
              processedUserIds.add(uIdStr);
              resolvedStructuredMentions.push({
                type: 'mention',
                userId: matchedUser._id,
                targetType: 'user',
                targetId: uIdStr,
                displayName: matchedUser.fullName || matchedUser.username || 'User',
                handle: matchedUser.username || (matchedUser.email ? matchedUser.email.split('@')[0] : 'user')
              });
            }
          }
        } else if (targetType === 'organization' || targetType === 'community') {
          resolvedStructuredMentions.push({
            type: 'mention',
            targetType,
            targetId: String(targetId),
            displayName: m.displayName || m.name || 'Organization',
            handle: m.handle || m.code || ''
          });
        }
      }
    }

    // Resolve any inline @mentions in rawContent against User collection
    const rawMentionMatches = rawContent.match(/@([a-zA-Z0-9_\.\-]+)/g) || [];
    for (const matchText of rawMentionMatches) {
      const handle = matchText.substring(1).trim();
      if (!handle) continue;

      const matchedUser = await User.findOne({
        $or: [
          { username: new RegExp(`^${handle}$`, 'i') },
          { email: new RegExp(`^${handle}@`, 'i') },
          { email: new RegExp(`^${handle}$`, 'i') },
          { fullName: new RegExp(`^${handle.replace(/_/g, ' ')}$`, 'i') }
        ],
        isActive: { $ne: false }
      }).select('_id fullName username email role avatarUrl');

      if (matchedUser) {
        const uIdStr = matchedUser._id.toString();
        if (!processedUserIds.has(uIdStr)) {
          processedUserIds.add(uIdStr);
          resolvedStructuredMentions.push({
            type: 'mention',
            userId: matchedUser._id,
            targetType: 'user',
            targetId: uIdStr,
            displayName: matchedUser.fullName || matchedUser.username || 'User',
            handle: matchedUser.username || (matchedUser.email ? matchedUser.email.split('@')[0] : 'user')
          });
        }
      }
    }

    mentions = Array.from(new Set([...mentions, ...resolvedStructuredMentions.map(m => m.handle || m.displayName).filter(Boolean)]));

    const validPostTypes = ['general', 'announcement', 'placement', 'achievement', 'department', 'event', 'image', 'video', 'document', 'poll'];
    let safePostType = validPostTypes.includes(postType) ? postType : 'general';
    if (safeVideoUrl && safePostType === 'general') {
      safePostType = 'video';
    } else if (documents && documents.length > 0 && safePostType === 'general') {
      safePostType = 'document';
    } else if (poll && poll.question && safePostType === 'general') {
      safePostType = 'poll';
    } else if (event && event.title && safePostType === 'general') {
      safePostType = 'event';
    } else if (safeMediaUrl && safePostType === 'general') {
      safePostType = 'image';
    }

    // Format poll options for MongoDB schema
    let formattedPoll = null;
    if (poll && poll.question) {
      formattedPoll = {
        question: poll.question.trim(),
        options: poll.options.map(opt => ({
          optionText: typeof opt === 'string' ? opt.trim() : (opt.optionText || opt.text || '').trim(),
          votes: []
        })),
        expiresAt: poll.expiresAt || null,
        allowMultiple: !!poll.allowMultiple
      };
    }

    // Format event for MongoDB schema
    let formattedEvent = null;
    if (event && event.title) {
      formattedEvent = {
        title: event.title.trim(),
        description: (event.description || '').trim(),
        date: eventDateValue,
        startTime: event.startTime || '',
        endTime: event.endTime || '',
        startDate: parsedStartDate,
        endDate: parsedEndDate,
        status: 'upcoming',
        location: event.location || 'Campus Main Auditorium',
        organizer: event.organizer || finalAuthorName,
        image: event.image || '',
        interestedUsers: []
      };
    }

    const incomingDocs = Array.isArray(documents) ? documents : (req.body.document ? [req.body.document] : []);
    const formattedDocs = incomingDocs.map(doc => {
      const docUrl = saveMediaBuffer(doc.url || doc.originalUrl || doc.link || '', doc.filename || doc.fileName || doc.name || 'document.pdf', 'document');
      const rawPages = Array.isArray(doc.pages) ? doc.pages : [];
      const formattedPages = rawPages.map((p, idx) => ({
        pageNumber: p.pageNumber || idx + 1,
        previewUrl: saveMediaBuffer(p.previewUrl || p.url || '', `page_${idx + 1}.jpg`, 'image')
      }));
      return {
        url: docUrl,
        filename: doc.filename || doc.fileName || doc.name || 'Document.pdf',
        mimeType: doc.mimeType || doc.type || 'application/pdf',
        size: doc.size || 0,
        pageCount: doc.pageCount || (formattedPages.length > 0 ? formattedPages.length : 1),
        pages: formattedPages
      };
    });

    const newPost = await Post.create({
      author: user._id,
      createdBy: user._id,
      authorName: finalAuthorName,
      authorHandle: finalAuthorHandle,
      authorRole: finalAuthorRole,
      authorAvatar: finalAuthorAvatar,
      organization: targetOrgId,
      postedAsType: isPostedAsOrg ? 'organization' : 'user',
      postedAsName: isPostedAsOrg ? finalAuthorName : '',
      content: rawContent,
      tag: tag || (safePostType === 'placement' ? 'Placement Drive' : safePostType === 'achievement' ? 'Student Achievement' : safePostType === 'announcement' ? 'Campus Announcement' : safePostType === 'event' ? 'Campus Event' : safePostType === 'poll' ? 'Campus Poll' : safePostType === 'document' ? 'Study Resource' : safePostType === 'video' ? 'Campus Video' : 'Campus Update'),
      postType: safePostType,
      isOfficial: isOfficial || isPostedAsOrg,
      department: department || user.department || '',
      visibility: ['institution', 'department', 'personal', 'community'].includes(visibility) ? visibility : 'institution',
      mediaType,
      mediaUrl: safeMediaUrls[0] || safeMediaUrl,
      mediaUrls: safeMediaUrls,
      videoUrl: safeVideoUrl,
      documents: formattedDocs,
      poll: formattedPoll,
      event: formattedEvent,
      mentions,
      structuredMentions: resolvedStructuredMentions
    });

    if (formattedEvent && formattedEvent.title) {
      try {
        const Event = require('../models/Event');
        await Event.create({
          title: formattedEvent.title,
          description: formattedEvent.description || formattedEvent.title,
          coverImage: formattedEvent.image || '',
          organizer: formattedEvent.organizer || finalAuthorName,
          organization: targetOrgId || null,
          postedAsType: isPostedAsOrg ? 'organization' : 'user',
          postedAsName: isPostedAsOrg ? finalAuthorName : '',
          createdBy: user._id,
          eventType: 'other',
          startDate: parsedStartDate,
          endDate: parsedEndDate,
          date: formattedEvent.date || '',
          time: formattedEvent.startTime ? `${formattedEvent.startTime}${formattedEvent.endTime ? ` - ${formattedEvent.endTime}` : ''}` : '',
          location: formattedEvent.location || 'Campus Main Auditorium',
          visibility: ['institution', 'department', 'personal', 'community'].includes(visibility) ? visibility : 'institution',
          department: department || user.department || '',
          status: 'published',
          associatedPost: newPost._id
        });
      } catch (evtSyncErr) {
        console.warn('Could not sync Event document from event post:', evtSyncErr.message);
      }
    }

    sendMentionNotifications(rawContent, user, newPost, false);

    // Send notifications to followers of author for relevant public posts / events (Sections 11 & 12)
    try {
      if (newPost.visibility === 'institution' || newPost.visibility === 'department') {
        const authorWithFollowers = await User.findById(user._id).select('followers fullName');
        const followers = authorWithFollowers?.followers || [];
        const isEvent = safePostType === 'event' || (formattedEvent && formattedEvent.title);

        for (const followerId of followers) {
          if (followerId.toString() === user._id.toString()) continue;

          // Department check if visibility is department
          if (newPost.visibility === 'department') {
            const followerUser = await User.findById(followerId).select('department');
            if (!followerUser?.department || followerUser.department.toLowerCase().trim() !== (newPost.department || user.department || '').toLowerCase().trim()) {
              continue;
            }
          }

          const notifTitle = isEvent ? 'New Event from Following' : 'New Post from Following';
          const notifContent = isEvent
            ? `${finalAuthorName} published an event: "${formattedEvent?.title || newPost.tag || 'New Event'}"`
            : `${finalAuthorName} published a new post: "${(rawContent || '').substring(0, 45)}"`;

          const { createAppNotification } = require('../services/notificationService');
          await createAppNotification({
            recipient: followerId,
            sender: user._id,
            type: isEvent ? 'EVENT' : 'POST',
            title: notifTitle,
            content: notifContent,
            link: `/posts/${newPost._id}`,
            entityType: 'post',
            entityId: newPost._id.toString(),
            eventKey: `follower-post-${newPost._id}-${followerId.toString()}`
          });
        }
      }
    } catch (followerNotifErr) {
      console.warn('Error notifying followers of new post:', followerNotifErr.message);
    }

    return res.status(201).json({
      success: true,
      message: 'Post created successfully',
      post: {
        ...newPost.toObject(),
        canEdit: true,
        canDelete: true,
        isLiked: false,
        isSaved: false
      }
    });
  } catch (error) {
    console.error('Error creating post:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Edit an existing post (Author only)
// @route   PUT /api/posts/:id
const editPost = async (req, res) => {
  try {
    const { content, tag, postType, mediaUrl, videoUrl, visibility } = req.body;
    const post = await Post.findById(req.params.id);

    if (!post) {
      return res.status(404).json({ success: false, message: 'Post not found' });
    }

    // Ownership check: only the author can edit post content
    if (post.author.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Unauthorized: You can only edit your own posts.' });
    }

    if (content !== undefined) {
      post.content = content.trim();
      post.mentions = extractMentions(content);
    }
    if (tag !== undefined) post.tag = tag;
    if (postType !== undefined) post.postType = postType;
    if (mediaUrl !== undefined) post.mediaUrl = mediaUrl;
    if (videoUrl !== undefined) post.videoUrl = videoUrl;
    if (visibility !== undefined) post.visibility = visibility;

    post.mediaType = post.videoUrl ? 'video' : (post.mediaUrl ? 'image' : 'none');
    post.isEdited = true;

    await post.save();

    return res.status(200).json({
      success: true,
      message: 'Post updated successfully',
      post
    });
  } catch (error) {
    console.error('Error editing post:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Delete a post (Author or Scoped Department/Community Moderator)
// @route   DELETE /api/posts/:id
const deletePost = async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) {
      return res.status(404).json({ success: false, message: 'Post not found' });
    }

    const user = req.user;
    const isAuthor = post.author.toString() === user._id.toString();
    const isDeptModerator = ['staff', 'faculty'].includes(user.role) &&
      post.department && user.department &&
      post.department.toLowerCase().includes(user.department.toLowerCase());
    const isPlatformAdmin = user.role === 'admin';

    if (!canDeletePost(user, post) && !isDeptModerator && !isPlatformAdmin) {
      return res.status(403).json({ success: false, message: 'Unauthorized: You do not have permission to delete this post.' });
    }

    await Post.findByIdAndDelete(req.params.id);
    await Comment.deleteMany({ post: req.params.id });

    return res.status(200).json({
      success: true,
      message: isAuthor ? 'Your post was deleted successfully.' : 'Post moderated and deleted from department feed.'
    });
  } catch (error) {
    console.error('Error deleting post:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Toggle Like on a post
// @route   POST /api/posts/:id/like
const toggleLike = async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) {
      return res.status(404).json({ success: false, message: 'Post not found' });
    }

    const userId = req.user._id;
    const isLiked = post.likes.some(id => id.toString() === userId.toString());

    if (isLiked) {
      post.likes = post.likes.filter(id => id.toString() !== userId.toString());
    } else {
      post.likes.push(userId);

      // Trigger notification for post author if liker is not author
      const postAuthorId = post.author?._id ? post.author._id.toString() : post.author?.toString();
      if (postAuthorId && postAuthorId !== userId.toString()) {
        const { createAppNotification } = require('../services/notificationService');
        await createAppNotification({
          recipient: postAuthorId,
          sender: userId,
          type: 'POST_LIKE',
          priority: 'low',
          title: 'New Like',
          content: `${req.user.fullName || 'Campus Member'} liked your post.`,
          link: `/posts/${post._id}`,
          entityType: 'post',
          entityId: post._id
        }).catch(err => console.warn('Like notification notice:', err.message));
      }
    }

    await post.save();

    // Broadcast Real-time Like update via Socket.IO
    try {
      const { getIO } = require('../socket');
      const io = getIO();
      if (io) {
        io.emit('post:like-updated', {
          postId: post._id.toString(),
          likeCount: post.likes.length,
          likesCount: post.likes.length,
          userId: userId.toString(),
          isLiked: !isLiked
        });
      }
    } catch (sErr) {
      console.warn('Socket like-updated emit error:', sErr.message);
    }

    return res.status(200).json({
      success: true,
      isLiked: !isLiked,
      likesCount: post.likes.length
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Toggle Save / Bookmark on a post
// @route   POST /api/posts/:id/save
const toggleSavePost = async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);
    const user = await User.findById(req.user._id);

    if (!post || !user) {
      return res.status(404).json({ success: false, message: 'Post or user not found' });
    }

    const userId = user._id;
    const isSaved = post.savedBy && post.savedBy.some(id => id.toString() === userId.toString());

    if (isSaved) {
      post.savedBy = post.savedBy.filter(id => id.toString() !== userId.toString());
      user.savedPosts = (user.savedPosts || []).filter(id => id.toString() !== post._id.toString());
    } else {
      if (!post.savedBy) post.savedBy = [];
      if (!user.savedPosts) user.savedPosts = [];
      post.savedBy.push(userId);
      user.savedPosts.push(post._id);
    }

    await post.save();
    await user.save();

    // Broadcast Real-time Save update via Socket.IO
    try {
      const { getIO } = require('../socket');
      const io = getIO();
      if (io) {
        io.emit('post:save-updated', {
          postId: post._id.toString(),
          userId: userId.toString(),
          isSaved: !isSaved,
          isBookmarked: !isSaved
        });
      }
    } catch (sErr) {
      console.warn('Socket save-updated emit error:', sErr.message);
    }

    return res.status(200).json({
      success: true,
      isSaved: !isSaved,
      isBookmarked: !isSaved,
      message: !isSaved ? 'Post saved to your bookmarks' : 'Post removed from bookmarks'
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Report Post for Moderation
// @route   POST /api/posts/:id/report
const reportPost = async (req, res) => {
  try {
    const { reason } = req.body;
    if (!reason || !reason.trim()) {
      return res.status(400).json({ success: false, message: 'Please provide a reason for reporting.' });
    }

    const post = await Post.findById(req.params.id);
    if (!post) {
      return res.status(404).json({ success: false, message: 'Post not found' });
    }

    if (!post.reports) post.reports = [];
    post.reports.push({
      user: req.user._id,
      reason: reason.trim(),
      date: new Date()
    });

    await post.save();

    // Create central Report document for admin moderation portal
    await Report.create({
      reporter: req.user._id,
      post: post._id,
      reason: reason.trim(),
      status: 'pending'
    });

    return res.status(200).json({
      success: true,
      message: 'Report submitted to campus moderators for review. Thank you for keeping Hive safe!'
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Toggle Repost
// @route   POST /api/posts/:id/repost
const toggleRepost = async (req, res) => {
  try {
    const { commentary } = req.body || {};
    const targetPost = await Post.findById(req.params.id);
    if (!targetPost) {
      return res.status(404).json({ success: false, message: 'Post not found' });
    }

    const userId = req.user._id;
    const user = req.user;

    // Prevent reposting a repost directly - reference the true original post
    const trueOriginalPostId = targetPost.isRepost && targetPost.originalPost ? targetPost.originalPost : targetPost._id;
    const originalPostDoc = await Post.findById(trueOriginalPostId);
    if (!originalPostDoc) {
      return res.status(404).json({ success: false, message: 'Original post no longer exists' });
    }

    // Check visibility permissions before allowing reposting
    if (originalPostDoc.visibility === 'department') {
      const isAllowedDept = user.department && originalPostDoc.department &&
        (originalPostDoc.department.toLowerCase() === user.department.toLowerCase() ||
         originalPostDoc.department.toLowerCase().includes(user.department.toLowerCase()));
      if (!isAllowedDept && user.role !== 'management') {
        return res.status(403).json({ success: false, message: 'Forbidden: You do not have permission to repost content from another department.' });
      }
    } else if (originalPostDoc.visibility === 'personal') {
      const origAuthorIdStr = originalPostDoc.author?._id ? originalPostDoc.author._id.toString() : originalPostDoc.author?.toString();
      const isFollowingAuthor = user.following && origAuthorIdStr && user.following.some(fId => fId.toString() === origAuthorIdStr);
      if (!isFollowingAuthor && origAuthorIdStr !== userId.toString()) {
        return res.status(403).json({ success: false, message: 'Forbidden: You do not have permission to repost private content.' });
      }
    }

    const alreadyReposted = originalPostDoc.reposts.some(id => id.toString() === userId.toString());

    if (alreadyReposted) {
      // Un-repost: pull userId from reposts array and delete user's repost post document
      originalPostDoc.reposts = originalPostDoc.reposts.filter(id => id.toString() !== userId.toString());
      await originalPostDoc.save();

      await Post.findOneAndDelete({ author: userId, isRepost: true, originalPost: originalPostDoc._id });

      return res.status(200).json({
        success: true,
        isReposted: false,
        repostsCount: originalPostDoc.reposts.length,
        message: 'Repost removed'
      });
    } else {
      // Repost: push userId to reposts array and create a new Post document for feed rendering
      originalPostDoc.reposts.push(userId);
      await originalPostDoc.save();

      const newRepostPost = await Post.create({
        author: userId,
        authorName: user.fullName || `${user.firstName || ''} ${user.lastName || ''}`.trim() || 'Campus Member',
        authorHandle: user.email ? user.email.split('@')[0] : 'hive_user',
        authorRole: user.role || 'student',
        authorAvatar: user.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${user.email || 'user'}`,
        content: commentary || `Reposted post by ${originalPostDoc.authorName}`,
        commentary: commentary || '',
        isRepost: true,
        originalPost: originalPostDoc._id,
        tag: originalPostDoc.tag || 'Campus Update',
        postType: originalPostDoc.postType || 'general',
        visibility: originalPostDoc.visibility || 'institution',
        organization: originalPostDoc.organization || null,
        department: user.department || originalPostDoc.department || ''
      });

      // Send notification to original author
      const origAuthorId = originalPostDoc.author?._id ? originalPostDoc.author._id.toString() : originalPostDoc.author?.toString();
      if (origAuthorId && origAuthorId !== userId.toString()) {
        try {
          const notif = await Notification.create({
            recipient: origAuthorId,
            sender: userId,
            senderName: user.fullName || 'Campus Member',
            senderAvatar: user.avatarUrl,
            type: 'POST_REPOST',
            title: 'Post Reposted',
            content: `${user.fullName || 'Campus Member'} reposted your post.`,
            link: `/posts/${originalPostDoc._id}`,
            targetPost: originalPostDoc._id
          });
          if (notif) {
            sendNotificationToUser(origAuthorId, notif);
            sendWebPushNotification(origAuthorId, notif);
          }
        } catch (nErr) {
          console.warn('Repost notification error:', nErr.message);
        }
      }

      // Populate originalPost details for returned post object
      const populatedRepost = await Post.findById(newRepostPost._id).populate({
        path: 'originalPost',
        populate: [
          { path: 'author', select: 'fullName email username avatarUrl role department titleOrDesignation rollNo' },
          { path: 'organization', select: 'name code avatarUrl type' }
        ]
      });

      return res.status(200).json({
        success: true,
        isReposted: true,
        repostsCount: originalPostDoc.reposts.length,
        repostPost: {
          ...populatedRepost.toObject(),
          isLiked: false,
          isSaved: false,
          isReposted: true,
          repostsCount: originalPostDoc.reposts.length,
          likesCount: 0,
          commentsCount: 0,
          canEdit: true,
          canDelete: true
        },
        message: 'Post reposted successfully'
      });
    }
  } catch (error) {
    console.error('Error in toggleRepost:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Add Comment or Reply to Post
// @route   POST /api/posts/:id/comments
const addComment = async (req, res) => {
  try {
    const { text, content, parentComment, parentCommentId, replyToId, structuredMentions } = req.body;
    const commentText = (text || content || '').trim();
    if (!commentText) {
      return res.status(400).json({ success: false, message: 'Comment text is required' });
    }

    const post = await Post.findById(req.params.id);
    if (!post) {
      return res.status(404).json({ success: false, message: 'Post not found' });
    }

    const user = req.user;
    const authorHandle = user.email ? user.email.split('@')[0] : 'hive_user';

    // Check if replying to a specific parent comment
    let parentCommentDoc = null;
    const targetParentId = parentComment || parentCommentId || replyToId;
    if (targetParentId && mongoose.Types.ObjectId.isValid(targetParentId)) {
      parentCommentDoc = await Comment.findOne({ _id: targetParentId, post: post._id });
    }

    const comment = await Comment.create({
      post: post._id,
      parentComment: parentCommentDoc ? parentCommentDoc._id : null,
      user: user._id,
      authorName: user.fullName || 'Academic Member',
      authorHandle,
      authorAvatar: user.avatarUrl,
      text: commentText,
      mentions: extractMentions(commentText),
      structuredMentions: Array.isArray(structuredMentions) ? structuredMentions : []
    });

    post.repliesCount = (post.repliesCount || 0) + 1;
    await post.save();

    if (parentCommentDoc) {
      parentCommentDoc.repliesCount = (parentCommentDoc.repliesCount || 0) + 1;
      await parentCommentDoc.save();

      // Trigger notification for parent comment author
      if (parentCommentDoc.user && parentCommentDoc.user.toString() !== user._id.toString()) {
        const replyNotif = await Notification.create({
          recipient: parentCommentDoc.user,
          sender: user._id,
          senderName: user.fullName || 'Campus Member',
          senderAvatar: user.avatarUrl,
          type: 'COMMENT_REPLY',
          title: 'Comment Reply',
          content: `${user.fullName || 'Campus Member'} replied to your comment.`,
          link: `/posts/${post._id}`,
          targetPost: post._id
        }).catch(err => console.warn('Reply notification notice:', err.message));

        if (replyNotif) {
          sendNotificationToUser(parentCommentDoc.user, replyNotif);
          sendWebPushNotification(parentCommentDoc.user, replyNotif);
        }
      }
    } else {
      // Trigger notification for post author if commenter is not author
      const postAuthorId = post.author?._id ? post.author._id.toString() : post.author?.toString();
      if (postAuthorId && postAuthorId !== user._id.toString()) {
        const notif = await Notification.create({
          recipient: postAuthorId,
          sender: user._id,
          senderName: user.fullName || 'Campus Member',
          senderAvatar: user.avatarUrl,
          type: 'POST_COMMENT',
          title: 'New Comment',
          content: `${user.fullName} commented on your post: "${commentText.substring(0, 40)}${commentText.length > 40 ? '...' : ''}"`,
          link: `/posts/${post._id}`,
          targetPost: post._id
        }).catch(err => console.warn('Comment notification notice:', err.message));

        if (notif) {
          sendNotificationToUser(postAuthorId, notif);
          sendWebPushNotification(postAuthorId, notif);
        }
      }
    }

    // Mention notifications check
    sendMentionNotifications(commentText, user, post, true);

    const populatedComment = {
      ...comment.toObject(),
      content: commentText,
      parentComment: comment.parentComment || null,
      parentCommentId: comment.parentComment ? comment.parentComment.toString() : null,
      replies: [],
      author: {
        _id: user._id,
        fullName: user.fullName || 'Academic Member',
        avatarUrl: user.avatarUrl,
        handle: authorHandle,
        role: user.role
      }
    };

    // Broadcast Real-time Comment via Socket.IO
    try {
      const { getIO } = require('../socket');
      const io = getIO();
      if (io) {
        io.emit('post:comment-created', {
          postId: post._id.toString(),
          comment: populatedComment,
          parentCommentId: comment.parentComment ? comment.parentComment.toString() : null,
          commentsCount: post.repliesCount
        });
      }
    } catch (sErr) {
      console.warn('Socket comment-created emit error:', sErr.message);
    }

    return res.status(201).json({
      success: true,
      comment: populatedComment,
      commentsCount: post.repliesCount
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Comments for a Post (Structured Hierarchically)
// @route   GET /api/posts/:id/comments
const getComments = async (req, res) => {
  try {
    const rawComments = await Comment.find({ post: req.params.id }).sort({ createdAt: 1 }).lean();

    const topLevel = [];
    const repliesMap = {};

    rawComments.forEach((c) => {
      const formatted = {
        ...c,
        content: c.text,
        parentCommentId: c.parentComment ? c.parentComment.toString() : null,
        author: {
          _id: c.user,
          fullName: c.authorName,
          avatarUrl: c.authorAvatar,
          handle: c.authorHandle
        },
        replies: []
      };

      if (c.parentComment) {
        const pId = c.parentComment.toString();
        if (!repliesMap[pId]) repliesMap[pId] = [];
        repliesMap[pId].push(formatted);
      } else {
        topLevel.push(formatted);
      }
    });

    topLevel.forEach((c) => {
      c.replies = repliesMap[c._id.toString()] || [];
      c.repliesCount = c.replies.length;
    });

    return res.status(200).json({
      success: true,
      comments: topLevel,
      allComments: rawComments
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Real Trending Hashtags Calculated from Actual Hive Posts
// @route   GET /api/posts/trending
const getTrending = async (req, res) => {
  try {
    const posts = await Post.find({ isDeleted: { $ne: true }, isArchived: { $ne: true } })
      .select('content tag tags createdAt likes repliesCount')
      .lean();

    const tagStats = {};

    posts.forEach((p) => {
      const text = `${p.content || ''} ${p.tag || ''} ${(p.tags || []).join(' ')}`;
      const foundTags = text.match(/#([a-zA-Z0-9_\u0900-\u097F]+)/g) || [];
      const likes = (p.likes && p.likes.length) || 0;
      const replies = p.repliesCount || 0;
      const weight = 1 + likes * 2 + replies * 3;

      foundTags.forEach((rawTag) => {
        const tag = rawTag.trim();
        if (!tagStats[tag]) {
          tagStats[tag] = { count: 0, score: 0 };
        }
        tagStats[tag].count += 1;
        tagStats[tag].score += weight;
      });
    });

    const trending = Object.keys(tagStats)
      .map((tag) => ({
        hashtag: tag,
        count: `${tagStats[tag].count.toLocaleString()} ${tagStats[tag].count === 1 ? 'Post' : 'Posts'}`,
        countNum: tagStats[tag].count,
        category: 'CAMPUS TRENDING'
      }))
      .sort((a, b) => tagStats[b.hashtag].score - tagStats[a.hashtag].score)
      .slice(0, 8);

    return res.status(200).json({
      success: true,
      trending,
      tags: trending.map((t) => ({ tag: t.hashtag, count: t.countNum, category: t.category })),
      count: trending.length
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Single Post by ID
// @route   GET /api/posts/:id
const getPostById = async (req, res) => {
  try {
    const post = await Post.findById(req.params.id)
      .populate('author', 'fullName email username avatarUrl role department titleOrDesignation rollNo')
      .populate({
        path: 'originalPost',
        populate: [
          { path: 'author', select: 'fullName email username avatarUrl role department titleOrDesignation rollNo' },
          { path: 'organization', select: 'name code avatarUrl type' }
        ]
      });

    if (!post || post.isDeleted) {
      return res.status(404).json({ success: false, message: 'Post not found' });
    }

    const user = req.user;
    if (post.visibility === 'personal' && user) {
      const authorId = post.author?._id ? post.author._id.toString() : post.author?.toString();
      const isAuthor = authorId === user._id.toString();
      const isFollowing = user.following && user.following.some((f) => f.toString() === authorId);
      if (!isAuthor && !isFollowing && user.role !== 'admin') {
        return res.status(403).json({ success: false, message: 'Forbidden: You do not have permission to view this post.' });
      }
    }

    const commentsCount = await Comment.countDocuments({ post: post._id });
    const isLiked = user ? (post.likes || []).some((id) => id.toString() === user._id.toString()) : false;
    const isSaved = user ? (post.savedBy || []).some((id) => id.toString() === user._id.toString()) : false;
    const isReposted = user ? (post.reposts || []).some((id) => id.toString() === user._id.toString()) : false;

    const formattedPost = {
      ...post.toObject(),
      commentsCount,
      likesCount: (post.likes || []).length,
      repostsCount: (post.reposts || []).length,
      sharesCount: post.sharesCount || 0,
      isLiked,
      isSaved,
      isReposted,
      canEdit: user && (post.author?._id?.toString() === user._id.toString() || user.role === 'admin'),
      canDelete: user && (post.author?._id?.toString() === user._id.toString() || user.role === 'admin' || user.role === 'management')
    };

    return res.status(200).json({
      success: true,
      post: formattedPost
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Share Post In-App or Externally
// @route   POST /api/posts/:id/share
const sharePost = async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);
    if (!post || post.isDeleted) {
      return res.status(404).json({ success: false, message: 'Post not found' });
    }

    const user = req.user;
    if (post.visibility === 'personal' && user) {
      const authorId = post.author?._id ? post.author._id.toString() : post.author?.toString();
      const isAuthor = authorId === user._id.toString();
      const isFollowing = user.following && user.following.some((f) => f.toString() === authorId);
      if (!isAuthor && !isFollowing && user.role !== 'admin') {
        return res.status(403).json({ success: false, message: 'Forbidden: You cannot share a private post.' });
      }
    }

    post.sharesCount = (post.sharesCount || 0) + 1;
    await post.save();

    const { destinations, messageText, targetUserIds, message } = req.body || {};
    const finalDestinations = Array.isArray(destinations) && destinations.length > 0
      ? destinations
      : (Array.isArray(targetUserIds) ? targetUserIds.map((id) => ({ type: 'user', id })) : []);
    const finalMessageText = messageText || message || '';

    const Message = require('../models/Message');
    const { getIO } = require('../socket');
    const io = getIO ? getIO() : null;

    if (Array.isArray(finalDestinations) && finalDestinations.length > 0) {
      for (const dest of finalDestinations) {
        const targetType = dest.type;
        const targetId = dest.id || dest._id;
        if (!targetId) continue;

        const postSnippet = post.content ? post.content.substring(0, 100) : 'Check out this post';
        const fullMsg = `${finalMessageText ? finalMessageText.trim() + '\n\n' : ''}🔗 Shared Post: "${postSnippet}..."\n/posts/${post._id}`;

        if (targetType === 'user') {
          const newMsg = await Message.create({
            type: 'direct',
            sender: user._id,
            recipient: targetId,
            authorName: user.fullName || 'Campus Member',
            authorRole: user.role || 'student',
            authorAvatar: user.avatarUrl,
            text: fullMsg,
            mediaType: 'link',
            mediaUrl: `/posts/${post._id}`
          });
          if (io) {
            io.to(`user:${targetId}`).emit('message:direct', newMsg);
          }
        } else if (targetType === 'group') {
          const newMsg = await Message.create({
            type: 'group',
            groupId: targetId,
            sender: user._id,
            authorName: user.fullName || 'Campus Member',
            authorRole: user.role || 'student',
            authorAvatar: user.avatarUrl,
            text: fullMsg,
            mediaType: 'link',
            mediaUrl: `/posts/${post._id}`
          });
          if (io) {
            io.to(`group:${targetId}`).emit('message:group', newMsg);
          }
        }
      }
    }

    if (io) {
      io.emit('post:share-updated', {
        postId: post._id.toString(),
        sharesCount: post.sharesCount
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Post shared successfully',
      sharesCount: post.sharesCount,
      shareUrl: `/posts/${post._id}`
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Vote on a post poll
// @route   POST /api/posts/:id/poll/vote
const votePoll = async (req, res) => {
  try {
    const { optionIndex } = req.body;
    const userId = req.user._id;

    const post = await Post.findById(req.params.id);
    if (!post || !post.poll || !post.poll.options) {
      return res.status(404).json({ success: false, message: 'Poll not found' });
    }

    if (optionIndex === undefined || optionIndex < 0 || optionIndex >= post.poll.options.length) {
      return res.status(400).json({ success: false, message: 'Invalid poll option index' });
    }

    const allowMultiple = post.poll.allowMultiple || false;
    const option = post.poll.options[optionIndex];
    const alreadyVoted = option.votes.some(id => id.toString() === userId.toString());

    if (!allowMultiple) {
      // Remove user's vote from all other options first
      post.poll.options.forEach(opt => {
        opt.votes = opt.votes.filter(id => id.toString() !== userId.toString());
      });
    }

    if (alreadyVoted) {
      // Toggle off if clicking same option again
      option.votes = option.votes.filter(id => id.toString() !== userId.toString());
    } else {
      option.votes.push(userId);
    }

    await post.save();

    return res.status(200).json({
      success: true,
      message: 'Vote recorded successfully',
      poll: post.poll
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Toggle event interest state
// @route   POST /api/posts/:id/event/interest
const toggleEventInterest = async (req, res) => {
  try {
    const userId = req.user._id;

    const post = await Post.findById(req.params.id);
    if (!post || !post.event) {
      return res.status(404).json({ success: false, message: 'Event post not found' });
    }

    if (!post.event.interestedUsers) post.event.interestedUsers = [];

    const isInterested = post.event.interestedUsers.some(id => (id._id || id).toString() === userId.toString());

    if (isInterested) {
      post.event.interestedUsers = post.event.interestedUsers.filter(id => (id._id || id).toString() !== userId.toString());
      try {
        const EventReminder = require('../models/EventReminder');
        await EventReminder.deleteMany({ post: post._id, user: userId });
      } catch (remErr) {
        console.warn('Error deleting event reminder upon interest removal:', remErr.message);
      }
    } else {
      const alreadyIn = post.event.interestedUsers.some(id => (id._id || id).toString() === userId.toString());
      if (!alreadyIn) {
        post.event.interestedUsers.push(userId);
      }
    }

    await post.save();

    return res.status(200).json({
      success: true,
      isInterested: !isInterested,
      interestedCount: post.event.interestedUsers.length
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Cancel an event post & notify interested users
// @route   POST /api/posts/:id/event/cancel
const cancelEventPost = async (req, res) => {
  try {
    const userId = req.user._id;
    const post = await Post.findById(req.params.id);
    if (!post || !post.event) {
      return res.status(404).json({ success: false, message: 'Event post not found' });
    }

    const isAuthor = post.author?.toString() === userId.toString();
    const isAdmin = ['admin', 'management'].includes(req.user.role);
    if (!isAuthor && !isAdmin) {
      return res.status(403).json({ success: false, message: 'Only the event organizer or admin can cancel this event.' });
    }

    post.event.status = 'cancelled';
    await post.save();

    // Also update associated standalone Event document if present
    try {
      const Event = require('../models/Event');
      await Event.updateMany(
        { $or: [{ associatedPost: post._id }, { title: post.event.title, createdBy: post.author }] },
        { $set: { status: 'cancelled' } }
      );
    } catch (e) {}

    // Cancel / delete future reminders
    try {
      const EventReminder = require('../models/EventReminder');
      await EventReminder.deleteMany({ post: post._id });
    } catch (e) {}

    // Send cancellation notifications to all interested users
    const { createAppNotification } = require('../services/notificationService');
    const interestedUsers = Array.isArray(post.event.interestedUsers) ? post.event.interestedUsers : [];
    for (const uId of interestedUsers) {
      try {
        await createAppNotification({
          recipient: uId,
          sender: req.user._id,
          type: 'EVENT_CANCELLED',
          priority: 'high',
          title: `Event Cancelled: ${post.event.title}`,
          content: `The event "${post.event.title}" has been cancelled.`,
          link: `/posts/${post._id}`,
          entityType: 'post',
          entityId: post._id.toString(),
          eventKey: `event-cancelled-${post._id}-${uId.toString()}`
        });
      } catch (notifErr) {
        console.warn('Event cancel notification error:', notifErr.message);
      }
    }

    return res.status(200).json({
      success: true,
      message: 'Event cancelled successfully and notifications sent.',
      post
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  getPosts,
  createPost,
  editPost,
  deletePost,
  toggleLike,
  toggleSavePost,
  reportPost,
  toggleRepost,
  addComment,
  getComments,
  getTrending,
  votePoll,
  toggleEventInterest,
  cancelEventPost,
  getPostById,
  sharePost
};
