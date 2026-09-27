const mongoose = require('mongoose');
const recommendationService = require('../services/recommendationService');
const insightService = require('../services/insightService');
const { isManagementUser, isOrgAdmin } = require('../middleware/roleMiddleware');

// @desc    Get Personal Data Intelligence & Trends
// @route   GET /api/intelligence/me
// @access  Private
const getPersonalIntelligence = async (req, res) => {
  try {
    const period = req.query.period || '30d';
    const result = await insightService.getPersonalIntelligence(req.user._id, period);
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    console.error('Error fetching personal intelligence:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Personalized People Recommendations
// @route   GET /api/intelligence/people-recommendations
// @access  Private
const getPeopleRecommendations = async (req, res) => {
  try {
    const result = await recommendationService.getPeopleRecommendations(req.user._id, req.query);
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    console.error('Error fetching people recommendations:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Personalized Community Recommendations
// @route   GET /api/intelligence/community-recommendations
// @access  Private
const getCommunityRecommendations = async (req, res) => {
  try {
    const result = await recommendationService.getCommunityRecommendations(req.user._id, req.query);
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    console.error('Error fetching community recommendations:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Personalized Campus Event Recommendations
// @route   GET /api/intelligence/event-recommendations
// @access  Private
const getEventRecommendations = async (req, res) => {
  try {
    const result = await recommendationService.getEventRecommendations(req.user._id, req.query);
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    console.error('Error fetching event recommendations:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Personalized Career & Internship Opportunity Recommendations
// @route   GET /api/intelligence/opportunity-recommendations
// @access  Private
const getOpportunityRecommendations = async (req, res) => {
  try {
    const result = await recommendationService.getOpportunityRecommendations(req.user._id, req.query);
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    console.error('Error fetching opportunity recommendations:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Personalized Alumni Mentor Recommendations
// @route   GET /api/intelligence/mentor-recommendations
// @access  Private
const getMentorRecommendations = async (req, res) => {
  try {
    const result = await recommendationService.getMentorRecommendations(req.user._id, req.query);
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    console.error('Error fetching mentor recommendations:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Scoped Organization Intelligence (Org Admin or Management Admin only)
// @route   GET /api/intelligence/organization/:id
// @access  Private (Org Admin / Management / System Admin)
const getOrganizationIntelligence = async (req, res) => {
  try {
    const { id } = req.params;
    const period = req.query.period || '30d';

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid organization ID format.' });
    }

    const isSystemAdmin = req.user.role === 'admin';
    const isMgmt = await isManagementUser(req.user._id);
    const hasOrgAdminAccess = await isOrgAdmin(req.user._id, id);

    // Strict Cross-Organization IDOR Prevention
    if (!isSystemAdmin && !isMgmt && !hasOrgAdminAccess) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You do not have permission to view intelligence for this organization.'
      });
    }

    const result = await insightService.getOrganizationIntelligence(id, period);
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    console.error('Error fetching organization intelligence:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Institutional Management Intelligence
// @route   GET /api/intelligence/management
// @access  Private (Management Admin / System Admin)
const getManagementIntelligence = async (req, res) => {
  try {
    const isSystemAdmin = req.user.role === 'admin';
    const isMgmt = await isManagementUser(req.user._id);

    if (!isSystemAdmin && !isMgmt) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Only College Management or System Administrators can view institutional intelligence.'
      });
    }

    const period = req.query.period || '30d';
    const result = await insightService.getManagementIntelligence(period);
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    console.error('Error fetching management intelligence:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get System Administrator Platform-Wide Intelligence & Telemetry
// @route   GET /api/intelligence/admin
// @access  Private (System Admin only)
const getAdminIntelligence = async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Platform-level intelligence is restricted to System Administrators.'
      });
    }

    const period = req.query.period || '30d';
    const result = await insightService.getAdminIntelligence(period);
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    console.error('Error fetching admin intelligence:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  getPersonalIntelligence,
  getPeopleRecommendations,
  getCommunityRecommendations,
  getEventRecommendations,
  getOpportunityRecommendations,
  getMentorRecommendations,
  getOrganizationIntelligence,
  getManagementIntelligence,
  getAdminIntelligence
};

