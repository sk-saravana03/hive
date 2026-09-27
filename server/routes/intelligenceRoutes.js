const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const {
  getPersonalIntelligence,
  getPeopleRecommendations,
  getCommunityRecommendations,
  getEventRecommendations,
  getOpportunityRecommendations,
  getMentorRecommendations,
  getOrganizationIntelligence,
  getManagementIntelligence,
  getAdminIntelligence
} = require('../controllers/intelligenceController');

// All intelligence endpoints require JWT authentication
router.use(protect);

// 1. Personal & Recommendation Endpoints
router.get('/me', getPersonalIntelligence);
router.get('/personal', getPersonalIntelligence);
router.get('/people-recommendations', getPeopleRecommendations);
router.get('/people', getPeopleRecommendations);
router.get('/community-recommendations', getCommunityRecommendations);
router.get('/communities', getCommunityRecommendations);
router.get('/event-recommendations', getEventRecommendations);
router.get('/events', getEventRecommendations);
router.get('/opportunity-recommendations', getOpportunityRecommendations);
router.get('/opportunities', getOpportunityRecommendations);
router.get('/mentor-recommendations', getMentorRecommendations);
router.get('/mentors', getMentorRecommendations);

// 2. Scoped Institutional Intelligence
router.get('/organization/:id', getOrganizationIntelligence);
router.get('/organizations/:id', getOrganizationIntelligence);
router.get('/management', getManagementIntelligence);
router.get('/admin', getAdminIntelligence);

module.exports = router;
