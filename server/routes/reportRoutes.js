const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const {
  getUserReport,
  getOrganizationReport,
  getEventReport,
  getOpportunityReport,
  getMentorshipReport,
  getSystemAdminReport,
  exportReportCSV
} = require('../controllers/reportController');

// All report endpoints require JWT authentication
router.use(protect);

// 1. Personal Activity Report
router.get('/me', getUserReport);

// 2. Organization Performance Report
router.get('/organizations/:organizationId', getOrganizationReport);

// 3. Event Analytics & Registration Report
router.get('/events/:eventId', getEventReport);

// 4. Career Opportunities Report
router.get('/opportunities', getOpportunityReport);

// 5. Mentorship Ecosystem Report
router.get('/mentorship', getMentorshipReport);

// 6. System Admin Institutional Overview Report
router.get('/admin/overview', getSystemAdminReport);

// 7. Downloadable CSV Export Stream
router.get('/export/csv', exportReportCSV);

module.exports = router;

