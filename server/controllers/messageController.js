const Message = require('../models/Message');
const User = require('../models/User');
const ChatGroup = require('../models/ChatGroup');
const Notification = require('../models/Notification');
const MessageRequest = require('../models/MessageRequest');
const { sendNotificationToUser, emitToUser, getIO } = require('../socket');
const { sendWebPushNotification } = require('../utils/webPush');
const mongoose = require('mongoose');

const isDbConnected = () => mongoose.connection.readyState === 1;

// Helper to generate deterministic DM conversation ID
const getConversationId = (userId1, userId2) => {
  return [userId1.toString(), userId2.toString()].sort().join('_');
};

// Helper to extract @mentions from message content and notify authorized users ONLY
const sendMentionNotificationsForMessage = async (text, senderUser, messageObj) => {
  if (!text) return;
  const matches = text.match(/@([a-zA-Z0-9_\.\-]+)/g);
  if (!matches || matches.length === 0) return;

  const handles = [...new Set(matches.map(m => m.substring(1)))];

  // If group message, fetch group members to enforce private group mention security
  let allowedMemberIds = null;
  if (messageObj.groupId) {
    const group = await ChatGroup.findById(messageObj.groupId);
    if (group && group.privacy === 'private') {
      allowedMemberIds = new Set((group.members || []).map(m => m.toString()));
    }
  }

  for (const handle of handles) {
    const mentionedUser = await User.findOne({
      $or: [
        { username: new RegExp(`^${handle}$`, 'i') },
        { email: new RegExp(`^${handle}@`, 'i') },
        { fullName: new RegExp(handle.replace(/_/g, ' '), 'i') }
      ]
    });

    if (mentionedUser && mentionedUser._id.toString() !== senderUser._id.toString()) {
      // SECURITY: In private groups, do NOT notify or expose mentioned user if they are not a member!
      if (allowedMemberIds && !allowedMemberIds.has(mentionedUser._id.toString())) {
        console.warn(`Mention skipped: User ${mentionedUser.username} is not a member of private group ${messageObj.groupId}`);
        continue;
      }

      try {
        const notif = await Notification.create({
          recipient: mentionedUser._id,
          sender: senderUser._id,
          senderName: senderUser.fullName || 'Campus Member',
          senderAvatar: senderUser.avatarUrl,
          type: 'MENTION',
          title: 'Mentioned in Chat',
          content: `${senderUser.fullName || 'Campus Member'} mentioned you in a message: "${text.substring(0, 35)}"`,
          link: messageObj.groupId ? `/messages?group=${messageObj.groupId}` : `/messages?dm=${senderUser._id}`
        });
        sendNotificationToUser(mentionedUser._id, notif);
        sendWebPushNotification(mentionedUser._id, notif);
      } catch (err) {
        console.warn('Message mention notification error:', err.message);
      }
    }
  }
};

// Helper to broadcast room events (Group or DM)
const broadcastMessageEvent = (event, data, groupOrConvId) => {
  const io = getIO();
  if (!io || !groupOrConvId) return;

  const room = groupOrConvId.toString().startsWith('group_') || groupOrConvId.toString().length === 24
    ? `group:${groupOrConvId}`
    : `conversation:${groupOrConvId}`;

  io.to(room).emit(event, data);
};

// Helper to validate parent reply message
const validateReplyParent = async (replyTo, expectedConversationId, expectedGroupId) => {
  if (!replyTo) return null;
  const parentId = typeof replyTo === 'object' ? (replyTo.messageId || replyTo._id) : replyTo;
  if (!parentId || !mongoose.Types.ObjectId.isValid(parentId)) return null;

  const parentMsg = await Message.findById(parentId);
  if (!parentMsg || parentMsg.isDeleted) {
    throw new Error('Parent reply message not found or has been deleted.');
  }

  // Cross-conversation reply rejection validation
  if (expectedGroupId) {
    if (!parentMsg.groupId || parentMsg.groupId.toString() !== expectedGroupId.toString()) {
      throw new Error('Cross-conversation reply is not allowed: Parent message belongs to a different group.');
    }
  } else if (expectedConversationId) {
    if (!parentMsg.conversationId || parentMsg.conversationId !== expectedConversationId) {
      throw new Error('Cross-conversation reply is not allowed: Parent message belongs to a different conversation.');
    }
  }

  return {
    messageId: parentMsg._id,
    authorName: parentMsg.authorName,
    text: parentMsg.text
  };
};

