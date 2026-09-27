const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const {
  getUserAnalytics,
  getOrganizationAnalytics,
  getSystemAdminAnalytics
} = require('../controllers/analyticsController');

// All analytics endpoints require authenticated user JWT
router.use(protect);

// Personal User Analytics & Dashboard Metrics
router.get('/me', getUserAnalytics);

// Organization-Scoped Analytics & Performance Metrics
router.get('/organizations/:organizationId', getOrganizationAnalytics);

// Platform System-wide Administrator Analytics
router.get('/admin/overview', getSystemAdminAnalytics);

module.exports = router;

