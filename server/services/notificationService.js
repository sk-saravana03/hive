const Notification = require('../models/Notification');
const User = require('../models/User');
const { getIO } = require('../socket');
const { sendWebPushNotification } = require('../utils/webPush');

/**
 * Maps notification types to user notification settings categories
 */
const getCategoryForType = (type) => {
  const t = (type || '').toLowerCase();
  if (t.includes('like') || t.includes('post_like')) return 'likes';
  if (t.includes('comment') || t.includes('reply')) return 'comments';
  if (t.includes('mention')) return 'mentions';
  if (t.includes('follow') || t.includes('connection')) return 'connections';
  if (t.includes('message')) return 'messages';
  if (t.includes('group') || t.includes('community')) return 'groups';
  if (t.includes('discussion') || t.includes('qna')) return 'discussions';
  if (t.includes('call')) return 'calls';
  if (t.includes('event')) return 'events';
  return 'general';
};

/**
 * Canonical Notification Service
 */
const createAppNotification = async ({
  recipient,
  sender,
  type = 'system',
  title,
  content,
  link = '',
  entityType = '',
  entityId = '',
  eventKey = '',
  priority = 'medium'
}) => {
  try {
    if (!recipient) return null;

    const recipientIdStr = recipient.toString();
    const senderIdStr = sender ? sender.toString() : null;

    // 1. Self-Notification Prevention
    if (senderIdStr && senderIdStr === recipientIdStr) {
      return null;
    }

    // 2. Duplicate Prevention (Event Key Deduplication)
    if (eventKey) {
      const existingNotif = await Notification.findOne({ recipient, eventKey });
      if (existingNotif) {
        return existingNotif;
      }
    }

    // 3. Notification Preference Suppression Check
    const recipientUser = await User.findById(recipient);
    if (!recipientUser) return null;

    const category = getCategoryForType(type);
    if (recipientUser.notificationSettings && recipientUser.notificationSettings[category] === false) {
      console.log(`Notification suppressed by preference: ${type} (${category}) for user ${recipientIdStr}`);
      return null;
    }

    // Populate sender metadata if available
    let senderName = 'Campus Member';
    let senderAvatar = recipientUser.avatarUrl || '';

    if (sender) {
      const senderUser = await User.findById(sender).select('fullName avatarUrl');
      if (senderUser) {
        senderName = senderUser.fullName || senderName;
        senderAvatar = senderUser.avatarUrl || senderAvatar;
      }
    }

    // 4. Authoritative Database Creation
    const notification = await Notification.create({
      recipient,
      sender: sender || undefined,
      senderName,
      senderAvatar,
      type,
      priority,
      title: title || 'Campus Alert',
      content: content || 'You have a new update.',
      link,
      entityType,
      entityId: entityId ? entityId.toString() : '',
      eventKey: eventKey || '',
      isRead: false
    });

    // 5. Multi-Socket Realtime Delivery & Unread Count Update
    const unreadCount = await Notification.countDocuments({ recipient, isRead: false });

    const io = getIO();
    if (io) {
      io.to(`user:${recipientIdStr}`).emit('notification:new', notification);
      io.to(`user:${recipientIdStr}`).emit('notification:unread-count', { count: unreadCount });
    }

    // Web Push Integration
    sendWebPushNotification(recipient, notification).catch(() => {});

    return notification;
  } catch (error) {
    console.error('Error creating app notification:', error.message);
    return null;
  }
};

module.exports = {
  createAppNotification,
  getCategoryForType
};