// @desc    Get channel messages for Department or Club servers
// @route   GET /api/messages/channels/:serverId/:channelId
const getChannelMessages = async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({ success: false, message: 'Database connecting...' });
    }

    const { serverId, channelId } = req.params;
    let messages = await Message.find({
      type: 'channel',
      server: serverId,
      channel: channelId,
      isDeleted: { $ne: true }
    })
      .sort({ createdAt: 1 })
      .limit(100);

    return res.status(200).json({
      success: true,
      count: messages.length,
      messages
    });
  } catch (error) {
    console.error('Error fetching channel messages:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Send a message to a channel
// @route   POST /api/messages/channels/:serverId/:channelId
const sendChannelMessage = async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({ success: false, message: 'Database connecting...' });
    }

    const { serverId, channelId } = req.params;
    const { text, mediaUrl, attachments, replyTo } = req.body;

    if ((!text || !text.trim()) && !mediaUrl && (!attachments || attachments.length === 0)) {
      return res.status(400).json({ success: false, message: 'Message content or attachment is required' });
    }

    const user = req.user;
    const formattedAttachments = Array.isArray(attachments) ? attachments.map(a => ({
      url: a.url || a.link || '',
      filename: a.filename || a.name || 'Attachment',
      mimeType: a.mimeType || a.type || 'application/octet-stream',
      size: a.size || 0
    })) : [];

    const validatedReply = await validateReplyParent(replyTo, null, null);

    const message = await Message.create({
      type: 'channel',
      server: serverId,
      channel: channelId,
      sender: user._id,
      authorName: user.fullName || 'Campus Member',
      authorRole: user.role || 'student',
      badge: user.departmentCode || (user.role === 'faculty' ? 'FACULTY' : user.role === 'alumni' ? 'ALUMNI' : 'STUDENT'),
      authorAvatar: user.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${user.email}`,
      text: (text || '').trim(),
      mediaUrl: mediaUrl || '',
      mediaType: mediaUrl ? 'image' : (formattedAttachments.length > 0 ? 'file' : 'none'),
      attachments: formattedAttachments,
      replyTo: validatedReply || undefined,
      status: 'sent'
    });

    sendMentionNotificationsForMessage((text || ''), user, message);

    return res.status(201).json({
      success: true,
      message
    });
  } catch (error) {
    console.error('Error sending channel message:', error);
    return res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Get user's 1-on-1 direct message conversations
// @route   GET /api/messages/conversations
const getDirectConversations = async (req, res) => {
  try {
    const userId = req.user._id;

    const directMessages = await Message.find({
      type: 'direct',
      $or: [{ sender: userId }, { recipient: userId }],
      isDeleted: { $ne: true }
    })
      .sort({ createdAt: -1 })
      .populate('sender', 'fullName role avatarUrl department currentStatus email')
      .populate('recipient', 'fullName role avatarUrl department currentStatus email');

    const convMap = new Map();
    for (const msg of directMessages) {
      const otherUser = msg.sender._id.toString() === userId.toString() ? msg.recipient : msg.sender;
      if (!otherUser || !otherUser._id) continue;

      const otherId = otherUser._id.toString();
      if (!convMap.has(otherId)) {
        convMap.set(otherId, {
          user: otherUser,
          conversationId: msg.conversationId || getConversationId(userId, otherId),
          lastMessage: msg.text || (msg.mediaUrl ? '📷 Photo attachment' : (msg.attachments?.length > 0 ? '📎 File attachment' : '')),
          lastMessageTime: msg.createdAt,
          lastSenderId: msg.sender._id,
          unreadCount: 0
        });
      }

      if (msg.recipient && msg.recipient._id.toString() === userId.toString() && msg.status !== 'read') {
        const item = convMap.get(otherId);
        item.unreadCount = (item.unreadCount || 0) + 1;
      }
    }

    const requestedDm = req.query.dm;
    if (requestedDm && mongoose.Types.ObjectId.isValid(requestedDm) && requestedDm.toString() !== userId.toString()) {
      if (!convMap.has(requestedDm.toString())) {
        const targetPeer = await User.findById(requestedDm).select('fullName role avatarUrl department currentStatus email');
        if (targetPeer) {
          convMap.set(requestedDm.toString(), {
            user: targetPeer,
            conversationId: getConversationId(userId, targetPeer._id),
            lastMessage: '',
            lastMessageTime: new Date(),
            lastSenderId: null,
            unreadCount: 0
          });
        }
      }
    }

    const conversations = Array.from(convMap.values());

    return res.status(200).json({
      success: true,
      count: conversations.length,
      conversations
    });
  } catch (error) {
    console.error('Error fetching conversations:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Open / Get DM conversation between current user and recipient
// @route   POST /api/messages/conversations/open/:recipientId
// @route   POST /api/messages/conversations/open
const openDirectConversation = async (req, res) => {
  try {
    const userId = req.user._id;
    const recipientId = req.params.recipientId || req.body.recipientId || req.body.userId;

    if (!recipientId || !mongoose.Types.ObjectId.isValid(recipientId)) {
      return res.status(400).json({ success: false, message: 'Valid recipient ID is required.' });
    }

    if (userId.toString() === recipientId.toString()) {
      return res.status(400).json({ success: false, message: 'Cannot start a conversation with yourself.' });
    }

    const recipientUser = await User.findById(recipientId).select('fullName role avatarUrl department currentStatus email blockedUsers privacySettings');
    if (!recipientUser) {
      return res.status(404).json({ success: false, message: 'Recipient not found.' });
    }

    const conversationId = getConversationId(userId, recipientId);

    const isSenderBlocking = req.user.blockedUsers && req.user.blockedUsers.some(bId => bId.toString() === recipientId.toString());
    const isRecipientBlocking = recipientUser.blockedUsers && recipientUser.blockedUsers.some(bId => bId.toString() === userId.toString());

    if (isSenderBlocking || isRecipientBlocking) {
      return res.status(403).json({ success: false, message: 'Messaging unavailable due to block preferences.' });
    }

    const msgPerm = recipientUser.privacySettings?.messagePermissions || recipientUser.privacySettings?.whoCanMessage || 'everyone';
    if (msgPerm === 'none') {
      return res.status(403).json({ success: false, message: 'This user has disabled direct messaging.' });
    }

    if (msgPerm === 'connections_only' || msgPerm === 'only_connected') {
      const relKey = [userId.toString(), recipientId.toString()].sort().join('_');
      const Connection = require('../models/Connection');
      const conn = await Connection.findOne({ relationshipKey: relKey, status: 'accepted' });
      const existingMessage = await Message.findOne({
        conversationId,
        isDeleted: { $ne: true }
      });
      if (!conn && !existingMessage) {
        return res.status(403).json({ success: false, message: 'This user accepts direct messages from connections only.' });
      }
    }

    if (msgPerm === 'department_only') {
      const sameDept = req.user.department && recipientUser.department &&
        req.user.department.toLowerCase().trim() === recipientUser.department.toLowerCase().trim();
      if (!sameDept) {
        return res.status(403).json({ success: false, message: `This user accepts direct messages from the ${recipientUser.department} department only.` });
      }
    }

    return res.status(200).json({
      success: true,
      conversationId,
      recipient: recipientUser,
      canMessage: true
    });
  } catch (error) {
    console.error('Error opening conversation:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get 1-on-1 direct messages between current user and recipient
// @route   GET /api/messages/direct/:recipientId
const getDirectMessages = async (req, res) => {
  try {
    const userId = req.user._id;
    const { recipientId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(recipientId)) {
      return res.status(400).json({ success: false, message: 'Invalid recipient ID' });
    }

    const recipientUser = await User.findById(recipientId).select('fullName role avatarUrl department currentStatus email blockedUsers privacySettings');
    if (!recipientUser) {
      return res.status(404).json({ success: false, message: 'Recipient not found' });
    }

    const conversationId = getConversationId(userId, recipientId);

    // Determine canMessage based on privacy
    let canMessage = true;
    let privacyReason = '';

    const isSenderBlocking = req.user.blockedUsers && req.user.blockedUsers.some(bId => bId.toString() === recipientId.toString());
    const isRecipientBlocking = recipientUser.blockedUsers && recipientUser.blockedUsers.some(bId => bId.toString() === userId.toString());

    if (isSenderBlocking || isRecipientBlocking) {
      canMessage = false;
      privacyReason = 'Messaging unavailable due to block preferences.';
    } else {
      const msgPerm = recipientUser.privacySettings?.messagePermissions || recipientUser.privacySettings?.whoCanMessage || 'everyone';
      if (msgPerm === 'none') {
        canMessage = false;
        privacyReason = 'This user has disabled direct messaging.';
      } else if (msgPerm === 'connections_only' || msgPerm === 'only_connected') {
        const relKey = [userId.toString(), recipientId.toString()].sort().join('_');
        const Connection = require('../models/Connection');
        const conn = await Connection.findOne({ relationshipKey: relKey, status: 'accepted' });
        const existingMsg = await Message.findOne({ conversationId, isDeleted: { $ne: true } });
        if (!conn && !existingMsg) {
          canMessage = false;
          privacyReason = 'This user accepts direct messages from connections only.';
        }
      } else if (msgPerm === 'department_only') {
        const sameDept = req.user.department && recipientUser.department &&
          req.user.department.toLowerCase().trim() === recipientUser.department.toLowerCase().trim();
        if (!sameDept) {
          canMessage = false;
          privacyReason = `This user accepts direct messages from the ${recipientUser.department} department only.`;
        }
      }
    }

    // Mark incoming unread messages as read in DB
    await Message.updateMany(
      { conversationId, recipient: userId, status: { $ne: 'read' } },
      { $set: { status: 'read' } }
    );

    let messages = await Message.find({
      conversationId,
      isDeleted: { $ne: true }
    }).sort({ createdAt: 1 });

    return res.status(200).json({
      success: true,
      count: messages.length,
      recipient: recipientUser,
      conversationId,
      canMessage,
      privacyReason,
      messages
    });
  } catch (error) {
    console.error('Error fetching direct messages:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Send a 1-on-1 direct message (With Message Request guard & cross-conversation reply check)
// @route   POST /api/messages/direct/:recipientId
const sendDirectMessage = async (req, res) => {
  try {
    const userId = req.user._id;
    const { recipientId } = req.params;
    const { text, mediaUrl, attachments, replyTo } = req.body;

    if ((!text || !text.trim()) && !mediaUrl && (!attachments || attachments.length === 0)) {
      return res.status(400).json({ success: false, message: 'Message text or attachment is required' });
    }

    const recipientUser = await User.findById(recipientId);
    if (!recipientUser) {
      return res.status(404).json({ success: false, message: 'Recipient not found' });
    }

    const user = req.user;
    const isSenderBlocking = user && user.blockedUsers && user.blockedUsers.some(bId => bId.toString() === recipientId.toString());
    const isRecipientBlocking = recipientUser.blockedUsers && recipientUser.blockedUsers.some(bId => bId.toString() === userId.toString());

    if (isSenderBlocking || isRecipientBlocking) {
      return res.status(403).json({ success: false, message: 'Messaging unavailable due to block preferences.' });
    }

    // Backend Privacy Rule: Message Permissions Guard
    const msgPerm = recipientUser.privacySettings?.messagePermissions || recipientUser.privacySettings?.whoCanMessage || 'everyone';
    if (msgPerm === 'none') {
      return res.status(403).json({ success: false, message: 'This user has disabled direct messaging.' });
    }

    const conversationId = getConversationId(userId, recipientId);

    if (msgPerm === 'connections_only' || msgPerm === 'only_connected') {
      const relKey = [userId.toString(), recipientId.toString()].sort().join('_');
      const Connection = require('../models/Connection');
      const conn = await Connection.findOne({ relationshipKey: relKey, status: 'accepted' });
      const existingMessage = await Message.findOne({
        conversationId,
        isDeleted: { $ne: true }
      });
      if (!conn && !existingMessage) {
        return res.status(403).json({ success: false, message: 'This user accepts direct messages from connections only.' });
      }
    }

    if (msgPerm === 'department_only') {
      const sameDept = user.department && recipientUser.department &&
        user.department.toLowerCase().trim() === recipientUser.department.toLowerCase().trim();
      if (!sameDept) {
        return res.status(403).json({ success: false, message: `This user accepts direct messages from the ${recipientUser.department} department only.` });
      }
    }

    // Check Message Requests status for non-connections
    const existingReq = await MessageRequest.findOne({
      $or: [
        { sender: userId, recipient: recipientId },
        { sender: recipientId, recipient: userId }
      ]
    });

    if (existingReq && existingReq.status === 'rejected') {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Message request was declined by the recipient.'
      });
    }

    // Validate Parent Reply (Rejects cross-conversation reply attempts)
    const validatedReply = await validateReplyParent(replyTo, conversationId, null);

    const formattedAttachments = Array.isArray(attachments) ? attachments.map(a => ({
      url: a.url || a.link || '',
      filename: a.filename || a.name || 'Attachment',
      mimeType: a.mimeType || a.type || 'application/octet-stream',
      size: a.size || 0
    })) : [];

    const message = await Message.create({
      type: 'direct',
      conversationId,
      server: 'direct',
      channel: 'direct',
      sender: userId,
      recipient: recipientId,
      authorName: user.fullName || 'Campus Member',
      authorRole: user.role || 'student',
      badge: user.role === 'faculty' ? 'FACULTY' : user.role === 'alumni' ? 'ALUMNI' : 'STUDENT',
      authorAvatar: user.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${user.email}`,
      text: (text || '').trim(),
      mediaUrl: mediaUrl || '',
      mediaType: mediaUrl ? 'image' : (formattedAttachments.length > 0 ? 'file' : 'none'),
      attachments: formattedAttachments,
      replyTo: validatedReply || undefined,
      status: 'delivered'
    });

    // Create MessageRequest if not present
    let createdMsgReq = null;
    if (!existingReq) {
      createdMsgReq = await MessageRequest.create({
        sender: userId,
        recipient: recipientId,
        initialMessage: (text || 'Sent an attachment').substring(0, 100),
        status: 'pending'
      }).catch(() => null);
    }

    emitToUser(recipientId, 'message:new', message);
    emitToUser(recipientId, 'chat:new-message', message);
    sendMentionNotificationsForMessage((text || ''), user, message);

    try {
      const { createAppNotification } = require('../services/notificationService');
      const msgType = !existingReq ? 'MESSAGE_REQUEST' : 'NEW_MESSAGE';
      await createAppNotification({
        recipient: recipientId,
        sender: userId,
        type: msgType,
        priority: 'high',
        title: !existingReq ? 'New Message Request' : 'New Message',
        content: `New message from ${user.fullName || 'Campus Member'}: "${((text || 'Attachment')).substring(0, 35)}"`,
        link: `/messages?dm=${userId}`
      });
    } catch (notifErr) {}

    return res.status(201).json({
      success: true,
      message,
      messageRequest: createdMsgReq
    });
  } catch (error) {
    console.error('Error sending direct message:', error.message);
    return res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Get group chat messages (Protected by requireGroupMembership)
// @route   GET /api/messages/group/:groupId
const getGroupMessages = async (req, res) => {
  try {
    const { groupId } = req.params;

    let messages = await Message.find({
      groupId,
      isDeleted: { $ne: true }
    })
      .sort({ createdAt: 1 })
      .limit(100);

    return res.status(200).json({
      success: true,
      count: messages.length,
      messages
    });
  } catch (error) {
    console.error('Error fetching group messages:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Send a group chat message (Protected by requireGroupMembership)
// @route   POST /api/messages/group/:groupId
const sendGroupMessage = async (req, res) => {
  try {
    const { groupId } = req.params;
    const { text, mediaUrl, attachments, replyTo } = req.body;
    const user = req.user;

    if ((!text || !text.trim()) && !mediaUrl && (!attachments || attachments.length === 0)) {
      return res.status(400).json({ success: false, message: 'Message text or attachment is required' });
    }

    // Validate Parent Reply (Rejects cross-conversation reply attempts)
    const validatedReply = await validateReplyParent(replyTo, null, groupId);

    const formattedAttachments = Array.isArray(attachments) ? attachments.map(a => ({
      url: a.url || a.link || '',
      filename: a.filename || a.name || 'Attachment',
      mimeType: a.mimeType || a.type || 'application/octet-stream',
      size: a.size || 0
    })) : [];

    const message = await Message.create({
      type: 'group',
      groupId,
      conversationId: `group_${groupId}`,
      server: 'group',
      channel: 'group',
      sender: user._id,
      authorName: user.fullName || 'Campus Member',
      authorRole: user.role || 'student',
      badge: user.departmentCode || (user.role === 'faculty' ? 'FACULTY' : user.role === 'alumni' ? 'ALUMNI' : 'STUDENT'),
      authorAvatar: user.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${user.email}`,
      text: (text || '').trim(),
      mediaUrl: mediaUrl || '',
      mediaType: mediaUrl ? 'image' : (formattedAttachments.length > 0 ? 'file' : 'none'),
      attachments: formattedAttachments,
      replyTo: validatedReply || undefined,
      status: 'delivered'
    });

    const io = getIO();
    if (io) {
      io.to(`group:${groupId}`).emit('chat:new-message', message);
      io.to(`group:${groupId}`).emit('message:new', message);
    }

    sendMentionNotificationsForMessage((text || ''), user, message);

    try {
      const { createAppNotification } = require('../services/notificationService');
      const group = await ChatGroup.findById(groupId);
      if (group && group.members) {
        for (const memberId of group.members) {
          if (memberId.toString() !== user._id.toString()) {
            await createAppNotification({
              recipient: memberId,
              sender: user._id,
              type: 'GROUP_POST',
              title: `New in ${group.name}`,
              content: `${user.fullName || 'Member'}: "${((text || 'Attachment')).substring(0, 35)}"`,
              link: `/messages?group=${groupId}`
            });
          }
        }
      }
    } catch (gNotifErr) {}

    return res.status(201).json({
      success: true,
      message
    });
  } catch (error) {
    console.error('Error sending group message:', error.message);
    return res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Database-Backed Thread Reply
// @route   POST /api/messages/:id/thread
const createThreadReply = async (req, res) => {
  try {
    const parentMsg = await Message.findById(req.params.id);
    if (!parentMsg || parentMsg.isDeleted) {
      return res.status(404).json({ success: false, message: 'Parent thread message not found.' });
    }

    const { text, mediaUrl, attachments } = req.body;
    if ((!text || !text.trim()) && !mediaUrl && (!attachments || attachments.length === 0)) {
      return res.status(400).json({ success: false, message: 'Thread reply content is required' });
    }

    const user = req.user;
    const formattedAttachments = Array.isArray(attachments) ? attachments.map(a => ({
      url: a.url || a.link || '',
      filename: a.filename || a.name || 'Attachment',
      mimeType: a.mimeType || a.type || 'application/octet-stream',
      size: a.size || 0
    })) : [];

    const replyMsg = await Message.create({
      type: parentMsg.type,
      groupId: parentMsg.groupId || null,
      conversationId: parentMsg.conversationId,
      server: parentMsg.server,
      channel: parentMsg.channel,
      sender: user._id,
      recipient: parentMsg.recipient,
      authorName: user.fullName || 'Campus Member',
      authorRole: user.role || 'student',
      badge: user.departmentCode || 'MEMBER',
      authorAvatar: user.avatarUrl,
      text: (text || '').trim(),
      mediaUrl: mediaUrl || '',
      mediaType: mediaUrl ? 'image' : (formattedAttachments.length > 0 ? 'file' : 'none'),
      attachments: formattedAttachments,
      parentThreadId: parentMsg._id,
      status: 'delivered'
    });

    // Update parent message thread stats
    parentMsg.threadCount = (parentMsg.threadCount || 0) + 1;
    parentMsg.lastThreadReplyAt = new Date();
    await parentMsg.save();

    const targetRoom = parentMsg.groupId ? parentMsg.groupId : parentMsg.conversationId;
    broadcastMessageEvent('thread:new-reply', { parentId: parentMsg._id, reply: replyMsg }, targetRoom);

    return res.status(201).json({
      success: true,
      message: replyMsg,
      parentMessage: parentMsg
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Database-Backed Thread Replies
// @route   GET /api/messages/:id/thread
const getThreadReplies = async (req, res) => {
  try {
    const parentMsg = await Message.findById(req.params.id);
    if (!parentMsg || parentMsg.isDeleted) {
      return res.status(404).json({ success: false, message: 'Parent thread message not found.' });
    }

    const replies = await Message.find({ parentThreadId: parentMsg._id, isDeleted: { $ne: true } }).sort({ createdAt: 1 });

    return res.status(200).json({
      success: true,
      parentMessage: parentMsg,
      count: replies.length,
      replies
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Edit a message (Author only)
// @route   PUT /api/messages/:id
const editMessage = async (req, res) => {
  try {
    const { text } = req.body;
    if (!text || !text.trim()) {
      return res.status(400).json({ success: false, message: 'Updated text content is required' });
    }

    const message = await Message.findById(req.params.id);
    if (!message) {
      return res.status(404).json({ success: false, message: 'Message not found' });
    }

    if (message.sender.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Forbidden: You can only edit your own messages.' });
    }

    message.text = text.trim();
    message.isEdited = true;
    message.editedAt = new Date();

    await message.save();

    const targetRoom = message.groupId ? message.groupId : message.conversationId;
    broadcastMessageEvent('message:updated', message, targetRoom);

    return res.status(200).json({
      success: true,
      message: 'Message updated successfully',
      updatedMessage: message
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Delete message (Author or Group Admin)
// @route   DELETE /api/messages/:id
const deleteMessage = async (req, res) => {
  try {
    const message = await Message.findById(req.params.id);
    if (!message) {
      return res.status(404).json({ success: false, message: 'Message not found' });
    }

    const user = req.user;
    const isAuthor = message.sender.toString() === user._id.toString();
    let isGroupAdmin = false;

    if (message.groupId) {
      const group = await ChatGroup.findById(message.groupId);
      if (group) {
        isGroupAdmin = (group.admins || []).some(a => a.toString() === user._id.toString());
      }
    }

    if (!isAuthor && !isGroupAdmin && user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Forbidden: You do not have permission to delete this message.' });
    }

    message.isDeleted = true;
    message.text = 'This message was deleted.';
    message.mediaUrl = '';
    message.attachments = [];

    await message.save();

    const targetRoom = message.groupId ? message.groupId : message.conversationId;
    broadcastMessageEvent('message:deleted', { messageId: message._id }, targetRoom);

    return res.status(200).json({
      success: true,
      message: 'Message deleted successfully',
      deletedId: message._id
    });
  } catch (error) {
    console.error('Error deleting message:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Toggle Emoji Reaction on Message
// @route   POST /api/messages/:id/reaction
const toggleReaction = async (req, res) => {
  try {
    const { emoji } = req.body;
    if (!emoji || !emoji.trim()) {
      return res.status(400).json({ success: false, message: 'Emoji character is required' });
    }

    const message = await Message.findById(req.params.id);
    if (!message) {
      return res.status(404).json({ success: false, message: 'Message not found' });
    }

    const userId = req.user._id;

    // Check authorization to access message
    if (message.groupId) {
      const group = await ChatGroup.findById(message.groupId);
      if (group) {
        const isMember = (group.members || []).some(m => m.toString() === userId.toString());
        if (!isMember && req.user.role !== 'admin') {
          return res.status(403).json({ success: false, message: 'Forbidden: Member access required to react to message.' });
        }
      }
    } else if (message.type === 'direct') {
      const isPart = message.sender.toString() === userId.toString() || (message.recipient && message.recipient.toString() === userId.toString());
      if (!isPart && req.user.role !== 'admin') {
        return res.status(403).json({ success: false, message: 'Forbidden: Participant access required to react to direct message.' });
      }
    }

    if (!message.reactions) message.reactions = [];

    const existingIdx = message.reactions.findIndex(
      r => r.user.toString() === userId.toString() && r.emoji === emoji.trim()
    );

    if (existingIdx > -1) {
      message.reactions.splice(existingIdx, 1);
    } else {
      message.reactions.push({ user: userId, emoji: emoji.trim() });
    }

    await message.save();

    const targetRoom = message.groupId ? message.groupId : message.conversationId;
    broadcastMessageEvent('message:reaction-updated', { messageId: message._id, reactions: message.reactions }, targetRoom);

    return res.status(200).json({
      success: true,
      reactions: message.reactions
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Toggle Pin Message (With Authorization Guard)
// @route   POST /api/messages/:id/pin
const togglePinMessage = async (req, res) => {
  try {
    const message = await Message.findById(req.params.id);
    if (!message) {
      return res.status(404).json({ success: false, message: 'Message not found' });
    }

    const user = req.user;
    const userIdStr = user._id.toString();

    if (message.groupId) {
      const group = await ChatGroup.findById(message.groupId);
      if (group) {
        const isMember = (group.members || []).some(m => m.toString() === userIdStr);
        const isGroupAdmin = (group.admins || []).some(a => a.toString() === userIdStr);
        if (!isMember && !isGroupAdmin && user.role !== 'admin') {
          return res.status(403).json({ success: false, message: 'Forbidden: Member or Admin access required to pin message' });
        }
      }
    } else if (message.type === 'direct') {
      const isPart = message.sender.toString() === userIdStr || (message.recipient && message.recipient.toString() === userIdStr);
      if (!isPart && user.role !== 'admin') {
        return res.status(403).json({ success: false, message: 'Forbidden: Direct message participants only.' });
      }
    }

    message.pinned = !message.pinned;
    if (message.pinned) {
      message.pinnedBy = user._id;
      message.pinnedAt = new Date();
    } else {
      message.pinnedBy = null;
      message.pinnedAt = null;
    }

    await message.save();

    const targetRoom = message.groupId ? message.groupId : message.conversationId;
    broadcastMessageEvent('message:pinned', { messageId: message._id, pinned: message.pinned }, targetRoom);

    return res.status(200).json({
      success: true,
      isPinned: message.pinned,
      pinned: message.pinned,
      message
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Pinned Messages for Group or Conversation
// @route   GET /api/messages/pinned/:targetId
const getPinnedMessages = async (req, res) => {
  try {
    const { targetId } = req.params;
    const userId = req.user._id;

    let query = { pinned: true, isDeleted: { $ne: true } };

    if (mongoose.Types.ObjectId.isValid(targetId)) {
      const group = await ChatGroup.findById(targetId);
      if (group) {
        const isMember = (group.members || []).some(m => m.toString() === userId.toString());
        if (!isMember && req.user.role !== 'admin') {
          return res.status(403).json({ success: false, message: 'Forbidden: Member access required.' });
        }
      }
      query.groupId = targetId;
    } else {
      const parts = targetId.split('_');
      if (parts.length === 2 && !parts.includes(userId.toString()) && req.user.role !== 'admin') {
        return res.status(403).json({ success: false, message: 'Forbidden: Conversation participant access required.' });
      }
      query.conversationId = targetId;
    }

    const pinnedMsgs = await Message.find(query).sort({ pinnedAt: -1 }).limit(20);

    return res.status(200).json({
      success: true,
      count: pinnedMsgs.length,
      messages: pinnedMsgs
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

const searchMessages = async (req, res) => {
  try {
    const rawQuery = req.query.q || req.query.query;
    if (!rawQuery || !rawQuery.trim()) {
      return res.status(400).json({ success: false, message: 'Search query is required' });
    }

    const userId = req.user._id;
    const queryTerm = rawQuery.trim();

    // Fetch user's authorized groups
    const userGroups = await ChatGroup.find({
      $or: [{ members: userId }, { createdBy: userId }]
    }).select('_id');

    const authorizedGroupIds = userGroups.map(g => g._id);

    // Search messages strictly in DMs (where user is sender/recipient) OR authorized groups
    const messages = await Message.find({
      $or: [
        { type: 'direct', $or: [{ sender: userId }, { recipient: userId }] },
        { type: 'group', groupId: { $in: authorizedGroupIds } }
      ],
      text: { $regex: queryTerm, $options: 'i' },
      isDeleted: { $ne: true }
    })
      .sort({ createdAt: -1 })
      .limit(30);

    return res.status(200).json({
      success: true,
      count: messages.length,
      messages
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Message Requests
// @route   GET /api/messages/requests
const getMessageRequests = async (req, res) => {
  try {
    const userId = req.user._id;
    const requests = await MessageRequest.find({ recipient: userId, status: 'pending' })
      .populate('sender', 'fullName role avatarUrl department email')
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: requests.length,
      requests
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Accept Message Request
// @route   POST /api/messages/requests/:id/accept
const acceptMessageRequest = async (req, res) => {
  try {
    const request = await MessageRequest.findOne({ _id: req.params.id, recipient: req.user._id });
    if (!request) {
      return res.status(404).json({ success: false, message: 'Message request not found.' });
    }

    request.status = 'accepted';
    request.acceptedAt = new Date();
    await request.save();

    return res.status(200).json({
      success: true,
      message: 'Message request accepted.',
      request
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Reject Message Request
// @route   POST /api/messages/requests/:id/reject
const rejectMessageRequest = async (req, res) => {
  try {
    const request = await MessageRequest.findOne({ _id: req.params.id, recipient: req.user._id });
    if (!request) {
      return res.status(404).json({ success: false, message: 'Message request not found.' });
    }

    request.status = 'rejected';
    request.rejectedAt = new Date();
    await request.save();

    return res.status(200).json({
      success: true,
      message: 'Message request rejected.',
      request
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Toggle block user
// @route   POST /api/messages/block/:userId
const toggleBlockUser = async (req, res) => {
  try {
    const { userId } = req.params;
    const currentUser = await User.findById(req.user._id);

    const isBlocked = currentUser.blockedUsers && currentUser.blockedUsers.some(id => id.toString() === userId.toString());

    if (isBlocked) {
      currentUser.blockedUsers = currentUser.blockedUsers.filter(id => id.toString() !== userId.toString());
      await currentUser.save();
      return res.status(200).json({ success: true, isBlocked: false, message: 'User unblocked.' });
    } else {
      currentUser.blockedUsers.push(userId);
      await currentUser.save();
      return res.status(200).json({ success: true, isBlocked: true, message: 'User blocked from messaging.' });
    }
  } catch (error) {
    console.error('Error toggling block user:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Online Members
// @route   GET /api/messages/online-members
const getOnlineMembers = async (req, res) => {
  try {
    const members = await User.find({ isActive: true })
      .limit(8)
      .select('fullName role avatarUrl department email');

    const formatted = members.map(m => ({
      _id: m._id,
      name: m.fullName || 'Campus Member',
      role: m.role ? (m.role.toUpperCase() + (m.department ? ` (${m.department})` : '')) : 'STUDENT',
      avatarUrl: m.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${m.email}`,
      status: 'online'
    }));

    return res.status(200).json({
      success: true,
      members: formatted
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  getChannelMessages,
  sendChannelMessage,
  getDirectConversations,
  getDirectMessages,
  sendDirectMessage,
  getGroupMessages,
  sendGroupMessage,
  createThreadReply,
  getThreadReplies,
  editMessage,
  deleteMessage,
  toggleReaction,
  togglePinMessage,
  getPinnedMessages,
  searchMessages,
  getMessageRequests,
  acceptMessageRequest,
  rejectMessageRequest,
  toggleBlockUser,
  getOnlineMembers,
  openDirectConversation
};
