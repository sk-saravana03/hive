const mongoose = require('mongoose');
const OrganizationMembership = require('../models/OrganizationMembership');
const Event = require('../models/Event');
const {
  formatCSV,
  generateUserReport,
  generateOrganizationReport,
  generateEventReport,
  generateOpportunityReport,
  generateMentorshipReport,
  generateSystemAdminReport
} = require('../services/reportService');

// Helper to verify Organization Admin permissions
const isAuthorizedOrgAdmin = async (userId, orgId) => {
  if (!orgId || !mongoose.Types.ObjectId.isValid(orgId)) return false;
  const membership = await OrganizationMembership.findOne({
    user: userId,
    organization: orgId,
    role: 'admin',
    status: 'active'
  });
  return !!membership;
};

// @desc    Get Personal User Activity Report
// @route   GET /api/reports/me
// @access  Private
const getUserReport = async (req, res) => {
  try {
    const userId = req.user._id;
    const { period = '7d', customStart, customEnd } = req.query;

    const report = await generateUserReport(userId, period, customStart, customEnd);
    return res.status(200).json({ success: true, report });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Organization Performance Report
// @route   GET /api/reports/organizations/:organizationId
// @access  Private (Org Admin)
const getOrganizationReport = async (req, res) => {
  try {
    const { organizationId } = req.params;
    const userId = req.user._id;
    const { period = '7d', customStart, customEnd } = req.query;

    if (!mongoose.Types.ObjectId.isValid(organizationId)) {
      return res.status(400).json({ success: false, message: 'Invalid organization ID.' });
    }

    // Security Guard: Verify Org Admin authorization
    const isOrgAdmin = await isAuthorizedOrgAdmin(userId, organizationId);
    if (!isOrgAdmin && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You are not authorized to view reports for this organization.'
      });
    }

    const report = await generateOrganizationReport(organizationId, period, customStart, customEnd);
    return res.status(200).json({ success: true, report });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Event Analytics & Registration Report
// @route   GET /api/reports/events/:eventId
// @access  Private (Event Organizer / Org Admin)
const getEventReport = async (req, res) => {
  try {
    const { eventId } = req.params;
    const userId = req.user._id;

    if (!mongoose.Types.ObjectId.isValid(eventId)) {
      return res.status(400).json({ success: false, message: 'Invalid event ID.' });
    }

    const event = await Event.findById(eventId);
    if (!event) {
      return res.status(404).json({ success: false, message: 'Event not found.' });
    }

    const isOrganizer = event.createdBy.toString() === userId.toString();
    const isOrgAdmin = event.organization ? await isAuthorizedOrgAdmin(userId, event.organization) : false;

    if (!isOrganizer && !isOrgAdmin && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You are not authorized to view the report for this event.'
      });
    }

    const report = await generateEventReport(eventId);
    return res.status(200).json({ success: true, report });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Career Opportunities Report
// @route   GET /api/reports/opportunities
// @access  Private
const getOpportunityReport = async (req, res) => {
  try {
    const userId = req.user._id;
    const { period = '7d', customStart, customEnd } = req.query;

    const report = await generateOpportunityReport(userId, period, customStart, customEnd);
    return res.status(200).json({ success: true, report });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Mentorship Ecosystem Report
// @route   GET /api/reports/mentorship
// @access  Private
const getMentorshipReport = async (req, res) => {
  try {
    const userId = req.user._id;
    const { period = '7d', customStart, customEnd } = req.query;

    const report = await generateMentorshipReport(userId, period, customStart, customEnd);
    return res.status(200).json({ success: true, report });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Platform System Admin Overview Report
// @route   GET /api/reports/admin/overview
// @access  Private (System Admin)
const getSystemAdminReport = async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: System administrator privileges required.'
      });
    }

    const { period = '7d', customStart, customEnd } = req.query;
    const report = await generateSystemAdminReport(period, customStart, customEnd);
    return res.status(200).json({ success: true, report });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Export Report Data as Downloadable CSV
// @route   GET /api/reports/export/csv
// @access  Private
const exportReportCSV = async (req, res) => {
  try {
    const { type = 'user', period = '7d', customStart, customEnd, organizationId, eventId } = req.query;
    const userId = req.user._id;

    let report;

    switch (type) {
      case 'user':
        report = await generateUserReport(userId, period, customStart, customEnd);
        break;

      case 'organization':
        if (!organizationId || !mongoose.Types.ObjectId.isValid(organizationId)) {
          return res.status(400).json({ success: false, message: 'Valid organizationId is required for organization report.' });
        }
        const isOrgAdmin = await isAuthorizedOrgAdmin(userId, organizationId);
        if (!isOrgAdmin && req.user.role !== 'admin') {
          return res.status(403).json({ success: false, message: 'Forbidden: Organization admin authorization required.' });
        }
        report = await generateOrganizationReport(organizationId, period, customStart, customEnd);
        break;

      case 'event':
        if (!eventId || !mongoose.Types.ObjectId.isValid(eventId)) {
          return res.status(400).json({ success: false, message: 'Valid eventId is required for event report.' });
        }
        const evt = await Event.findById(eventId);
        if (!evt) return res.status(404).json({ success: false, message: 'Event not found.' });

        const isOrganizer = evt.createdBy.toString() === userId.toString();
        const isOrgAdm = evt.organization ? await isAuthorizedOrgAdmin(userId, evt.organization) : false;
        if (!isOrganizer && !isOrgAdm && req.user.role !== 'admin') {
          return res.status(403).json({ success: false, message: 'Forbidden: Event organizer authorization required.' });
        }
        report = await generateEventReport(eventId);
        break;

      case 'opportunity':
        report = await generateOpportunityReport(userId, period, customStart, customEnd);
        break;

      case 'mentorship':
        report = await generateMentorshipReport(userId, period, customStart, customEnd);
        break;

      case 'admin':
        if (req.user.role !== 'admin') {
          return res.status(403).json({ success: false, message: 'Forbidden: System admin authorization required.' });
        }
        report = await generateSystemAdminReport(period, customStart, customEnd);
        break;

      default:
        return res.status(400).json({ success: false, message: 'Invalid report type specified.' });
    }

    if (!report || !report.tableRows) {
      return res.status(400).json({ success: false, message: 'No report data available to export.' });
    }

    const headers = report.tableRows.length > 0
      ? Object.keys(report.tableRows[0])
      : ['ReportType', 'Status', 'Message'];

    const csvContent = formatCSV(headers, report.tableRows.length > 0 ? report.tableRows : [['No data available']]);

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="hive-${type}-report-${Date.now()}.csv"`);
    return res.status(200).send(csvContent);
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  getUserReport,
  getOrganizationReport,
  getEventReport,
  getOpportunityReport,
  getMentorshipReport,
  getSystemAdminReport,
  exportReportCSV
};

