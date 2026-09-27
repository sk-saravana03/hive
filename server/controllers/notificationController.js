const Notification = require('../models/Notification');
const PushSubscription = require('../models/PushSubscription');
const User = require('../models/User');
const { getVapidPublicKey, sendWebPushNotification } = require('../utils/webPush');
const { getIO } = require('../socket');
const mongoose = require('mongoose');

const isDbConnected = () => mongoose.connection.readyState === 1;

// @desc    Get User Notifications with filtering & pagination
// @route   GET /api/notifications
const getNotifications = async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({ success: false, message: 'Database connecting...' });
    }

    const { filter = 'all', page = 1, limit = 20 } = req.query;
    const userId = req.user._id;

    let query = { recipient: userId };

    if (filter === 'unread') {
      query.isRead = false;
    } else if (filter === 'mentions') {
      query.type = { $in: ['MENTION', 'mention', 'message_mention', 'discussion_mention'] };
    } else if (filter === 'connections') {
      query.type = { $in: ['FOLLOW', 'connection', 'request_accepted', 'connection_request', 'CONNECTION_REQUEST', 'CONNECTION_ACCEPTED', 'MENTORSHIP_REQUEST', 'MENTORSHIP_ACCEPTED'] };
    } else if (filter === 'social') {
      query.type = { $in: ['POST_LIKE', 'like', 'POST_COMMENT', 'comment', 'COMMENT_REPLY', 'reply', 'POST_REPOST', 'repost'] };
    } else if (filter === 'groups') {
      query.type = { $in: ['COMMUNITY_INVITE', 'COMMUNITY_JOIN_ACCEPTED', 'COMMUNITY_JOIN_REJECTED', 'group_activity', 'member_added', 'member_removed'] };
    } else if (filter === 'discussions') {
      query.type = { $in: ['discussion_answer', 'discussion_reply', 'accepted_answer'] };
    }

    const pageNum = Math.max(1, parseInt(page, 10));
    const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10)));
    const skip = (pageNum - 1) * limitNum;

    const totalCount = await Notification.countDocuments(query);
    const unreadCount = await Notification.countDocuments({ recipient: userId, isRead: false });

    const notifications = await Notification.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .populate('sender', 'fullName role avatarUrl department email');

    // Synchronize pending connection request status with Connection records
    try {
      const Connection = require('../models/Connection');
      for (const notif of notifications) {
        if ((notif.type === 'CONNECTION_REQUEST' || notif.entityType === 'connection') && notif.status === 'pending') {
          let conn = null;
          if (notif.entityId && mongoose.Types.ObjectId.isValid(notif.entityId)) {
            conn = await Connection.findById(notif.entityId);
          }
          if (!conn && notif.sender) {
            const senderId = notif.sender._id || notif.sender;
            const ids = [userId.toString(), senderId.toString()].sort();
            conn = await Connection.findOne({ relationshipKey: `${ids[0]}_${ids[1]}` });
          }
          if (conn && conn.status !== 'pending') {
            notif.status = conn.status;
            if (conn.status === 'accepted') {
              notif.title = '🤝 Connection Accepted';
              notif.content = `You are now connected with ${notif.sender?.fullName || notif.senderName || 'user'}.`;
            } else if (conn.status === 'rejected') {
              notif.title = 'Connection Request Declined';
              notif.content = 'Connection request declined.';
            }
            Notification.findByIdAndUpdate(notif._id, {
              status: notif.status,
              title: notif.title,
              content: notif.content
            }).catch(() => {});
          }
        }
      }
    } catch (syncErr) {
      console.warn('Status sync error in getNotifications:', syncErr.message);
    }

    return res.status(200).json({
      success: true,
      count: notifications.length,
      totalCount,
      unreadCount,
      page: pageNum,
      pages: Math.ceil(totalCount / limitNum),
      notifications
    });
  } catch (error) {
    console.error('Error fetching notifications:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Unread Notification Count
// @route   GET /api/notifications/unread-count
const getUnreadCount = async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.status(200).json({ success: true, count: 0 });
    }

    const count = await Notification.countDocuments({
      recipient: req.user._id,
      isRead: false
    });

    return res.status(200).json({
      success: true,
      count,
      unreadCount: count
    });
  } catch (error) {
    return res.status(200).json({ success: true, count: 0, unreadCount: 0 });
  }
};

