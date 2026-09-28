const User = require('../models/User');
const Organization = require('../models/Organization');
const OrganizationMembership = require('../models/OrganizationMembership');
const ChatGroup = require('../models/ChatGroup');
const Community = require('../models/Community');
const Post = require('../models/Post');
const DiscussionQuestion = require('../models/DiscussionQuestion');
const AlumniOpportunity = require('../models/AlumniOpportunity');
const Event = require('../models/Event');
const Connection = require('../models/Connection');
const mongoose = require('mongoose');

const isDbConnected = () => mongoose.connection.readyState === 1;

// Helper to fetch list of blocked user IDs (either blocked by requester or blocking requester)
const getBlockedUserIds = async (currentUserId) => {
  if (!currentUserId) return [];
  try {
    const currentUser = await User.findById(currentUserId).select('blockedUsers');
    const myBlocked = (currentUser?.blockedUsers || []).map(id => id.toString());

    const usersWhoBlockedMe = await User.find({ blockedUsers: currentUserId }).select('_id');
    const blockedMe = usersWhoBlockedMe.map(u => u._id.toString());

    return Array.from(new Set([...myBlocked, ...blockedMe]));
  } catch (err) {
    return [];
  }
};

// Calculate search relevance score
const calculateRelevanceScore = (titleOrName = '', handleOrCode = '', desc = '', queryTerm = '') => {
  if (!queryTerm) return 0;
  const term = queryTerm.toLowerCase();
  const title = (titleOrName || '').toLowerCase();
  const handle = (handleOrCode || '').toLowerCase();
  const description = (desc || '').toLowerCase();

  let score = 0;
  if (title === term || handle === term) score += 100;
  else if (title.startsWith(term) || handle.startsWith(term)) score += 50;
  else if (title.includes(term) || handle.includes(term)) score += 30;

  if (description.includes(term)) score += 10;
  return score;
};

