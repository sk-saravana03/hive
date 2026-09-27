const express = require('express');
const router = express.Router();
const {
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
} = require('../controllers/userController');
const { protect } = require('../middleware/authMiddleware');

router.get('/profile/:idOrEmail', protect, getUserProfile);
router.get('/profile/:idOrEmail/posts', protect, getUserPosts);
router.put('/profile', protect, updateProfile);
router.post('/:id/follow', protect, toggleFollowUser);
router.post('/:id/connect', protect, toggleFollowUser);
router.post('/:id/block', protect, blockUser);
router.post('/:id/unblock', protect, unblockUser);

// Settings & Security Routes
router.get('/settings/account', protect, getAccountDetails);
router.put('/settings/privacy', protect, updatePrivacySettings);
router.put('/settings/notifications', protect, updateNotificationSettings);
router.get('/settings/sessions', protect, getActiveSessions);
router.delete('/settings/sessions/:sessionId', protect, logoutSession);
router.post('/settings/sessions/logout-other', protect, logoutOtherSessions);
router.post('/settings/sessions/logout-all', protect, logoutAllDevices);
router.put('/settings/password', protect, updatePassword);
router.post('/settings/deactivate', protect, deactivateAccount);
router.post('/settings/reactivate', reactivateAccount);
router.put('/settings/status', protect, toggleAccountStatus);
router.get('/settings/blocked', protect, getBlockedUsers);
router.get('/:idOrEmail', protect, getUserProfile);

module.exports = router;
