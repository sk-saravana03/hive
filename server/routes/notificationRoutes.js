const express = require('express');
const router = express.Router();
const {
  getNotifications,
  getUnreadCount,
  markAllAsRead,
  markSingleRead,
  deleteNotification,
  getVapidKey,
  subscribeWebPush,
  unsubscribeWebPush,
  getNotificationPreferences,
  updateNotificationPreferences
} = require('../controllers/notificationController');
const { protect } = require('../middleware/authMiddleware');

router.get('/vapid-key', protect, getVapidKey);
router.post('/subscribe', protect, subscribeWebPush);
router.post('/unsubscribe', protect, unsubscribeWebPush);
router.get('/preferences', protect, getNotificationPreferences);
router.put('/preferences', protect, updateNotificationPreferences);

router.get('/', protect, getNotifications);
router.get('/unread-count', protect, getUnreadCount);
router.put('/mark-read', protect, markAllAsRead);
router.put('/:id/read', protect, markSingleRead);
router.delete('/:id', protect, deleteNotification);

module.exports = router;
