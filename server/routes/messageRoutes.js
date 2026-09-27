const express = require('express');
const router = express.Router();
const {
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
} = require('../controllers/messageController');
const { protect } = require('../middleware/authMiddleware');
const { requireGroupMembership } = require('../middleware/roleMiddleware');
const { messagingLimiter } = require('../middleware/rateLimiter');
const { assertCanMessage } = require('../middleware/safetyMiddleware');

router.use(protect);

router.get('/search', searchMessages);
router.get('/online-members', getOnlineMembers);

router.get('/requests', getMessageRequests);
router.post('/requests/:id/accept', acceptMessageRequest);
router.post('/requests/:id/reject', rejectMessageRequest);

router.get('/channels/:serverId/:channelId', getChannelMessages);
router.post('/channels/:serverId/:channelId', messagingLimiter, assertCanMessage, sendChannelMessage);

router.get('/conversations', getDirectConversations);
router.post('/conversations/open/:recipientId', openDirectConversation);
router.post('/conversations/open', openDirectConversation);
router.post('/conversations', openDirectConversation);
router.get('/direct/:recipientId', getDirectMessages);
router.post('/direct/:recipientId', messagingLimiter, assertCanMessage, sendDirectMessage);

// Protected Group Messages Routes (Checks exact group membership)
router.get('/group/:groupId', requireGroupMembership(), getGroupMessages);
router.post('/group/:groupId', messagingLimiter, requireGroupMembership(), assertCanMessage, sendGroupMessage);

router.post('/:id/thread', assertCanMessage, createThreadReply);
router.get('/:id/thread', getThreadReplies);

router.put('/:id', editMessage);
router.delete('/:id', deleteMessage);
router.post('/:id/reaction', toggleReaction);
router.post('/:id/pin', togglePinMessage);
router.get('/pinned/:targetId', getPinnedMessages);

router.post('/block/:userId', toggleBlockUser);

module.exports = router;

