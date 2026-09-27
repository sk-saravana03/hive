const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const { requireAdmin } = require('../middleware/permissionMiddleware');
const {
  getDashboardStats,
  getUsers,
  getUserById,
  updateUserRole,
  toggleUserStatus,
  getOrganizations,
  createOrganization,
  getReports,
  updateReportStatus,
  deleteReportedContent,
  getAdminAuditLogs
} = require('../controllers/adminController');

// All admin routes require JWT authentication AND Admin role authorization
router.use(protect);
router.use(requireAdmin);

router.get('/dashboard', getDashboardStats);
router.get('/users', getUsers);
router.get('/users/:id', getUserById);
router.put('/users/:id/role', updateUserRole);
router.put('/users/:id/status', toggleUserStatus);
router.get('/organizations', getOrganizations);
router.post('/organizations', createOrganization);
router.get('/reports', getReports);
router.put('/reports/:id', updateReportStatus);
router.delete('/reports/:id/content', deleteReportedContent);
router.get('/audit-logs', getAdminAuditLogs);

module.exports = router;

