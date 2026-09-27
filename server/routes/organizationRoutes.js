const express = require('express');
const router = express.Router();
const {
  getUserOrganizations,
  getAdminOrganizations,
  getOrganizations,
  getOrganizationById,
  createOrganization,
  updateOrganization,
  assignStaffOrgAdmin,
  addOrganizationMember,
  approveMembershipRequest,
  rejectMembershipRequest,
  removeOrganizationMember,
  getOrganizationAuditLogs,
  archiveOrganization
} = require('../controllers/organizationController');
const { protect } = require('../middleware/authMiddleware');

router.use(protect);

router.get('/my', getUserOrganizations);
router.get('/my-admin-orgs', getAdminOrganizations);
router.get('/', getOrganizations);
router.get('/:id', getOrganizationById);
router.post('/', createOrganization);
router.put('/:id', updateOrganization);
router.post('/:id/admins', assignStaffOrgAdmin);
router.post('/:id/members', addOrganizationMember);
router.put('/:id/members/:userId/approve', approveMembershipRequest);
router.put('/:id/members/:userId/reject', rejectMembershipRequest);
router.delete('/:id/members/:userId', removeOrganizationMember);
router.get('/:id/audit-logs', getOrganizationAuditLogs);
router.put('/:id/status', archiveOrganization);

module.exports = router;