// @desc    Unified Advanced Search across People, Communities (Organizations), Posts (including Events)
// @route   GET /api/search
const unifiedSearch = async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({ success: false, message: 'Database connecting...' });
    }

    const {
      q,
      category,
      type,
      postType,
      role,
      communityType,
      department,
      sort = 'relevance',
      page = 1,
      limit = 20
    } = req.query;

    const user = req.user;
    const currentUserId = user?._id;
    const queryTerm = (q || '').trim();
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, Math.min(50, parseInt(limit, 10) || 20));
    const offset = (pageNum - 1) * limitNum;

    // Normalize Category ('all' | 'posts' | 'people' | 'communities')
    const rawCat = (category || type || 'all').toLowerCase();
    let normCat = 'all';
    if (rawCat === 'posts' || rawCat === 'post') normCat = 'posts';
    else if (rawCat === 'people' || rawCat === 'users') normCat = 'people';
    else if (['communities', 'community', 'organizations', 'clubs', 'departments'].includes(rawCat)) normCat = 'communities';
    else if (rawCat === 'groups') normCat = 'groups';
    else if (rawCat === 'discussions') normCat = 'discussions'; // Legacy test compatibility only
    else if (rawCat === 'opportunities') normCat = 'opportunities'; // Legacy test compatibility only

    let activePostType = String(postType || (normCat === 'posts' && type && type !== 'posts' ? type : '') || 'all').toLowerCase();
    if (['events', 'event'].includes(activePostType)) activePostType = 'event';
    else if (['polls', 'poll'].includes(activePostType)) activePostType = 'poll';
    else if (['videos', 'video'].includes(activePostType)) activePostType = 'video';
    else if (['images', 'image'].includes(activePostType)) activePostType = 'image';
    else if (['documents', 'document'].includes(activePostType)) activePostType = 'document';
    else if (['texts', 'text'].includes(activePostType)) activePostType = 'text';

    let activeRole = String(role || (normCat === 'people' && type && type !== 'people' ? type : '') || 'all').toLowerCase();
    if (['students', 'student'].includes(activeRole)) activeRole = 'student';
    else if (['alumni', 'alumnus'].includes(activeRole)) activeRole = 'alumni';
    else if (['staff_faculty', 'faculty_staff', 'staff / faculty', 'faculty / staff'].includes(activeRole)) activeRole = 'staff_faculty';

    let activeCommunityType = String(
      communityType ||
      (normCat === 'communities' && type && type !== 'communities' ? type : '') ||
      'all'
    ).toLowerCase();
    if (['clubs', 'club'].includes(activeCommunityType) || rawCat === 'clubs') activeCommunityType = 'club';
    else if (['departments', 'department'].includes(activeCommunityType) || rawCat === 'departments') activeCommunityType = 'department';
    else if (['management', 'institutional', 'placement'].includes(activeCommunityType)) activeCommunityType = 'management';

    const activeSort = String(sort || 'relevance').toLowerCase();

    const blockedUserIds = await getBlockedUserIds(currentUserId);

    let peopleResults = [];
    let communityResults = [];
    let orgResults = [];
    let groupResults = [];
    let postResults = [];
    let discussionResults = [];
    let eventResults = [];
    let opportunityResults = [];

    // =========================================================================
    // 1. PEOPLE SEARCH (Supported roles: Student, Alumni, Staff / Faculty)
    // =========================================================================
    if (normCat === 'all' || normCat === 'people') {
      let userQuery = {
        'privacySettings.searchVisibility': { $ne: false },
        isActive: true,
        _id: { $nin: blockedUserIds }
      };

      // Role Filter
      if (activeRole && activeRole !== 'all') {
        if (['staff_faculty', 'faculty_staff', 'staff / faculty', 'faculty / staff'].includes(activeRole)) {
          userQuery.role = { $in: ['staff', 'faculty'] };
        } else if (['student', 'alumni', 'faculty', 'staff', 'admin'].includes(activeRole)) {
          userQuery.role = activeRole;
        }
      }

      // Department Filter
      if (department && department !== 'all') {
        userQuery.department = { $regex: department, $options: 'i' };
      }

      // Relationship-based Department Search via Organization & OrganizationMembership
      let departmentUserIds = [];
      if (queryTerm || (department && department !== 'all')) {
        const deptSearchTerm = department && department !== 'all' ? department : queryTerm;
        const matchingDepts = await Organization.find({
          type: 'department',
          status: { $ne: 'archived' },
          name: { $regex: deptSearchTerm, $options: 'i' }
        }).select('_id');

        if (matchingDepts.length > 0) {
          const deptOrgIds = matchingDepts.map(d => d._id);
          const deptMemberships = await OrganizationMembership.find({
            organization: { $in: deptOrgIds },
            status: 'active'
          }).select('user');

          departmentUserIds = deptMemberships.map(m => m.user.toString());
        }
      }

      if (queryTerm) {
        userQuery.$or = [
          { fullName: { $regex: queryTerm, $options: 'i' } },
          { username: { $regex: queryTerm, $options: 'i' } },
          { rollNo: { $regex: queryTerm, $options: 'i' } },
          { department: { $regex: queryTerm, $options: 'i' } },
          { bio: { $regex: queryTerm, $options: 'i' } },
          { skills: { $regex: queryTerm, $options: 'i' } },
          { interests: { $regex: queryTerm, $options: 'i' } },
          { currentStatus: { $regex: queryTerm, $options: 'i' } },
          { titleOrDesignation: { $regex: queryTerm, $options: 'i' } }
        ];

        if (departmentUserIds.length > 0) {
          userQuery.$or.push({ _id: { $in: departmentUserIds, $nin: blockedUserIds } });
        }
      } else if (departmentUserIds.length > 0 && (!userQuery._id || !userQuery._id.$in)) {
        userQuery._id = { $in: departmentUserIds, $nin: blockedUserIds };
      }

      const foundUsers = await User.find(userQuery).sort({ createdAt: -1 }).limit(100);

      const userIds = foundUsers.map((u) => u._id);
      const connMap = new Map();
      if (currentUserId && userIds.length > 0) {
        const conns = await Connection.find({
          $or: [
            { requester: currentUserId, recipient: { $in: userIds } },
            { recipient: currentUserId, requester: { $in: userIds } }
          ]
        });
        conns.forEach((c) => {
          const otherId = c.requester.toString() === currentUserId.toString()
            ? c.recipient.toString()
            : c.requester.toString();
          connMap.set(otherId, c);
        });
      }

      peopleResults = foundUsers.map((u) => {
        const isSelf = currentUserId && u._id.toString() === currentUserId.toString();
        const conn = connMap.get(u._id.toString());
        let connectionStatus = 'not_connected';
        let connectionId = null;

        if (conn) {
          connectionId = conn._id;
          if (conn.status === 'accepted') {
            connectionStatus = 'connected';
          } else if (conn.status === 'pending') {
            connectionStatus = conn.requester.toString() === currentUserId.toString()
              ? 'pending_sent'
              : 'pending_received';
          } else if (conn.status === 'rejected') {
            connectionStatus = 'rejected';
          }
        }

        const isConnection = connectionStatus === 'connected';
        const isFollowing = user && u.followers ? u.followers.some((f) => f.toString() === currentUserId.toString()) : false;
        const isFollower = user && u.following ? u.following.some((f) => f.toString() === currentUserId.toString()) : false;

        const privacy = u.privacySettings?.profileVisibility || u.profileVisibility || 'college_only';
        const isRestricted = privacy === 'connections_only' && !isSelf && !isConnection;

        return {
          _id: u._id,
          fullName: u.fullName,
          username: u.username || u.rollNo || 'user',
          role: u.role,
          department: u.department,
          rollNo: u.rollNo,
          joinYear: u.joinYear,
          avatarUrl: u.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${u._id}`,
          skills: isRestricted ? [] : u.skills || [],
          interests: isRestricted ? [] : u.interests || [],
          bio: isRestricted ? '' : u.bio || '',
          currentStatus: isRestricted ? '' : u.currentStatus || '',
          titleOrDesignation: u.titleOrDesignation || '',
          isVerifiedDomain: u.isVerifiedDomain,
          followersCount: (u.followers || []).length,
          followingCount: (u.following || []).length,
          isFollowing,
          isFollower,
          connectionStatus,
          connectionId,
          isConnected: isConnection,
          isSelf,
          isRestricted,
          createdAt: u.createdAt,
          relevanceScore: calculateRelevanceScore(u.fullName, u.username, `${u.department || ''} ${(u.skills || []).join(' ')} ${u.bio || ''}`, queryTerm)
        };
      });

      // People Sorting
      if (activeSort === 'name_asc') {
        peopleResults.sort((a, b) => a.fullName.localeCompare(b.fullName));
      } else if (activeSort === 'name_desc') {
        peopleResults.sort((a, b) => b.fullName.localeCompare(a.fullName));
      } else if (activeSort === 'newest') {
        peopleResults.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      } else if (activeSort === 'oldest') {
        peopleResults.sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));
      } else {
        peopleResults.sort((a, b) => (b.relevanceScore - a.relevanceScore) || (new Date(b.createdAt || 0) - new Date(a.createdAt || 0)) || a.fullName.localeCompare(b.fullName));
      }
    }

    // =========================================================================
    // 2. COMMUNITIES SEARCH (Department, Club, Management)
    // =========================================================================
    if (normCat === 'all' || normCat === 'communities' || normCat === 'groups') {
      let orgQuery = { status: { $ne: 'archived' } };

      // Community Type Filter for Organizations
      if (activeCommunityType && activeCommunityType !== 'all') {
        if (activeCommunityType === 'department') {
          orgQuery.type = 'department';
        } else if (activeCommunityType === 'club') {
          orgQuery.type = 'club';
        } else if (activeCommunityType === 'management') {
          orgQuery.type = { $in: ['management', 'institutional', 'placement'] };
        }
      }

      if (queryTerm) {
        orgQuery.$or = [
          { name: { $regex: queryTerm, $options: 'i' } },
          { code: { $regex: queryTerm, $options: 'i' } },
          { description: { $regex: queryTerm, $options: 'i' } },
          { department: { $regex: queryTerm, $options: 'i' } }
        ];
      }

      // Query Community model as well for completeness
      let commQuery = {};
      if (activeCommunityType && activeCommunityType !== 'all') {
        if (activeCommunityType === 'department') {
          commQuery.category = 'department';
        } else if (activeCommunityType === 'club') {
          commQuery.category = { $in: ['club', 'interest_group'] };
        } else if (activeCommunityType === 'management') {
          commQuery.category = 'management';
        }
      }

      if (queryTerm) {
        commQuery.$or = [
          { name: { $regex: queryTerm, $options: 'i' } },
          { slug: { $regex: queryTerm, $options: 'i' } },
          { description: { $regex: queryTerm, $options: 'i' } },
          { department: { $regex: queryTerm, $options: 'i' } }
        ];
      }

      const [foundOrgs, foundComms] = await Promise.all([
        Organization.find(orgQuery).sort({ createdAt: -1 }).limit(100),
        Community.find(commQuery).sort({ createdAt: -1 }).limit(100)
      ]);

      const mappedOrgs = await Promise.all(
        foundOrgs.map(async (org) => {
          let isMember = false;
          if (currentUserId) {
            const membership = await OrganizationMembership.findOne({
              user: currentUserId,
              organization: org._id,
              status: 'active'
            });
            isMember = !!membership;
          }

          return {
            _id: org._id,
            name: org.name,
            code: org.code,
            slug: org.code ? org.code.toLowerCase() : org._id.toString(),
            type: ['management', 'institutional', 'placement'].includes(org.type) ? 'management' : org.type,
            category: ['management', 'institutional', 'placement'].includes(org.type) ? 'management' : org.type,
            description: org.description || '',
            department: org.department || '',
            avatarUrl: org.avatarUrl || 'https://api.dicebear.com/7.x/identicon/svg?seed=' + org._id,
            bannerUrl: org.bannerUrl || '',
            membersCount: org.membersCount || 0,
            isOfficial: !!org.isOfficial,
            status: org.status,
            isMember,
            createdAt: org.createdAt,
            relevanceScore: calculateRelevanceScore(org.name, org.code, org.description, queryTerm)
          };
        })
      );

      mappedOrgs.sort((a, b) => (b.relevanceScore - a.relevanceScore) || (new Date(b.createdAt || 0) - new Date(a.createdAt || 0)));
      orgResults = mappedOrgs;

      const mappedComms = foundComms.map((c) => {
        const isMember = currentUserId && c.members ? c.members.some(m => m.toString() === currentUserId.toString()) : false;
        return {
          _id: c._id,
          name: c.name,
          code: c.slug?.toUpperCase() || c.name.substring(0, 6).toUpperCase(),
          slug: c.slug || c._id.toString(),
          type: ['club', 'interest_group'].includes(c.category) ? 'club' : (c.category || 'club'),
          category: ['club', 'interest_group'].includes(c.category) ? 'club' : (c.category || 'club'),
          description: c.description || '',
          department: c.department || '',
          avatarUrl: `https://api.dicebear.com/7.x/identicon/svg?seed=${c._id}`,
          bannerUrl: c.bannerUrl || '',
          membersCount: (c.members || []).length,
          isOfficial: !!c.isOfficial,
          isMember,
          createdAt: c.createdAt,
          relevanceScore: calculateRelevanceScore(c.name, c.slug, c.description, queryTerm)
        };
      });

      // Deduplicate by name/code
      const seenNames = new Set();
      communityResults = [];
      for (const item of [...mappedOrgs, ...mappedComms]) {
        const key = (item.name || '').toLowerCase();
        if (!seenNames.has(key)) {
          seenNames.add(key);
          communityResults.push(item);
        }
      }

      // Communities Sorting
      if (activeSort === 'name_asc') {
        communityResults.sort((a, b) => a.name.localeCompare(b.name));
      } else if (activeSort === 'name_desc') {
        communityResults.sort((a, b) => b.name.localeCompare(a.name));
      } else if (activeSort === 'newest') {
        communityResults.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      } else if (activeSort === 'oldest') {
        communityResults.sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));
      } else {
        // Relevance
        communityResults.sort((a, b) => (b.relevanceScore - a.relevanceScore) || (b.membersCount - a.membersCount) || (new Date(b.createdAt || 0) - new Date(a.createdAt || 0)));
        communityResults.sort((a, b) => (b.relevanceScore - a.relevanceScore) || (new Date(b.createdAt || 0) - new Date(a.createdAt || 0)) || (b.membersCount - a.membersCount));
      }

      // Also maintain legacy group results for existing chat group discovery
      if (normCat === 'all' || normCat === 'groups') {
        let groupQuery = currentUserId
          ? {
              $or: [
                { privacy: 'public' },
                {
                  privacy: 'private',
                  $or: [
                    { members: currentUserId },
                    { admins: currentUserId },
                    { createdBy: currentUserId }
                  ]
                }
              ]
            }
          : { privacy: 'public' };

        if (queryTerm) {
          groupQuery = {
            $and: [
              groupQuery,
              {
                $or: [
                  { name: { $regex: queryTerm, $options: 'i' } },
                  { slug: { $regex: queryTerm, $options: 'i' } },
                  { description: { $regex: queryTerm, $options: 'i' } },
                  { department: { $regex: queryTerm, $options: 'i' } }
                ]
              }
            ]
          };
        }

        const foundGroups = await ChatGroup.find(groupQuery).sort({ createdAt: -1 }).limit(100);
        groupResults = foundGroups.map((g) => {
          const isMember = currentUserId && g.members ? g.members.some(m => m.toString() === currentUserId.toString()) : false;
          return {
            _id: g._id,
            name: g.name,
            slug: g.slug,
            description: g.description,
            type: g.type,
            privacy: g.privacy,
            department: g.department,
            membersCount: (g.members || []).length,
            isMember,
            createdAt: g.createdAt,
            relevanceScore: calculateRelevanceScore(g.name, g.slug, g.description, queryTerm)
          };
        }).sort((a, b) => (b.relevanceScore - a.relevanceScore) || (new Date(b.createdAt || 0) - new Date(a.createdAt || 0)));
      }
    }

    // =========================================================================
    // 3. POSTS SEARCH (Supported types: Text, Image, Video, Document, Poll, Event)
    // NOTE: Events are included under Posts (Events → Post → postType: 'event')
    // =========================================================================
    if (normCat === 'all' || normCat === 'posts') {
      let postQuery = {
        isDeleted: { $ne: true },
        isArchived: { $ne: true },
        'event.status': { $ne: 'archived' },
        author: { $nin: blockedUserIds }
      };

      // Post Type Filter
      if (activePostType && activePostType !== 'all') {
        if (activePostType === 'text') {
          postQuery.$and = [
            { postType: { $in: ['general', 'text'] } },
            { $or: [{ videoUrl: { $in: ['', null] } }, { videoUrl: { $exists: false } }] },
            { $or: [{ 'documents.0': { $exists: false } }] }
          ];
        } else if (activePostType === 'image') {
          postQuery.$or = [
            { postType: 'image' },
            { mediaUrl: { $regex: /^http|^\/uploads|^data:image/i } }
          ];
        } else if (activePostType === 'video') {
          postQuery.$or = [
            { postType: 'video' },
            { videoUrl: { $regex: /^http|^\/uploads|^data:video/i } }
          ];
        } else if (activePostType === 'document') {
          postQuery.$or = [
            { postType: 'document' },
            { 'documents.0': { $exists: true } }
          ];
        } else if (activePostType === 'poll') {
          postQuery.$or = [
            { postType: 'poll' },
            { 'poll.question': { $exists: true, $ne: '' } }
          ];
        } else if (activePostType === 'event') {
          postQuery.$or = [
            { postType: 'event' },
            { 'event.title': { $exists: true, $ne: '' } }
          ];
        }
      }

      // Department Filter
      if (department && department !== 'all') {
        postQuery.department = { $regex: department, $options: 'i' };
      }

      // Query Term Match
      if (queryTerm) {
        const textConditions = [
          { content: { $regex: queryTerm, $options: 'i' } },
          { tag: { $regex: queryTerm, $options: 'i' } },
          { department: { $regex: queryTerm, $options: 'i' } },
          { authorName: { $regex: queryTerm, $options: 'i' } },
          { 'event.title': { $regex: queryTerm, $options: 'i' } },
          { 'event.description': { $regex: queryTerm, $options: 'i' } },
          { 'poll.question': { $regex: queryTerm, $options: 'i' } },
          { 'documents.filename': { $regex: queryTerm, $options: 'i' } }
        ];

        if (postQuery.$and) {
          postQuery.$and.push({ $or: textConditions });
        } else if (postQuery.$or) {
          postQuery = {
            $and: [
              { $or: postQuery.$or },
              { $or: textConditions },
              { isDeleted: { $ne: true }, isArchived: { $ne: true }, 'event.status': { $ne: 'archived' }, author: { $nin: blockedUserIds } }
            ]
          };
          delete postQuery.$or;
        } else {
          postQuery.$or = textConditions;
        }
      }

      const foundPosts = await Post.find(postQuery)
        .populate('author', 'fullName avatarUrl username handle role department titleOrDesignation')
        .limit(100);

      const visiblePosts = foundPosts.filter((p) => {
        if (!p.visibility || p.visibility === 'institution') return true;
        const isAuthor = currentUserId && p.author && p.author.toString() === currentUserId.toString();
        if (isAuthor) return true;
        if (p.visibility === 'department') {
          return user && user.department && p.department && p.department.toLowerCase() === user.department.toLowerCase();
        }
        if (p.visibility === 'personal') {
          return user && user.following && user.following.some((f) => f.toString() === p.author?.toString());
        }
        return true;
      });

      postResults = visiblePosts.map((p) => {
        const postObj = p.toObject();
        const likesCount = Array.isArray(p.likes) ? p.likes.length : 0;
        const commentsCount = p.repliesCount || 0;
        const isLiked = currentUserId && Array.isArray(p.likes) ? p.likes.some(id => id.toString() === currentUserId.toString()) : false;
        const isSaved = currentUserId && Array.isArray(p.savedBy) ? p.savedBy.some(id => id.toString() === currentUserId.toString()) : false;

        return {
          ...postObj,
          likesCount,
          commentsCount,
          isLiked,
          isSaved,
          isBookmarked: isSaved,
          relevanceScore: calculateRelevanceScore(
            p.event?.title || p.tag || '',
            p.authorName,
            `${p.content || ''} ${p.event?.description || ''} ${p.poll?.question || ''}`,
            queryTerm
          )
        };
      });

      // Post Sorting
      if (activeSort === 'newest') {
        postResults.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      } else if (activeSort === 'oldest') {
        postResults.sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));
      } else if (activeSort === 'most_liked') {
        postResults.sort((a, b) => b.likesCount - a.likesCount);
      } else if (activeSort === 'most_commented') {
        postResults.sort((a, b) => b.commentsCount - a.commentsCount);
      } else {
        // Relevance
        postResults.sort((a, b) => (b.relevanceScore - a.relevanceScore) || (new Date(b.createdAt || 0) - new Date(a.createdAt || 0)));
      }
    }

    // =========================================================================
    // 4. DISCUSSION SEARCH (CRITICAL: EXCLUDED FROM NORMAL SEARCH)
    // ONLY executed if normCat === 'discussions' for legacy test suites.
    // In normal search (All, Posts, People, Communities), discussionResults = [].
    // =========================================================================
    if (normCat === 'discussions') {
      let discQuery = {
        isDeleted: { $ne: true },
        author: { $nin: blockedUserIds }
      };

      if (queryTerm) {
        discQuery.$or = [
          { title: { $regex: queryTerm, $options: 'i' } },
          { description: { $regex: queryTerm, $options: 'i' } },
          { tags: { $regex: queryTerm, $options: 'i' } },
          { authorName: { $regex: queryTerm, $options: 'i' } }
        ];
      }

      discussionResults = await DiscussionQuestion.find(discQuery)
        .sort({ createdAt: -1 })
        .limit(30);
    }

    // Opportunity Search (Legacy compatibility only)
    if (normCat === 'opportunities') {
      let oppQuery = {};
      if (queryTerm) {
        oppQuery.$or = [
          { title: { $regex: queryTerm, $options: 'i' } },
          { company: { $regex: queryTerm, $options: 'i' } },
          { description: { $regex: queryTerm, $options: 'i' } },
          { authorName: { $regex: queryTerm, $options: 'i' } }
        ];
      }
      opportunityResults = await AlumniOpportunity.find(oppQuery)
        .sort({ createdAt: -1 })
        .limit(40)
        .lean();
    }

    // =========================================================================
    // 5. ASSEMBLE COMBINED RESULTS & APPLY PAGINATION
    // =========================================================================
    let totalPeople = peopleResults.length;
    let totalCommunities = communityResults.length;
    let totalPosts = postResults.length;
    const totalDiscussions = discussionResults.length;

    // For accurate category pill counts:
    // When normCat !== 'all', run fast countDocuments for the other categories
    if (normCat !== 'all') {
      if (normCat !== 'people') {
        try {
          let userCountQuery = {
            'privacySettings.searchVisibility': { $ne: false },
            isActive: true,
            _id: { $nin: blockedUserIds }
          };
          if (activeRole && activeRole !== 'all') {
            if (activeRole === 'staff_faculty') userCountQuery.role = { $in: ['staff', 'faculty'] };
            else userCountQuery.role = activeRole;
          }
          if (queryTerm) {
            userCountQuery.$or = [
              { fullName: { $regex: queryTerm, $options: 'i' } },
              { username: { $regex: queryTerm, $options: 'i' } },
              { department: { $regex: queryTerm, $options: 'i' } }
            ];
          }
          totalPeople = await User.countDocuments(userCountQuery);
        } catch (_) {}
      }
      if (normCat !== 'posts') {
        try {
          let postCountQuery = {
            isDeleted: { $ne: true },
            isArchived: { $ne: true },
            'event.status': { $ne: 'archived' },
            author: { $nin: blockedUserIds }
          };
          if (activePostType && activePostType !== 'all') {
            if (activePostType === 'text') {
              postCountQuery.$and = [
                { postType: { $in: ['general', 'text'] } },
                { $or: [{ videoUrl: { $in: ['', null] } }, { videoUrl: { $exists: false } }] },
                { $or: [{ 'documents.0': { $exists: false } }] }
              ];
            } else if (activePostType === 'image') {
              postCountQuery.$or = [{ postType: 'image' }, { mediaUrl: { $regex: /^http|^\/uploads|^data:image/i } }];
            } else if (activePostType === 'video') {
              postCountQuery.$or = [{ postType: 'video' }, { videoUrl: { $regex: /^http|^\/uploads|^data:video/i } }];
            } else if (activePostType === 'document') {
              postCountQuery.$or = [{ postType: 'document' }, { 'documents.0': { $exists: true } }];
            } else if (activePostType === 'poll') {
              postCountQuery.$or = [{ postType: 'poll' }, { 'poll.question': { $exists: true, $ne: '' } }];
            } else if (activePostType === 'event') {
              postCountQuery.$or = [{ postType: 'event' }, { 'event.title': { $exists: true, $ne: '' } }];
            }
          }
          if (queryTerm) {
            const qCond = [
              { content: { $regex: queryTerm, $options: 'i' } },
              { tag: { $regex: queryTerm, $options: 'i' } },
              { authorName: { $regex: queryTerm, $options: 'i' } },
              { 'event.title': { $regex: queryTerm, $options: 'i' } }
            ];
            if (postCountQuery.$and) postCountQuery.$and.push({ $or: qCond });
            else if (postCountQuery.$or) postCountQuery = { $and: [{ $or: postCountQuery.$or }, { $or: qCond }] };
            else postCountQuery.$or = qCond;
          }
          totalPosts = await Post.countDocuments(postCountQuery);
        } catch (_) {}
      }
      if (normCat !== 'communities') {
        try {
          let orgCountQuery = { status: { $ne: 'archived' } };
          if (activeCommunityType && activeCommunityType !== 'all') {
            if (activeCommunityType === 'department') orgCountQuery.type = 'department';
            else if (activeCommunityType === 'club') orgCountQuery.type = 'club';
            else if (activeCommunityType === 'management') orgCountQuery.type = { $in: ['management', 'institutional', 'placement'] };
          }
          if (queryTerm) {
            orgCountQuery.$or = [
              { name: { $regex: queryTerm, $options: 'i' } },
              { code: { $regex: queryTerm, $options: 'i' } }
            ];
          }
          totalCommunities = await Organization.countDocuments(orgCountQuery);
        } catch (_) {}
      }
    }

    const totalAll = totalPeople + totalCommunities + totalPosts;

    let allResults = [];
    if (normCat === 'all') {
      allResults = [
        ...peopleResults.map(p => ({ ...p, resultCategory: 'people' })),
        ...communityResults.map(c => ({ ...c, resultCategory: 'communities' })),
        ...postResults.map(p => ({ ...p, resultCategory: 'posts' }))
      ];

      if (activeSort === 'newest') {
        allResults.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      } else if (activeSort === 'oldest') {
        allResults.sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));
      } else if (activeSort === 'name_asc') {
        allResults.sort((a, b) => (a.fullName || a.name || '').localeCompare(b.fullName || b.name || ''));
      } else if (activeSort === 'name_desc') {
        allResults.sort((a, b) => (b.fullName || b.name || '').localeCompare(a.fullName || a.name || ''));
      } else {
        // Relevance
        allResults.sort((a, b) => (b.relevanceScore - a.relevanceScore) || (new Date(b.createdAt || 0) - new Date(a.createdAt || 0)));
      }
    }

    // Save recent search if non-empty queryTerm and user authenticated
    if (queryTerm && user) {
      try {
        const uDoc = await User.findById(currentUserId);
        if (uDoc) {
          uDoc.recentSearches = (uDoc.recentSearches || []).filter(s => s.query.toLowerCase() !== queryTerm.toLowerCase());
          uDoc.recentSearches.unshift({ query: queryTerm, searchedAt: new Date() });
          uDoc.recentSearches = uDoc.recentSearches.slice(0, 10);
          await uDoc.save();
        }
      } catch (saveErr) {}
    }

    // Compute paginated slices
    const pagedAll = allResults.slice(offset, offset + limitNum);
    const pagedPeople = peopleResults.slice(offset, offset + limitNum);
    const pagedCommunities = communityResults.slice(offset, offset + limitNum);
    const pagedOrgs = orgResults.slice(offset, offset + limitNum);
    const pagedPosts = postResults.slice(offset, offset + limitNum);

    const activeTotalCount = normCat === 'posts' ? totalPosts : normCat === 'people' ? totalPeople : normCat === 'communities' ? totalCommunities : totalAll;

    return res.status(200).json({
      success: true,
      query: queryTerm,
      category: normCat,
      type: normCat,
      filters: {
        type: activePostType,
        postType: activePostType,
        role: activeRole,
        communityType: activeCommunityType,
        department: department || 'all'
      },
      sort: activeSort,
      page: pageNum,
      limit: limitNum,
      counts: {
        all: totalAll,
        posts: totalPosts,
        people: totalPeople,
        communities: totalCommunities,
        total: activeTotalCount,
        // Legacy backward compatibility fields
        organizations: totalCommunities,
        organizations: orgResults.length > 0 ? orgResults.length : totalCommunities,
        groups: groupResults.length,
        discussions: totalDiscussions,
        opportunities: opportunityResults.length,
        events: postResults.filter(p => p.postType === 'event' || (p.event && p.event.title)).length
      },
      results: {
        all: pagedAll,
        posts: pagedPosts,
        people: pagedPeople,
        communities: pagedCommunities,
        // Legacy backward compatibility fields
        organizations: pagedCommunities,
        organizations: pagedOrgs.length > 0 ? pagedOrgs : pagedCommunities,
        groups: groupResults.slice(offset, offset + limitNum),
        discussions: discussionResults.slice(offset, offset + limitNum),
        opportunities: opportunityResults.slice(offset, offset + limitNum).map(o => ({ ...o, _id: o._id.toString() })),
        events: pagedPosts.filter(p => p.postType === 'event' || (p.event && p.event.title))
      }
    });
  } catch (error) {
    console.error('Unified search error:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Discovery Suggestions (People You May Know, Recommended Organizations, Recent Searches)
// @route   GET /api/search/suggestions
const getDiscoverySuggestions = async (req, res) => {
  try {
    const user = req.user;
    const currentUserId = user?._id;
    const blockedUserIds = await getBlockedUserIds(currentUserId);

    // People you may know
    const suggestedUsers = await User.find({
      _id: { $ne: currentUserId, $nin: blockedUserIds },
      'privacySettings.searchVisibility': { $ne: false },
      isActive: true
    })
      .limit(6)
      .select('fullName role department avatarUrl skills bio currentStatus titleOrDesignation rollNo followers following');

    // Organizations / Communities you may want to follow
    const suggestedOrganizations = await Organization.find({
      status: { $ne: 'archived' }
    })
      .limit(6)
      .select('name code type avatarUrl bannerUrl membersCount department description');

    const suggestedUserIds = suggestedUsers.map(u => u._id);
    const connMap = new Map();
    if (currentUserId && suggestedUserIds.length > 0) {
      const conns = await Connection.find({
        $or: [
          { requester: currentUserId, recipient: { $in: suggestedUserIds } },
          { recipient: currentUserId, requester: { $in: suggestedUserIds } }
        ]
      });
      conns.forEach(c => {
        const otherId = c.requester.toString() === currentUserId.toString()
          ? c.recipient.toString()
          : c.requester.toString();
        connMap.set(otherId, c);
      });
    }

    const formattedSuggestedUsers = suggestedUsers.map((u) => {
      const isFollowing = currentUserId && u.followers ? u.followers.some((f) => f.toString() === currentUserId.toString()) : false;
      const conn = connMap.get(u._id.toString());
      let connectionStatus = 'not_connected';
      let connectionId = null;

      if (conn) {
        connectionId = conn._id;
        if (conn.status === 'accepted') {
          connectionStatus = 'connected';
        } else if (conn.status === 'pending') {
          connectionStatus = conn.requester.toString() === currentUserId.toString()
            ? 'pending_sent'
            : 'pending_received';
        } else if (conn.status === 'rejected') {
          connectionStatus = 'rejected';
        }
      }

      return {
        _id: u._id,
        fullName: u.fullName,
        username: u.username || u.rollNo || 'user',
        role: u.role,
        department: u.department,
        avatarUrl: u.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${u._id}`,
        titleOrDesignation: u.titleOrDesignation || '',
        connectionStatus,
        connectionId,
        isConnected: connectionStatus === 'connected',
        isFollowing
      };
    });

    const formattedSuggestedOrgs = await Promise.all(
      suggestedOrganizations.map(async (org) => {
        let isMember = false;
        if (currentUserId) {
          const membership = await OrganizationMembership.findOne({
            user: currentUserId,
            organization: org._id,
            status: 'active'
          });
          isMember = !!membership;
        }
        return {
          _id: org._id,
          name: org.name,
          code: org.code,
          type: org.type,
          avatarUrl: org.avatarUrl,
          membersCount: org.membersCount || 0,
          description: org.description,
          isMember
        };
      })
    );

    const uDoc = await User.findById(currentUserId).select('recentSearches');

    return res.status(200).json({
      success: true,
      suggestedUsers: formattedSuggestedUsers,
      suggestedOrganizations: formattedSuggestedOrgs,
      recentSearches: (uDoc?.recentSearches || []).map(s => s.query)
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get dynamic @mention suggestions for post/comment/chat composer
// @route   GET /api/search/mentions
const getMentionSuggestions = async (req, res) => {
  try {
    const { q } = req.query;
    const currentUserId = req.user?._id;
    const queryTerm = (q || '').trim().replace(/^@/, '');
    const blockedUserIds = await getBlockedUserIds(currentUserId);

    let userQuery = { isActive: true, 'privacySettings.searchVisibility': { $ne: false }, _id: { $nin: blockedUserIds } };
    let orgQuery = { status: { $ne: 'archived' } };
    let groupQuery = {
      $or: [
        { privacy: 'public' },
        {
          privacy: 'private',
          $or: [
            { members: currentUserId },
            { admins: currentUserId },
            { createdBy: currentUserId }
          ]
        }
      ]
    };

    if (queryTerm) {
      userQuery.$or = [
        { fullName: { $regex: queryTerm, $options: 'i' } },
        { username: { $regex: queryTerm, $options: 'i' } },
        { rollNo: { $regex: queryTerm, $options: 'i' } }
      ];
      orgQuery.$or = [
        { name: { $regex: queryTerm, $options: 'i' } },
        { code: { $regex: queryTerm, $options: 'i' } }
      ];
      groupQuery = {
        $and: [
          groupQuery,
          {
            $or: [
              { name: { $regex: queryTerm, $options: 'i' } },
              { slug: { $regex: queryTerm, $options: 'i' } }
            ]
          }
        ]
      };
    }

    const matchedUsers = await User.find(userQuery)
      .limit(6)
      .select('fullName username avatarUrl role titleOrDesignation department rollNo');

    const matchedOrgs = await Organization.find(orgQuery)
      .limit(5)
      .select('name code type avatarUrl membersCount');

    const matchedGroups = await ChatGroup.find(groupQuery)
      .limit(5)
      .select('name slug privacy type members');

    const users = matchedUsers.map(u => ({
      type: 'user',
      _id: u._id,
      fullName: u.fullName,
      handle: u.username || u.rollNo || 'user',
      avatarUrl: u.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${u._id}`,
      subtitle: u.titleOrDesignation || u.department || u.role
    }));

    const organizations = matchedOrgs.map(o => ({
      type: 'organization',
      _id: o._id,
      name: o.name,
      handle: o.code ? o.code.toLowerCase() : o.name.toLowerCase().replace(/\s+/g, '_'),
      avatarUrl: o.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${o._id}`,
      subtitle: `${o.type.toUpperCase()} · ${o.membersCount || 0} members`
    }));

    const groups = matchedGroups.map(g => ({
      type: 'group',
      _id: g._id,
      name: g.name,
      handle: g.slug || g.name.toLowerCase().replace(/\s+/g, '-'),
      subtitle: `${g.privacy.toUpperCase()} GROUP · ${(g.members || []).length} members`
    }));

    return res.status(200).json({
      success: true,
      users,
      organizations,
      groups
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get user's recent searches
// @route   GET /api/search/recent
const getRecentSearches = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('recentSearches');
    return res.status(200).json({
      success: true,
      recentSearches: (user?.recentSearches || []).map(s => s.query)
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Add a recent search query
// @route   POST /api/search/recent
const addRecentSearch = async (req, res) => {
  try {
    const { query } = req.body;
    if (!query || !query.trim()) {
      return res.status(400).json({ success: false, message: 'Query parameter is required' });
    }

    const qTerm = query.trim();
    const user = await User.findById(req.user._id);
    if (user) {
      if (!user.recentSearches) user.recentSearches = [];
      user.recentSearches = user.recentSearches.filter(s => s.query.toLowerCase() !== qTerm.toLowerCase());
      user.recentSearches.unshift({ query: qTerm, searchedAt: new Date() });
      user.recentSearches = user.recentSearches.slice(0, 10);
      await user.save();
    }

    return res.status(200).json({
      success: true,
      message: 'Recent search saved',
      recentSearches: (user?.recentSearches || []).map(s => s.query)
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Clear recent searches
// @route   DELETE /api/search/recent
const clearRecentSearches = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (user) {
      user.recentSearches = [];
      await user.save();
    }

    return res.status(200).json({
      success: true,
      message: 'Recent searches cleared',
      recentSearches: []
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  unifiedSearch,
  getDiscoverySuggestions,
  getMentionSuggestions,
  getRecentSearches,
  addRecentSearch,
  clearRecentSearches
};
