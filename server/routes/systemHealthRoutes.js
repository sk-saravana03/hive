const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const { requireAdmin } = require('../middleware/permissionMiddleware');
const {
  getSystemHealthSummary,
  getApiMetrics,
  getRecentErrors,
  getDatabaseHealthDetails,
  getRealtimeHealthDetails,
  getBackgroundJobs,
  getIncidents,
  createIncident,
  updateIncident,
  getDisasterRecoveryStatus,
  recordBackupVerification
} = require('../controllers/systemHealthController');

// All System Health endpoints strictly require Authentication & System Admin authorization
router.use(protect);
router.use(requireAdmin);

router.get('/', getSystemHealthSummary);
router.get('/metrics', getApiMetrics);
router.get('/errors', getRecentErrors);
router.get('/database', getDatabaseHealthDetails);
router.get('/realtime', getRealtimeHealthDetails);
router.get('/background', getBackgroundJobs);
router.get('/incidents', getIncidents);
router.post('/incidents', createIncident);
router.patch('/incidents/:id', updateIncident);
router.get('/recovery', getDisasterRecoveryStatus);
router.post('/recovery/verify', recordBackupVerification);

module.exports = router;

