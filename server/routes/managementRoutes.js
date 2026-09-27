const express = require('express');
const router = express.Router();
const {
  getOverview,
  getManagementOrganizations,
  createDepartment,
  getDepartments,
  createClub,
  updateManagementOrganization,
  toggleOrganizationStatus,
  assignOrgAdmin,
  removeOrgAdmin,
  getEligibleStaff,
  getManagementAuditLogs
} = require('../controllers/managementController');
const { protect } = require('../middleware/authMiddleware');
const { requireManagementAccess } = require('../middleware/roleMiddleware');

// All management routes require JWT authentication AND Management/Admin authorization
router.use(protect);
router.use(requireManagementAccess);

// Overview & Analytics
router.get('/overview', getOverview);

// Organization Management
router.get('/organizations', getManagementOrganizations);
router.put('/organizations/:id', updateManagementOrganization);
router.put('/organizations/:id/status', toggleOrganizationStatus);
router.post('/organizations/:id/admins', assignOrgAdmin);
router.delete('/organizations/:id/admins/:userId', removeOrgAdmin);

// Departments & Clubs Creation
router.get('/departments', getDepartments);
router.post('/departments', createDepartment);
router.post('/clubs', createClub);

// Staff Administration & Audit Logs
router.get('/staff', getEligibleStaff);
router.get('/audit-logs', getManagementAuditLogs);

module.exports = router;
