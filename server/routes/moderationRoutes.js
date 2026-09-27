const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');

const {
  submitReport,
  getReports,
  getReportById,
  reviewReport,
  getModerationQueue,
  getSignals,
  executeModerationAction,
  warnUser,
  restrictUser,
  suspendUser,
  unsuspendUser,
  getMySafetyStatus,
  getModerationAnalytics,
  getOrganizationModeration,
  getManagementModeration,
  getAdminModeration
} = require('../controllers/moderationController');

// All moderation routes require authenticated session
router.use(protect);

// 1. User Self-Safety Status Check
router.get('/my-status', getMySafetyStatus);
router.get('/me/safety', getMySafetyStatus);

// 2. Moderation Queue & Live Signals
router.get('/queue', getModerationQueue);
router.get('/signals/:targetType/:targetId', getSignals);

// 3. Reports Submission & Review
router.post('/reports', submitReport);
router.get('/reports', getReports);
router.get('/reports/:id', getReportById);
router.post('/reports/:id/review', reviewReport);

// 4. Moderation Enforcement Actions
router.post('/actions', executeModerationAction);
router.post('/users/:id/warn', warnUser);
router.post('/users/:id/restrict', restrictUser);
router.post('/users/:id/suspend', suspendUser);
router.post('/users/:id/unsuspend', unsuspendUser);

// 5. Moderation Analytics & Scoped Oversight
router.get('/analytics', getModerationAnalytics);
router.get('/organization/:id', getOrganizationModeration);
router.get('/management', getManagementModeration);
router.get('/admin', getAdminModeration);

module.exports = router;

