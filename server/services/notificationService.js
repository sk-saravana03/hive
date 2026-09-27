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
  status = 'pending',
  connection = null,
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

    // 2. Duplicate Prevention (Event Key & Connection Request Deduplication)
    if (eventKey) {
      const existingNotif = await Notification.findOne({ recipient, eventKey });
      if (existingNotif) {
        if (existingNotif.status === 'pending') {
          return existingNotif;
        }
        // If existing notification was already accepted/rejected, reactivate it as pending
        existingNotif.status = status || 'pending';
        existingNotif.title = title || '🤝 Connection Request';
        existingNotif.content = content || 'You have a new update.';
        existingNotif.isRead = false;
        existingNotif.readAt = null;
        existingNotif.createdAt = new Date();
        await existingNotif.save();

        const populatedNotification = await Notification.findById(existingNotif._id)
          .populate('sender', 'fullName role avatarUrl department email');
        const unreadCount = await Notification.countDocuments({ recipient, isRead: false });
        const io = getIO();
        if (io) {
          const payload = populatedNotification || existingNotif;
          io.to(`user:${recipientIdStr}`).emit('notification:new', payload);
          io.to(`user:${recipientIdStr}`).emit('notification:unread-count', { count: unreadCount });
        }
        return populatedNotification || existingNotif;
      }
    }

    if (type === 'CONNECTION_REQUEST') {
      const existingConnNotif = await Notification.findOne({
        recipient,
        sender,
        type: 'CONNECTION_REQUEST',
        status: 'pending'
      });
      if (existingConnNotif) {
        return existingConnNotif;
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
    let senderAvatar = '';
    let senderDepartment = '';
    let senderRole = '';

    if (sender) {
      const senderUser = await User.findById(sender).select('fullName avatarUrl department role');
      if (senderUser) {
        senderName = senderUser.fullName || senderName;
        senderAvatar = senderUser.avatarUrl || '';
        senderDepartment = senderUser.department || '';
        senderRole = senderUser.role || '';
      }
    }

    // 4. Authoritative Database Creation
    const notification = await Notification.create({
      recipient,
      sender: sender || undefined,
      senderName,
      senderAvatar,
      senderDepartment,
      senderRole,
      type,
      priority,
      title: title || 'Campus Alert',
      content: content || 'You have a new update.',
      link,
      entityType,
      entityId: entityId ? entityId.toString() : '',
      connection: entityType === 'connection' && entityId ? entityId : undefined,
      status: status || 'pending',
      eventKey: eventKey || '',
      isRead: false
    });

    // Populate sender metadata for socket payload
    const populatedNotification = await Notification.findById(notification._id)
      .populate('sender', 'fullName role avatarUrl department email');

    // 5. Multi-Socket Realtime Delivery & Unread Count Update
    const unreadCount = await Notification.countDocuments({ recipient, isRead: false });

    const io = getIO();
    if (io) {
      const payload = populatedNotification || notification;
      io.to(`user:${recipientIdStr}`).emit('notification:new', payload);
      io.to(`user:${recipientIdStr}`).emit('notification:unread-count', { count: unreadCount });
      console.log(`🔔 Delivered real-time notification to user:${recipientIdStr} (type: ${type})`);
    }

    // Web Push Integration
    sendWebPushNotification(recipient, populatedNotification || notification).catch(() => {});

    return populatedNotification || notification;
  } catch (error) {
    console.error('Error creating app notification:', error.message);
    return null;
  }
};

module.exports = {
  createAppNotification,
  getCategoryForType
};