// @desc    Mark All Notifications as Read for Authenticated User
// @route   PUT /api/notifications/mark-read
const markAllAsRead = async (req, res) => {
  try {
    const userId = req.user._id;
    await Notification.updateMany(
      { recipient: userId, isRead: false },
      { $set: { isRead: true, readAt: new Date() } }
    );

    const io = getIO();
    if (io) {
      io.to(`user:${userId.toString()}`).emit('notification:unread-count', { count: 0 });
    }

    return res.status(200).json({
      success: true,
      message: 'All notifications marked as read',
      unreadCount: 0
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Mark Single Notification as Read (Strict Recipient Security Check)
// @route   PUT /api/notifications/:id/read
const markSingleRead = async (req, res) => {
  try {
    const notifId = req.params.id;
    const userId = req.user._id;

    const notifObj = await Notification.findById(notifId);
    if (!notifObj) {
      return res.status(404).json({ success: false, message: 'Notification not found' });
    }

    if (notifObj.recipient.toString() !== userId.toString()) {
      return res.status(403).json({ success: false, message: 'Forbidden: You do not have permission to modify this notification.' });
    }

    notifObj.isRead = true;
    notifObj.readAt = new Date();
    await notifObj.save();

    const unreadCount = await Notification.countDocuments({ recipient: userId, isRead: false });

    const io = getIO();
    if (io) {
      io.to(`user:${userId.toString()}`).emit('notification:unread-count', { count: unreadCount });
    }

    return res.status(200).json({
      success: true,
      notification: notifObj,
      unreadCount
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Delete / Dismiss a Notification (Recipient Security Check)
// @route   DELETE /api/notifications/:id
const deleteNotification = async (req, res) => {
  try {
    const notif = await Notification.findById(req.params.id);
    if (!notif) {
      return res.status(404).json({ success: false, message: 'Notification not found' });
    }

    if (notif.recipient.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Forbidden: You cannot delete another user\'s notification.' });
    }

    await notif.deleteOne();

    const unreadCount = await Notification.countDocuments({ recipient: req.user._id, isRead: false });

    return res.status(200).json({
      success: true,
      message: 'Notification dismissed.',
      unreadCount
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get VAPID Public Key for Web Push
// @route   GET /api/notifications/vapid-key
const getVapidKey = async (req, res) => {
  try {
    const publicKey = getVapidPublicKey();
    return res.status(200).json({ success: true, publicKey });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Subscribe to Web Push Notifications
// @route   POST /api/notifications/subscribe
const subscribeWebPush = async (req, res) => {
  try {
    const { subscription } = req.body;
    if (!subscription || !subscription.endpoint || !subscription.keys) {
      return res.status(400).json({ success: false, message: 'Invalid push subscription payload' });
    }

    let pushSub = await PushSubscription.findOne({ endpoint: subscription.endpoint });
    if (pushSub) {
      pushSub.user = req.user._id;
      pushSub.keys = subscription.keys;
      pushSub.userAgent = req.headers['user-agent'] || '';
      await pushSub.save();
    } else {
      pushSub = await PushSubscription.create({
        user: req.user._id,
        endpoint: subscription.endpoint,
        keys: subscription.keys,
        userAgent: req.headers['user-agent'] || ''
      });
    }

    return res.status(200).json({ success: true, message: 'Web Push subscription registered successfully.' });
  } catch (error) {
    console.error('Push Subscription Error:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Unsubscribe from Web Push Notifications
// @route   POST /api/notifications/unsubscribe
const unsubscribeWebPush = async (req, res) => {
  try {
    const { endpoint } = req.body;
    if (endpoint) {
      await PushSubscription.deleteOne({ endpoint, user: req.user._id });
    } else {
      await PushSubscription.deleteMany({ user: req.user._id });
    }
    return res.status(200).json({ success: true, message: 'Web Push subscription removed.' });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get User Notification Preferences
// @route   GET /api/notifications/preferences
const getNotificationPreferences = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('notificationSettings');
    return res.status(200).json({
      success: true,
      preferences: user?.notificationSettings || {
        likes: true,
        comments: true,
        mentions: true,
        connections: true,
        messages: true,
        groups: true,
        discussions: true,
        calls: true,
        events: true
      }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update User Notification Preferences
// @route   PUT /api/notifications/preferences
const updateNotificationPreferences = async (req, res) => {
  try {
    const { preferences } = req.body;
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    user.notificationSettings = {
      ...(user.notificationSettings || {}),
      ...preferences
    };

    await user.save();

    return res.status(200).json({
      success: true,
      message: 'Notification preferences saved',
      preferences: user.notificationSettings
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Accept Connection Request directly from a Notification
// @route   POST /api/notifications/:id/accept
const acceptConnectionFromNotification = async (req, res) => {
  try {
    const { id } = req.params;
    const currentUserId = req.user._id;

    const notif = await Notification.findById(id);
    if (!notif) {
      return res.status(404).json({ success: false, message: 'Notification not found.' });
    }

    if (notif.recipient.toString() !== currentUserId.toString()) {
      return res.status(403).json({ success: false, message: 'Unauthorized action on notification.' });
    }

    req.params.requestId = notif.entityId || notif.sender;
    const { acceptConnectionRequest } = require('./connectionController');
    return acceptConnectionRequest(req, res);
  } catch (error) {
    console.error('Error accepting connection from notification:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Reject Connection Request directly from a Notification
// @route   POST /api/notifications/:id/reject
const rejectConnectionFromNotification = async (req, res) => {
  try {
    const { id } = req.params;
    const currentUserId = req.user._id;

    const notif = await Notification.findById(id);
    if (!notif) {
      return res.status(404).json({ success: false, message: 'Notification not found.' });
    }

    if (notif.recipient.toString() !== currentUserId.toString()) {
      return res.status(403).json({ success: false, message: 'Unauthorized action on notification.' });
    }

    req.params.requestId = notif.entityId || notif.sender;
    const { rejectConnectionRequest } = require('./connectionController');
    return rejectConnectionRequest(req, res);
  } catch (error) {
    console.error('Error rejecting connection from notification:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  getNotifications,
  getUnreadCount,
  markAllAsRead,
  markSingleRead,
  deleteNotification,
  getVapidKey,
  subscribeWebPush,
  unsubscribeWebPush,
  getNotificationPreferences,
  updateNotificationPreferences,
  acceptConnectionFromNotification,
  rejectConnectionFromNotification
};
