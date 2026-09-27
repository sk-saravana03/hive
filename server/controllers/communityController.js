const Community = require('../models/Community');
const Post = require('../models/Post');
const User = require('../models/User');
const Notification = require('../models/Notification');
const { sendNotificationToUser } = require('../socket');
const { sendWebPushNotification } = require('../utils/webPush');
const { hasPermission, canModerateCommunity } = require('../config/permissions');
const mongoose = require('mongoose');

const isDbConnected = () => mongoose.connection.readyState === 1;

// @desc    Get all communities with category tabs and membership status
// @route   GET /api/communities
const getCommunities = async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({ success: false, message: 'Database connecting...' });
    }

    const { category, tab, search } = req.query;
    const user = req.user;
    let query = {};

    if (category && category !== 'all') {
      query.category = category;
    }

    if (search && search.trim()) {
      query.$or = [
        { name: { $regex: search.trim(), $options: 'i' } },
        { description: { $regex: search.trim(), $options: 'i' } },
        { department: { $regex: search.trim(), $options: 'i' } }
      ];
    }

    if (tab === 'my' && user) {
      query.members = user._id;
    }

    let communities = await Community.find(query).sort({ isOfficial: -1, membersCount: -1 });

    // Format output with viewer-specific membership flags
    const formatted = communities.map(c => {
      const isMember = user && c.members ? c.members.some(mId => mId.toString() === user._id.toString()) : false;
      const isLead = user && c.lead ? c.lead.toString() === user._id.toString() : false;
      const hasPendingRequest = user && c.joinRequests ? c.joinRequests.some(r => r.user && r.user.toString() === user._id.toString()) : false;

      return {
        ...c.toObject(),
        isMember,
        isLead,
        hasPendingRequest
      };
    });

    return res.status(200).json({
      success: true,
      count: formatted.length,
      communities: formatted
    });
  } catch (error) {
    console.error('Error getting communities:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get single community details by ID or Slug
// @route   GET /api/communities/:idOrSlug
const getCommunityBySlug = async (req, res) => {
  try {
    const { idOrSlug } = req.params;
    const user = req.user;
    let community;

    if (mongoose.Types.ObjectId.isValid(idOrSlug)) {
      community = await Community.findById(idOrSlug).populate('members', 'fullName email role avatarUrl department rollNo');
    } else {
      community = await Community.findOne({ slug: idOrSlug.toLowerCase() }).populate('members', 'fullName email role avatarUrl department rollNo');
    }

    if (!community) {
      return res.status(404).json({ success: false, message: 'Campus community not found.' });
    }

    const isMember = user && community.members ? community.members.some(m => m._id.toString() === user._id.toString() || m.toString() === user._id.toString()) : false;
    const isLead = user && community.lead ? community.lead.toString() === user._id.toString() : false;
    const isModerator = user && community.moderators ? community.moderators.some(mId => mId.toString() === user._id.toString()) : false;
    const hasPendingRequest = user && community.joinRequests ? community.joinRequests.some(r => r.user && r.user.toString() === user._id.toString()) : false;

    return res.status(200).json({
      success: true,
      community: {
        ...community.toObject(),
        isMember,
        isLead,
        isModerator: isLead || isModerator,
        hasPendingRequest
      }
    });
  } catch (error) {
    console.error('Error fetching community details:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get posts inside a specific community
// @route   GET /api/communities/:idOrSlug/posts
const getCommunityPosts = async (req, res) => {
  try {
    const { idOrSlug } = req.params;
    let community;

    if (mongoose.Types.ObjectId.isValid(idOrSlug)) {
      community = await Community.findById(idOrSlug);
    } else {
      community = await Community.findOne({ slug: idOrSlug.toLowerCase() });
    }

    if (!community) {
      return res.status(404).json({ success: false, message: 'Community not found.' });
    }

    const posts = await Post.find({
      $or: [
        { community: community._id },
        { tag: { $regex: community.name, $options: 'i' } },
        { department: community.department }
      ]
    })
      .populate('author', 'fullName email username avatarUrl role department titleOrDesignation rollNo')
      .sort({ createdAt: -1 })
      .limit(50);

    const user = req.user;
    const formatted = posts.map(p => {
      const pObj = p.toObject ? p.toObject() : p;
      const authorIdStr = p.author?._id ? p.author._id.toString() : p.author?.toString();
      const isAuthor = user && authorIdStr === user._id.toString();
      const isLiked = user && p.likes ? p.likes.some(id => id.toString() === user._id.toString()) : false;
      const isSaved = user && p.savedBy ? p.savedBy.some(id => id.toString() === user._id.toString()) : false;
      const likesCount = p.likes ? p.likes.length : 0;
      const commentsCount = p.repliesCount || 0;

      return {
        ...pObj,
        likesCount,
        commentsCount,
        isLiked,
        isSaved,
        canEdit: isAuthor,
        canDelete: isAuthor || (user && community.lead && community.lead.toString() === user._id.toString())
      };
    });

    return res.status(200).json({
      success: true,
      count: formatted.length,
      posts: formatted
    });
  } catch (error) {
    console.error('Error getting community posts:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Create a new community with role authorization
// @route   POST /api/communities
const createCommunity = async (req, res) => {
  try {
    const { name, description, category, privacy, department, rules, avatarUrl, bannerUrl } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, message: 'Community name is required.' });
    }

    const user = req.user;
    const generatedSlug = name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');

    const existing = await Community.findOne({ slug: generatedSlug });
    if (existing) {
      return res.status(400).json({ success: false, message: 'A community with a similar name already exists.' });
    }

    // Management Organization Authorization Guard:
    // Community creation is exclusively reserved for members/admins of the Management Organization.
    const { isManagementUser } = require('../middleware/roleMiddleware');
    const isMgmt = await isManagementUser(user._id);

    if (!isMgmt) {
      return res.status(403).json({
        success: false,
        message: 'Only Management users can create communities.'
      });
    }

    const newCommunity = await Community.create({
      name: name.trim(),
      slug: generatedSlug,
      description: description || `Official ${name} group at PSG College of Arts and Science.`,
      category: category || 'club',
      isOfficial: true,
      privacy: privacy || 'public',
      lead: user._id,
      createdBy: user._id,
      leadName: user.fullName || 'Management Official',
      leadRole: user.role || 'management',
      department: department || user.department || '',
      members: [user._id],
      membersCount: 1,
      rules: Array.isArray(rules) ? rules : ['Be respectful and keep discussions focused on campus and academic growth.'],
      avatarUrl: avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${generatedSlug}`,
      bannerUrl: bannerUrl || ''
    });


    return res.status(201).json({
      success: true,
      message: `${name} community created successfully!`,
      community: newCommunity
    });
  } catch (error) {
    console.error('Error creating community:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Join or Leave a community / Request access for private communities
// @route   POST /api/communities/:id/join
const toggleJoinCommunity = async (req, res) => {
  try {
    const community = await Community.findById(req.params.id);
    if (!community) {
      return res.status(404).json({ success: false, message: 'Community not found.' });
    }

    const userId = req.user._id;
    const isMember = community.members.some(mId => mId.toString() === userId.toString());

    if (isMember) {
      // Leave community (unless is the sole lead)
      if (community.lead.toString() === userId.toString()) {
        return res.status(400).json({ success: false, message: 'As community lead, you cannot leave your own community.' });
      }

      community.members = community.members.filter(mId => mId.toString() !== userId.toString());
      community.membersCount = Math.max(1, community.members.length);
      await community.save();

      return res.status(200).json({
        success: true,
        isMember: false,
        membersCount: community.membersCount,
        message: `You left ${community.name}.`
      });
    }

    // If Private Community: Toggle Join Request
    if (community.privacy === 'private') {
      const existingReqIndex = community.joinRequests.findIndex(r => r.user && r.user.toString() === userId.toString());

      if (existingReqIndex !== -1) {
        community.joinRequests.splice(existingReqIndex, 1);
        await community.save();
        return res.status(200).json({
          success: true,
          hasPendingRequest: false,
          message: 'Join request cancelled.'
        });
      } else {
        community.joinRequests.push({
          user: userId,
          userName: req.user.fullName || 'Campus Member',
          userRole: req.user.role || 'student',
          userAvatar: req.user.avatarUrl || '',
          userEmail: req.user.email || ''
        });
        await community.save();
        return res.status(200).json({
          success: true,
          hasPendingRequest: true,
          message: `Join request sent to ${community.name} moderators.`
        });
      }
    }

    // Public Community: Instant Join
    community.members.push(userId);
    community.membersCount = community.members.length;
    await community.save();

    return res.status(200).json({
      success: true,
      isMember: true,
      membersCount: community.membersCount,
      message: `Welcome to ${community.name}!`
    });
  } catch (error) {
    console.error('Error toggling community membership:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Approve a private community join request
// @route   POST /api/communities/:id/requests/:userId/approve
const approveJoinRequest = async (req, res) => {
  try {
    const { id, userId } = req.params;
    const community = await Community.findById(id);

    if (!community) {
      return res.status(404).json({ success: false, message: 'Community not found.' });
    }

    if (!canModerateCommunity(req.user, community)) {
      return res.status(403).json({ success: false, message: 'Forbidden: Only community leads or assigned moderators can approve join requests.' });
    }

    // Remove from join requests and add to members
    community.joinRequests = community.joinRequests.filter(r => r.user && r.user.toString() !== userId.toString());
    if (!community.members.some(m => m.toString() === userId.toString())) {
      community.members.push(userId);
      community.membersCount = community.members.length;
    }

    await community.save();

    // Trigger notification to user
    try {
      const notif = await Notification.create({
        recipient: userId,
        sender: req.user._id,
        senderName: req.user.fullName || 'Community Moderator',
        senderAvatar: req.user.avatarUrl,
        type: 'COMMUNITY_JOIN_ACCEPTED',
        priority: 'medium',
        title: 'Join Request Accepted',
        content: `Your request to join ${community.name} was accepted.`,
        link: `/communities/${community.slug || community._id}`
      });
      if (notif) {
        sendNotificationToUser(userId, notif);
        sendWebPushNotification(userId, notif);
      }
    } catch (err) {
      console.warn('Community approval notification error:', err.message);
    }

    return res.status(200).json({
      success: true,
      message: 'Member approved and added to community.',
      membersCount: community.membersCount
    });
  } catch (error) {
    console.error('Error approving join request:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Reject a private community join request
// @route   POST /api/communities/:id/requests/:userId/reject
const rejectJoinRequest = async (req, res) => {
  try {
    const { id, userId } = req.params;
    const community = await Community.findById(id);

    if (!community) {
      return res.status(404).json({ success: false, message: 'Community not found.' });
    }

    if (!canModerateCommunity(req.user, community)) {
      return res.status(403).json({ success: false, message: 'Forbidden: Only community leads or assigned moderators can manage join requests.' });
    }

    community.joinRequests = community.joinRequests.filter(r => r.user && r.user.toString() !== userId.toString());
    await community.save();

    // Trigger notification to user
    try {
      const notif = await Notification.create({
        recipient: userId,
        sender: req.user._id,
        senderName: req.user.fullName || 'Community Moderator',
        senderAvatar: req.user.avatarUrl,
        type: 'COMMUNITY_JOIN_REJECTED',
        priority: 'low',
        title: 'Join Request Declined',
        content: `Your request to join ${community.name} was rejected.`,
        link: '/explore'
      });
      if (notif) {
        sendNotificationToUser(userId, notif);
        sendWebPushNotification(userId, notif);
      }
    } catch (err) {
      console.warn('Community rejection notification error:', err.message);
    }

    return res.status(200).json({
      success: true,
      message: 'Join request dismissed.'
    });
  } catch (error) {
    console.error('Error rejecting join request:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update community settings (Lead/Moderator only)
// @route   PUT /api/communities/:id/settings
const updateCommunitySettings = async (req, res) => {
  try {
    const community = await Community.findById(req.params.id);
    if (!community) {
      return res.status(404).json({ success: false, message: 'Community not found.' });
    }

    const currentUserId = req.user._id;
    const isLead = community.lead.toString() === currentUserId.toString();
    const isMod = community.moderators.some(m => m.toString() === currentUserId.toString());

    if (!isLead && !isMod && req.user.role !== 'management') {
      return res.status(403).json({ success: false, message: 'Unauthorized to modify community settings.' });
    }

    const { description, rules, privacy, avatarUrl, bannerUrl } = req.body;
    if (description !== undefined) community.description = description;
    if (rules !== undefined) community.rules = Array.isArray(rules) ? rules : community.rules;
    if (privacy !== undefined) community.privacy = privacy;
    if (avatarUrl !== undefined) community.avatarUrl = avatarUrl;
    if (bannerUrl !== undefined) community.bannerUrl = bannerUrl;

    await community.save();

    return res.status(200).json({
      success: true,
      message: 'Community settings updated successfully.',
      community
    });
  } catch (error) {
    console.error('Error updating community settings:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  getCommunities,
  getCommunityBySlug,
  getCommunityPosts,
  createCommunity,
  toggleJoinCommunity,
  approveJoinRequest,
  rejectJoinRequest,
  updateCommunitySettings
};
