const User = require('../models/User');
const Post = require('../models/Post');
const Notification = require('../models/Notification');
const Connection = require('../models/Connection');
const { sendNotificationToUser, emitToUser } = require('../socket');
const { sendWebPushNotification } = require('../utils/webPush');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');

const isDbConnected = () => mongoose.connection.readyState === 1;

// @desc    Get user profile by ID, Email, or Roll Number with Backend Privacy Enforcement
// @route   GET /api/users/profile/:idOrEmail
const getUserProfile = async (req, res) => {
  try {
    const { idOrEmail } = req.params;
    let user;

    if (mongoose.Types.ObjectId.isValid(idOrEmail)) {
      user = await User.findById(idOrEmail);
    } else {
      user = await User.findOne({
        $or: [
          { email: idOrEmail.toLowerCase().trim() },
          { rollNo: idOrEmail.trim() }
        ]
      });
    }

    if (!user) {
      return res.status(404).json({ success: false, message: 'User profile not found' });
    }

    const currentUserId = req.user ? req.user._id : null;
    const isSelf = currentUserId && user._id.toString() === currentUserId.toString();

    // Bidirectional Block Check
    if (currentUserId && !isSelf) {
      const viewer = await User.findById(currentUserId).select('blockedUsers');
      const isViewerBlocking = viewer?.blockedUsers?.some(id => id.toString() === user._id.toString());
      const isTargetBlocking = user.blockedUsers?.some(id => id.toString() === currentUserId.toString());

      if (isViewerBlocking || isTargetBlocking) {
        return res.status(403).json({
          success: false,
          isBlocked: true,
          message: 'Profile unavailable due to block preferences.'
        });
      }
    }

    // Determine Connection Status strictly from Connection model
    let connectionStatus = 'not_connected';
    let connectionId = null;

    if (currentUserId && !isSelf) {
      const relKey = [currentUserId.toString(), user._id.toString()].sort().join('_');
      const conn = await Connection.findOne({ relationshipKey: relKey });

      if (conn) {
        connectionId = conn._id;
        if (conn.status === 'accepted') {
          connectionStatus = 'connected';
        } else if (conn.status === 'pending') {
          connectionStatus = conn.requester.toString() === currentUserId.toString() ? 'pending_sent' : 'pending_received';
        }
      }
    }

    const isConnected = connectionStatus === 'connected';
    const isFollowing = currentUserId ? (user.followers || []).some(fId => fId.toString() === currentUserId.toString()) : false;
    const isFollower = currentUserId ? (user.following || []).some(fId => fId.toString() === currentUserId.toString()) : false;

    // Authoritative Connection Count from MongoDB
    const actualConnectionsCount = await Connection.countDocuments({
      $or: [{ requester: user._id }, { recipient: user._id }],
      status: 'accepted'
    });

    // Compute Mutual Connections Count
    let mutualConnectionsCount = 0;
    if (currentUserId && !isSelf) {
      const myConns = await Connection.find({
        $or: [{ requester: currentUserId }, { recipient: currentUserId }],
        status: 'accepted'
      });
      const myUserIds = new Set(myConns.map(c => c.requester.toString() === currentUserId.toString() ? c.recipient.toString() : c.requester.toString()));

      const targetConns = await Connection.find({
        $or: [{ requester: user._id }, { recipient: user._id }],
        status: 'accepted'
      });
      const targetUserIds = new Set(targetConns.map(c => c.requester.toString() === user._id.toString() ? c.recipient.toString() : c.requester.toString()));

      mutualConnectionsCount = Array.from(myUserIds).filter(id => targetUserIds.has(id)).length;
    }

    // Authoritative canMessage Calculation
    let canMessage = true;
    let messagePrivacyReason = '';
    if (isSelf) {
      canMessage = false;
      messagePrivacyReason = 'Cannot message yourself';
    } else if (currentUserId) {
      const isSenderBlocking = req.user.blockedUsers && req.user.blockedUsers.some(bId => bId.toString() === user._id.toString());
      const isRecipientBlocking = user.blockedUsers && user.blockedUsers.some(bId => bId.toString() === currentUserId.toString());
      if (isSenderBlocking || isRecipientBlocking) {
        canMessage = false;
        messagePrivacyReason = 'Messaging unavailable due to block preferences.';
      } else {
        const msgPerm = user.privacySettings?.messagePermissions || user.privacySettings?.whoCanMessage || 'everyone';
        if (msgPerm === 'none') {
          canMessage = false;
          messagePrivacyReason = 'This user has disabled direct messaging.';
        } else if (msgPerm === 'connections_only' || msgPerm === 'only_connected') {
          const Message = require('../models/Message');
          const convId = [currentUserId.toString(), user._id.toString()].sort().join('_');
          const existingMsg = await Message.findOne({ conversationId: convId, isDeleted: { $ne: true } });
          if (!isConnected && !existingMsg) {
            canMessage = false;
            messagePrivacyReason = 'This user accepts direct messages from connections only.';
          }
        } else if (msgPerm === 'department_only') {
          const sameDept = req.user.department && user.department &&
            req.user.department.toLowerCase().trim() === user.department.toLowerCase().trim();
          if (!sameDept) {
            canMessage = false;
            messagePrivacyReason = `This user accepts direct messages from the ${user.department} department only.`;
          }
        }
      }
    }

    const privacy = user.privacySettings || { profileVisibility: user.profileVisibility || 'college_only' };
    const visibility = privacy.profileVisibility || 'college_only';

    // Backend Privacy Rule Enforcement:
    // If 'connections_only' and viewer is NOT connected and NOT self -> return redacted profile
    if (visibility === 'connections_only' && !isSelf && !isConnected) {
      return res.status(200).json({
        success: true,
        user: {
          _id: user._id,
          fullName: user.fullName,
          role: user.role,
          department: user.department,
          rollNo: user.rollNo,
          avatarUrl: user.avatarUrl,
          coverUrl: user.coverUrl || '',
          isVerifiedDomain: user.isVerifiedDomain,
          followersCount: (user.followers || []).length,
          followingCount: (user.following || []).length,
          connectionsCount: actualConnectionsCount,
          connectionStatus,
          connectionId,
          mutualConnectionsCount,
          isFollowing,
          isFollower,
          canMessage,
          messagePrivacyReason,
          isSelf: false,
          isRestricted: true,
          privacySettings: { profileVisibility: 'connections_only' },
          bio: '',
          skills: [],
          interests: [],
          achievements: [],
          education: [],
          professional: {},
          phoneNumber: ''
        }
      });
    }

    return res.status(200).json({
      success: true,
      user: {
        ...user.toAuthJSON(),
        connectionStatus,
        connectionId,
        mutualConnectionsCount,
        isFollowing,
        isFollower,
        canMessage,
        messagePrivacyReason,
        connectionsCount: actualConnectionsCount,
        followersCount: (user.followers || []).length,
        followingCount: (user.following || []).length,
        isSelf,
        isRestricted: false
      }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get posts published by a specific user (Protected by Privacy Settings)
// @route   GET /api/users/profile/:idOrEmail/posts
const getUserPosts = async (req, res) => {
  try {
    const { idOrEmail } = req.params;
    let user;

    if (mongoose.Types.ObjectId.isValid(idOrEmail)) {
      user = await User.findById(idOrEmail);
    } else {
      user = await User.findOne({
        $or: [
          { email: idOrEmail.toLowerCase().trim() },
          { rollNo: idOrEmail.trim() }
        ]
      });
    }

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const currentUserId = req.user ? req.user._id : null;
    const isSelf = currentUserId && user._id.toString() === currentUserId.toString();
    const isFollowing = currentUserId && user.followers ? user.followers.some(fId => fId.toString() === currentUserId.toString()) : false;
    const isFollower = currentUserId && user.following ? user.following.some(fId => fId.toString() === currentUserId.toString()) : false;
    const isConnection = isFollowing || isFollower;

    const privacy = user.privacySettings || { profileVisibility: user.profileVisibility || 'college_only' };
    if (privacy.profileVisibility === 'connections_only' && !isSelf && !isConnection) {
      return res.status(200).json({
        success: true,
        count: 0,
        posts: [],
        isRestricted: true,
        message: 'This user\'s publications are private to their connections.'
      });
    }

    const posts = await Post.find({ author: user._id })
      .populate('author', 'fullName email username avatarUrl role department titleOrDesignation rollNo')
      .populate({
        path: 'originalPost',
        populate: [
          { path: 'author', select: 'fullName email username avatarUrl role department titleOrDesignation rollNo' },
          { path: 'organization', select: 'name code avatarUrl type' }
        ]
      })
      .sort({ createdAt: -1 })
      .limit(50);

    const currentUser = req.user;
    const formattedPosts = posts.map(p => {
      const pObj = p.toObject ? p.toObject() : p;
      const authorIdStr = p.author?._id ? p.author._id.toString() : p.author?.toString();
      const isAuthor = currentUser && authorIdStr === currentUser._id.toString();

      const isLiked = currentUser && p.likes ? p.likes.some(id => id.toString() === currentUser._id.toString()) : false;
      const isSaved = currentUser && p.savedBy ? p.savedBy.some(id => id.toString() === currentUser._id.toString()) : false;
      const isReposted = currentUser && p.reposts ? p.reposts.some(id => id.toString() === currentUser._id.toString()) : false;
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
        isReposted,
        canEdit: isAuthor,
        canDelete: isAuthor || (currentUser && currentUser.role === 'management')
      };
    });

    return res.status(200).json({
      success: true,
      count: formattedPosts.length,
      posts: formattedPosts
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update user profile
// @route   PUT /api/users/profile
const updateProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (req.body.role || req.body.accountCategory || req.body.email || req.body.password) {
      if (req.body.role && req.body.role !== user.role) {
        return res.status(403).json({ success: false, message: 'Authorization roles cannot be self-modified.' });
      }
    }

    const {
      fullName,
      bio,
      titleOrDesignation,
      phoneNumber,
      avatarUrl,
      coverUrl,
      currentStatus,
      skills,
      interests,
      achievements,
      education,
      professional,
      profileVisibility
    } = req.body;

    if (fullName !== undefined && fullName.trim()) user.fullName = fullName.trim();

    if (bio !== undefined) user.bio = bio;
    if (titleOrDesignation !== undefined) user.titleOrDesignation = titleOrDesignation;
    if (phoneNumber !== undefined) user.phoneNumber = phoneNumber;
    if (avatarUrl !== undefined) user.avatarUrl = avatarUrl;
    if (coverUrl !== undefined) user.coverUrl = coverUrl;
    if (currentStatus !== undefined) user.currentStatus = currentStatus;
    if (skills !== undefined) user.skills = Array.isArray(skills) ? skills : user.skills;
    if (interests !== undefined) user.interests = Array.isArray(interests) ? interests : user.interests;
    if (achievements !== undefined) user.achievements = Array.isArray(achievements) ? achievements : user.achievements;
    if (education !== undefined) user.education = Array.isArray(education) ? education : user.education;
    if (professional !== undefined) user.professional = { ...user.professional, ...professional };
    if (profileVisibility !== undefined) {
      user.profileVisibility = profileVisibility;
      if (!user.privacySettings) user.privacySettings = {};
      user.privacySettings.profileVisibility = profileVisibility;
    }

    await user.save();

    return res.status(200).json({
      success: true,
      message: 'Profile updated successfully',
      user: user.toAuthJSON()
    });
  } catch (error) {
    console.error('Update Profile Error:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Follow or unfollow another user with Backend Connection Permission Guards
// @route   POST /api/users/:id/follow
const toggleFollowUser = async (req, res) => {
  try {
    const targetUserId = req.params.id;
    const currentUserId = req.user._id;

    if (currentUserId.toString() === targetUserId.toString()) {
      return res.status(400).json({ success: false, message: 'You cannot connect with yourself.' });
    }

    const targetUser = await User.findById(targetUserId);
    const currentUser = await User.findById(currentUserId);

    if (!targetUser || !currentUser) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const isFollowing = targetUser.followers && targetUser.followers.some(fId => fId.toString() === currentUserId.toString());

    if (isFollowing) {
      // Unfollow
      targetUser.followers = (targetUser.followers || []).filter(fId => fId.toString() !== currentUserId.toString());
      currentUser.following = (currentUser.following || []).filter(fId => fId.toString() !== targetUserId.toString());
      targetUser.manualFollowers = (targetUser.manualFollowers || []).filter(fId => fId.toString() !== currentUserId.toString());
      currentUser.manualFollowing = (currentUser.manualFollowing || []).filter(fId => fId.toString() !== targetUserId.toString());
      await targetUser.save();
      await currentUser.save();

      try {
        emitToUser(targetUserId, 'user:follow-updated', {
          followerId: currentUserId,
          isFollowing: false,
          followersCount: targetUser.followers.length,
          followingCount: targetUser.following.length
        });
        emitToUser(currentUserId, 'user:follow-updated', {
          targetUserId,
          isFollowing: false,
          followersCount: currentUser.followers.length,
          followingCount: currentUser.following.length
        });
      } catch (sErr) {}

      return res.status(200).json({
        success: true,
        isFollowing: false,
        followersCount: targetUser.followers.length,
        followingCount: targetUser.following.length,
        message: `Unfollowed ${targetUser.fullName}`
      });
    }

    // Backend Connection Permission Guard:
    const connPerm = targetUser.privacySettings?.connectionPermissions || 'everyone';
    if (connPerm === 'none') {
      return res.status(403).json({
        success: false,
        message: 'This user has disabled new connections.'
      });
    }

    if (connPerm === 'department_only') {
      const sameDept = currentUser.department && targetUser.department &&
        currentUser.department.toLowerCase().trim() === targetUser.department.toLowerCase().trim();
      if (!sameDept) {
        return res.status(403).json({
          success: false,
          message: `This user only accepts connections from the ${targetUser.department} department.`
        });
      }
    }

    if (!targetUser.followers) targetUser.followers = [];
    if (!currentUser.following) currentUser.following = [];
    if (!targetUser.manualFollowers) targetUser.manualFollowers = [];
    if (!currentUser.manualFollowing) currentUser.manualFollowing = [];

    if (!targetUser.followers.some(fId => fId.toString() === currentUserId.toString())) {
      targetUser.followers.push(currentUserId);
    }
    if (!currentUser.following.some(fId => fId.toString() === targetUserId.toString())) {
      currentUser.following.push(targetUserId);
    }
    if (!targetUser.manualFollowers.some(fId => fId.toString() === currentUserId.toString())) {
      targetUser.manualFollowers.push(currentUserId);
    }
    if (!currentUser.manualFollowing.some(fId => fId.toString() === targetUserId.toString())) {
      currentUser.manualFollowing.push(targetUserId);
    }

    await targetUser.save();
    await currentUser.save();

    // Send follow notification to targetUser
    try {
      const notif = await Notification.create({
        recipient: targetUserId,
        sender: currentUserId,
        senderName: currentUser.fullName || 'Campus Member',
        senderAvatar: currentUser.avatarUrl,
        type: 'FOLLOW',
        priority: 'medium',
        title: 'New Follower',
        content: `${currentUser.fullName} started following you.`,
        link: `/profile/${currentUserId}`
      });
      if (notif) {
        sendNotificationToUser(targetUserId, notif);
        sendWebPushNotification(targetUserId, notif);
      }
    } catch (notifErr) {
      console.warn('Connection notification notice:', notifErr.message);
    }

    try {
      emitToUser(targetUserId, 'user:follow-updated', {
        followerId: currentUserId,
        isFollowing: true,
        followersCount: targetUser.followers.length,
        followingCount: targetUser.following.length
      });
    } catch (sErr) {}

    return res.status(200).json({
      success: true,
      isFollowing: true,
      followersCount: targetUser.followers.length,
      followingCount: targetUser.following.length,
      message: `Now following ${targetUser.fullName}`
    });
  } catch (error) {
    console.error('Follow Toggle Error:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Account Identity Details
// @route   GET /api/users/settings/account
const getAccountDetails = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    return res.status(200).json({
      success: true,
      account: {
        _id: user._id,
        fullName: user.fullName,
        username: user.username,
        email: user.email,
        role: user.role,
        accountCategory: user.accountCategory,
        department: user.department,
        collegeName: user.collegeName,
        isActive: user.isActive !== false,
        createdAt: user.createdAt
      }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update Privacy Settings
// @route   PUT /api/users/settings/privacy
const updatePrivacySettings = async (req, res) => {
  try {
    const { profileVisibility, messagePermissions, whoCanMessage, connectionPermissions, searchVisibility } = req.body;
    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (!user.privacySettings) user.privacySettings = {};

    if (profileVisibility !== undefined) {
      user.privacySettings.profileVisibility = profileVisibility;
      user.profileVisibility = profileVisibility;
    }
    const resolvedMsgPerm = whoCanMessage !== undefined ? whoCanMessage : messagePermissions;
    if (resolvedMsgPerm !== undefined) {
      user.privacySettings.messagePermissions = resolvedMsgPerm;
      user.privacySettings.whoCanMessage = resolvedMsgPerm;
    }
    if (connectionPermissions !== undefined) user.privacySettings.connectionPermissions = connectionPermissions;
    if (searchVisibility !== undefined) user.privacySettings.searchVisibility = searchVisibility;

    user.markModified('privacySettings');
    await user.save();

    return res.status(200).json({
      success: true,
      message: 'Privacy settings updated successfully.',
      privacySettings: user.privacySettings,
      user: user.toAuthJSON()
    });
  } catch (error) {
    console.error('Update Privacy Settings Error:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update Notification Preferences
// @route   PUT /api/users/settings/notifications
const updateNotificationSettings = async (req, res) => {
  try {
    const {
      messageNotifications, communityNotifications, socialNotifications, alumniMuteGeneralChats,
      likes, comments, mentions, connections, messages, groups, discussions, calls, events
    } = req.body;
    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (!user.notificationSettings) user.notificationSettings = {};

    if (messageNotifications !== undefined) user.notificationSettings.messageNotifications = messageNotifications;
    if (communityNotifications !== undefined) user.notificationSettings.communityNotifications = communityNotifications;
    if (socialNotifications !== undefined) user.notificationSettings.socialNotifications = socialNotifications;
    if (likes !== undefined) user.notificationSettings.likes = likes;
    if (comments !== undefined) user.notificationSettings.comments = comments;
    if (mentions !== undefined) user.notificationSettings.mentions = mentions;
    if (connections !== undefined) user.notificationSettings.connections = connections;
    if (messages !== undefined) user.notificationSettings.messages = messages;
    if (groups !== undefined) user.notificationSettings.groups = groups;
    if (discussions !== undefined) user.notificationSettings.discussions = discussions;
    if (calls !== undefined) user.notificationSettings.calls = calls;
    if (events !== undefined) user.notificationSettings.events = events;
    if (alumniMuteGeneralChats !== undefined) user.alumniMuteGeneralChats = alumniMuteGeneralChats;

    user.markModified('notificationSettings');
    await user.save();

    return res.status(200).json({
      success: true,
      message: 'Notification preferences saved successfully.',
      notificationSettings: user.notificationSettings,
      alumniMuteGeneralChats: user.alumniMuteGeneralChats,
      user: user.toAuthJSON()
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Real Active Sessions
// @route   GET /api/users/settings/sessions
const getActiveSessions = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    let sessions = user.activeSessions || [];
    if (sessions.length === 0) {
      sessions = [{
        sessionId: req.sessionId || 'sess_default',
        device: 'Web Browser Workstation',
        browser: 'Chrome / Vite Client',
        ip: req.ip || '127.0.0.1',
        createdAt: new Date(),
        lastActive: new Date()
      }];
    }

    const formattedSessions = sessions.map(s => {
      const sObj = s.toObject ? s.toObject() : s;
      return {
        ...sObj,
        isCurrent: sObj.sessionId === req.sessionId || sessions.length === 1
      };
    });

    return res.status(200).json({
      success: true,
      sessions: formattedSessions
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Logout specific session
// @route   DELETE /api/users/settings/sessions/:sessionId
const logoutSession = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    user.activeSessions = (user.activeSessions || []).filter(s => s.sessionId !== sessionId);
    await user.save();

    return res.status(200).json({
      success: true,
      message: 'Session terminated successfully.'
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Logout other active sessions
// @route   POST /api/users/settings/sessions/logout-other
const logoutOtherSessions = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const currentSessionId = req.sessionId;
    if (currentSessionId && Array.isArray(user.activeSessions)) {
      user.activeSessions = user.activeSessions.filter(s => s.sessionId === currentSessionId);
    } else if (Array.isArray(user.activeSessions) && user.activeSessions.length > 0) {
      user.activeSessions = [user.activeSessions[user.activeSessions.length - 1]];
    }
    user.markModified('activeSessions');
    await user.save();

    return res.status(200).json({
      success: true,
      message: 'All other active sessions logged out successfully.'
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Logout all devices (Global Token Revocation)
// @route   POST /api/users/settings/sessions/logout-all
const logoutAllDevices = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (user) {
      user.tokenVersion = (user.tokenVersion || 1) + 1;
      user.activeSessions = [];
      await user.save();
    }

    return res.status(200).json({
      success: true,
      message: 'All active device sessions have been invalidated.'
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update password in Settings
// @route   PUT /api/users/settings/password
const updatePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ success: false, message: 'Please provide both current password and new password.' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ success: false, message: 'New password must be at least 6 characters long.' });
    }

    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Current password does not match.' });
    }

    const isSamePassword = await bcrypt.compare(newPassword, user.password);
    if (isSamePassword) {
      return res.status(400).json({ success: false, message: 'New password cannot be the same as current password.' });
    }

    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(newPassword, salt);
    user.tokenVersion = (user.tokenVersion || 1) + 1;
    user.activeSessions = [];
    await user.save();

    return res.status(200).json({
      success: true,
      message: 'Password updated successfully! Active sessions have been invalidated.'
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Deactivate account
// @route   POST /api/users/settings/deactivate
const deactivateAccount = async (req, res) => {
  try {
    const { password } = req.body;
    if (!password) {
      return res.status(400).json({ success: false, message: 'Password confirmation required for account deactivation.' });
    }

    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Incorrect password confirmation.' });
    }

    user.isActive = false;
    user.tokenVersion = (user.tokenVersion || 1) + 1;
    user.activeSessions = [];
    await user.save();

    return res.status(200).json({
      success: true,
      message: 'Account deactivated successfully. You have been logged out.',
      isActive: false
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Reactivate account
// @route   POST /api/users/settings/reactivate
const reactivateAccount = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required.' });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user) {
      return res.status(404).json({ success: false, message: 'User account not found.' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Incorrect credentials.' });
    }

    user.isActive = true;
    await user.save();

    return res.status(200).json({
      success: true,
      message: 'Account reactivated successfully. You may now log in.',
      isActive: true
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Toggle account activation status
// @route   PUT /api/users/settings/status
const toggleAccountStatus = async (req, res) => {
  try {
    const { isActive, password } = req.body;
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (password) {
      const isMatch = await bcrypt.compare(password, user.password);
      if (!isMatch) {
        return res.status(401).json({ success: false, message: 'Incorrect password confirmation.' });
      }
    }

    user.isActive = isActive !== undefined ? Boolean(isActive) : !user.isActive;
    if (!user.isActive) {
      user.tokenVersion = (user.tokenVersion || 1) + 1;
      user.activeSessions = [];
    }
    await user.save();

    return res.status(200).json({
      success: true,
      message: user.isActive ? 'Account activated successfully.' : 'Account deactivated successfully.',
      isActive: user.isActive,
      user: user.toAuthJSON()
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get list of blocked users
// @route   GET /api/users/settings/blocked
const getBlockedUsers = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).populate('blockedUsers', 'fullName email role department avatarUrl titleOrDesignation rollNo');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    return res.status(200).json({
      success: true,
      blockedUsers: user.blockedUsers || []
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Block a user
// @route   POST /api/users/:id/block
const blockUser = async (req, res) => {
  try {
    const targetUserId = req.params.id;
    const currentUserId = req.user._id;

    if (currentUserId.toString() === targetUserId.toString()) {
      return res.status(400).json({ success: false, message: 'You cannot block yourself.' });
    }

    await User.findByIdAndUpdate(currentUserId, { $addToSet: { blockedUsers: targetUserId } });

    // Mark active connection as removed
    const relKey = [currentUserId.toString(), targetUserId.toString()].sort().join('_');
    await Connection.findOneAndUpdate({ relationshipKey: relKey }, { status: 'removed' });

    // Clean up followers / following arrays
    await User.findByIdAndUpdate(currentUserId, { $pull: { followers: targetUserId, following: targetUserId } });
    await User.findByIdAndUpdate(targetUserId, { $pull: { followers: currentUserId, following: currentUserId } });

    return res.status(200).json({
      success: true,
      message: 'User blocked successfully.',
      isBlocked: true
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Unblock a user
// @route   POST /api/users/:id/unblock
const unblockUser = async (req, res) => {
  try {
    const targetUserId = req.params.id;
    const currentUserId = req.user._id;

    await User.findByIdAndUpdate(currentUserId, { $pull: { blockedUsers: targetUserId } });

    return res.status(200).json({
      success: true,
      message: 'User unblocked successfully.',
      isBlocked: false
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  getAccountDetails,
  getUserProfile,
  getUserPosts,
  updateProfile,
  toggleFollowUser,
  updatePrivacySettings,
  updateNotificationSettings,
  getActiveSessions,
  logoutSession,
  logoutOtherSessions,
  logoutAllDevices,
  updatePassword,
  deactivateAccount,
  reactivateAccount,
  toggleAccountStatus,
  getBlockedUsers,
  blockUser,
  unblockUser
};
