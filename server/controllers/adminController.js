const User = require('../models/User');
const Post = require('../models/Post');
const Community = require('../models/Community');
const Report = require('../models/Report');
const Comment = require('../models/Comment');
const bcrypt = require('bcryptjs');
const Organization = require('../models/Organization');
const OrganizationMembership = require('../models/OrganizationMembership');
const AuditLog = require('../models/AuditLog');
const { logAuditEvent, logSecurityEvent } = require('../utils/auditLogger');
const mongoose = require('mongoose');

// @desc    Get Admin Dashboard Platform Metrics
// @route   GET /api/admin/dashboard
// @access  Private (Admin)
const getDashboardStats = async (req, res) => {
  try {
    const totalUsers = await User.countDocuments();
    const activeUsers = await User.countDocuments({ isActive: true });
    const deactivatedUsers = await User.countDocuments({ isActive: false });
    const studentCount = await User.countDocuments({ role: 'student' });
    const facultyCount = await User.countDocuments({ role: 'faculty' });
    const alumniCount = await User.countDocuments({ role: 'alumni' });
    const staffCount = await User.countDocuments({ role: 'staff' });
    const orgCount = await Organization.countDocuments();
    const departmentCount = await Organization.countDocuments({ type: 'department' });
    const clubCount = await Organization.countDocuments({ type: 'club' });
    const adminCount = await User.countDocuments({ role: 'admin' });

    const totalPosts = await Post.countDocuments({ isDeleted: { $ne: true } });
    const totalCommunities = await Community.countDocuments();
    const totalReports = await Report.countDocuments();
    const pendingReportsCount = await Report.countDocuments({ status: 'pending' });

    const recentUsers = await User.find()
      .select('fullName email role department createdAt avatarUrl isActive')
      .sort({ createdAt: -1 })
      .limit(5);

    const recentReports = await Report.find({ status: 'pending' })
      .populate('reporter', 'fullName email role')
      .populate('post', 'content author')
      .sort({ createdAt: -1 })
      .limit(5);

    const recentAuditLogs = await AuditLog.find()
      .populate('actor', 'fullName email role avatarUrl')
      .populate('organization', 'name code type')
      .sort({ createdAt: -1 })
      .limit(5);

    return res.status(200).json({
      success: true,
      stats: {
        totalUsers,
        activeUsers,
        deactivatedUsers,
        studentCount,
        facultyCount,
        alumniCount,
        staffCount,
        orgCount,
        departmentCount,
        clubCount,
        adminCount,
        totalPosts,
        totalCommunities,
        totalReports,
        pendingReportsCount
      },
      recentUsers,
      recentReports,
      recentAuditLogs
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Paginated List of Users for User Management
// @route   GET /api/admin/users
// @access  Private (Admin)
const getUsers = async (req, res) => {
  try {
    const { role, status, search, page = 1, limit = 20 } = req.query;
    const query = {};

    if (role && role !== 'all') {
      query.role = role.toLowerCase();
    }

    if (status === 'active') {
      query.isActive = true;
    } else if (status === 'deactivated') {
      query.isActive = false;
    }

    if (search) {
      const searchRegex = new RegExp(search, 'i');
      query.$or = [
        { fullName: searchRegex },
        { email: searchRegex },
        { department: searchRegex },
        { rollNo: searchRegex }
      ];
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const total = await User.countDocuments(query);

    const users = await User.find(query)
      .select('-password -resetPasswordCode -verificationCode')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    return res.status(200).json({
      success: true,
      total,
      page: parseInt(page),
      pages: Math.ceil(total / parseInt(limit)),
      users
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Inspect Detailed User Account Information (strictly safe)
// @route   GET /api/admin/users/:id
// @access  Private (Admin)
const getUserById = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      const castErr = new mongoose.Error.CastError('ObjectId', id, 'User');
      if (typeof next === 'function') return next(castErr);
      return res.status(400).json({ success: false, message: 'Invalid user ID format.' });
    }

    const user = await User.findById(id).select('-password -resetPasswordCode -verificationCode');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    const memberships = await OrganizationMembership.find({ user: user._id })
      .populate('organization', 'name code type status avatarUrl');

    const recentSecurityLogs = await AuditLog.find({
      $or: [{ actor: user._id }, { targetId: user._id }]
    })
      .sort({ createdAt: -1 })
      .limit(10);

    return res.status(200).json({
      success: true,
      user: {
        _id: user._id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        department: user.department,
        collegeName: user.collegeName,
        rollNo: user.rollNo,
        titleOrDesignation: user.titleOrDesignation,
        avatarUrl: user.avatarUrl,
        isActive: user.isActive,
        isEmailVerified: user.isEmailVerified,
        createdAt: user.createdAt,
        activeSessionsCount: (user.activeSessions || []).length,
        activeSessions: (user.activeSessions || []).map(s => ({
          sessionId: s.sessionId,
          device: s.device,
          browser: s.browser,
          createdAt: s.createdAt,
          lastActive: s.lastActive
        }))
      },
      organizations: memberships,
      recentActivity: recentSecurityLogs
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update a user's role
// @route   PUT /api/admin/users/:id/role
// @access  Private (Admin)
const updateUserRole = async (req, res) => {
  try {
    const { role } = req.body;
    // Strictly adhere to Directive 1 & Phase 17: User.role is strictly ['student', 'staff', 'faculty', 'alumni', 'admin']
    const allowedRoles = ['student', 'staff', 'faculty', 'alumni', 'admin'];

    if (!role || !allowedRoles.includes(role.toLowerCase())) {
      return res.status(400).json({
        success: false,
        message: `Invalid role specified. Allowed global roles: ${allowedRoles.join(', ')}`
      });
    }

    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User account not found.' });
    }

    const oldRole = user.role;
    user.role = role.toLowerCase();
    await user.save();

    await logAuditEvent({
      actorId: req.user._id,
      action: 'ORG_ADMIN_ASSIGNED',
      targetType: 'User',
      targetId: user._id,
      metadata: { oldRole, newRole: user.role },
      req
    });

    return res.status(200).json({
      success: true,
      message: `Updated role for ${user.fullName} to [${user.role}].`,
      user: user.toAuthJSON()
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Toggle user account active / deactivated status with session revocation
// @route   PUT /api/admin/users/:id/status
// @access  Private (Admin)
const toggleUserStatus = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User account not found.' });
    }

    user.isActive = !user.isActive;

    if (!user.isActive) {
      // Deactivation: revoke active JWT sessions
      user.tokenVersion = (user.tokenVersion || 1) + 1;
      user.activeSessions = [];
      await user.save();

      await logAuditEvent({
        actorId: req.user._id,
        action: 'USER_DEACTIVATED',
        targetType: 'User',
        targetId: user._id,
        metadata: { email: user.email },
        req
      });

      await logSecurityEvent({
        eventType: 'ACCOUNT_DEACTIVATED',
        userId: user._id,
        email: user.email,
        severity: 'warning',
        details: `Account deactivated by System Administrator ${req.user.fullName}.`,
        req
      });
    } else {
      // Reactivation
      await user.save();

      await logAuditEvent({
        actorId: req.user._id,
        action: 'USER_REACTIVATED',
        targetType: 'User',
        targetId: user._id,
        metadata: { email: user.email },
        req
      });

      await logSecurityEvent({
        eventType: 'LOGIN_SUCCESS',
        userId: user._id,
        email: user.email,
        severity: 'info',
        details: `Account reactivated by System Administrator ${req.user.fullName}.`,
        req
      });
    }

    return res.status(200).json({
      success: true,
      message: `User account ${user.isActive ? 'activated' : 'deactivated'} successfully.`,
      isActive: user.isActive
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    List official Organization accounts
// @route   GET /api/admin/organizations
// @access  Private (Admin)
const getOrganizations = async (req, res) => {
  try {
    const orgs = await Organization.find({})
      .populate('headOfOrganization', 'fullName email role department avatarUrl')
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      organizations: orgs
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Provision a new official Organization
// @route   POST /api/admin/organizations
// @access  Private (Admin)
const createOrganization = async (req, res) => {
  try {
    const {
      name,
      code,
      type = 'department',
      description,
      headOfUserId,
      department
    } = req.body;

    const cleanName = (name || req.body.fullName || '').trim();
    const cleanCode = (code || req.body.code || (cleanName ? (cleanName.replace(/[^A-Za-z0-9]/g, '').slice(0, 8).toUpperCase() + '_' + Math.floor(1000 + Math.random() * 9000)) : '')).trim().toUpperCase();

    if (!cleanName || !cleanCode) {
      return res.status(400).json({ success: false, message: 'Organization name and code are required.' });
    }

    const existing = await Organization.findOne({
      $or: [{ name: cleanName }, { code: cleanCode }]
    });
    if (existing) {
      return res.status(400).json({ success: false, message: 'An organization with this name or code already exists.' });
    }

    const newOrg = await Organization.create({
      name: cleanName,
      code: cleanCode,
      type,
      department: department || cleanName,
      description: description || `Official ${cleanName} organization portal on Hive.`,
      headOfOrganization: headOfUserId || null,
      status: 'active',
      isOfficial: true,
      createdBy: req.user._id
    });

    if (headOfUserId) {
      await OrganizationMembership.create({
        user: headOfUserId,
        organization: newOrg._id,
        role: 'admin',
        permissions: ['manage_organization', 'post_as_organization', 'manage_department_members']
      }).catch(() => {});
    }

    await logAuditEvent({
      actorId: req.user._id,
      action: 'ORGANIZATION_CREATED',
      targetType: 'Organization',
      targetId: newOrg._id,
      organizationId: newOrg._id,
      metadata: { name: cleanName, code: cleanCode, type },
      req
    });

    return res.status(201).json({
      success: true,
      message: `Official organization [${cleanName}] created successfully!`,
      organization: newOrg
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Moderation Reports
// @route   GET /api/admin/reports
// @access  Private (Admin)
const getReports = async (req, res) => {
  try {
    const { status = 'all' } = req.query;
    const query = {};
    if (status !== 'all') {
      query.status = status;
    }

    const reports = await Report.find(query)
      .populate('reporter', 'fullName email role avatarUrl')
      .populate({
        path: 'post',
        populate: { path: 'author', select: 'fullName email role', strictPopulate: false },
        strictPopulate: false
      })
      .populate({
        path: 'comment',
        populate: { path: 'user', select: 'fullName email role', strictPopulate: false },
        strictPopulate: false
      })
      .populate('reportedUser', 'fullName email role avatarUrl')
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      reports
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update Moderation Report Status (Review / Resolve / Dismiss)
// @route   PUT /api/admin/reports/:id
// @access  Private (Admin)
const updateReportStatus = async (req, res) => {
  try {
    const { status, resolutionNotes } = req.body;
    const allowedStatuses = ['pending', 'reviewed', 'resolved', 'dismissed'];

    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid report status.' });
    }

    const report = await Report.findById(req.params.id);
    if (!report) {
      return res.status(404).json({ success: false, message: 'Report not found.' });
    }

    report.status = status;
    report.resolvedBy = req.user._id;
    if (resolutionNotes) report.resolutionNotes = resolutionNotes;
    await report.save();

    const auditAction = status === 'reviewed' ? 'MODERATION_REVIEWED' : 'REPORT_RESOLVED';
    await logAuditEvent({
      actorId: req.user._id,
      action: auditAction,
      targetType: 'Report',
      targetId: report._id,
      metadata: { status, resolutionNotes },
      req
    });

    return res.status(200).json({
      success: true,
      message: `Report status updated to [${status}].`,
      report
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Delete Reported Content (Post or Comment)
// @route   DELETE /api/admin/reports/:id/content
// @access  Private (Admin)
const deleteReportedContent = async (req, res) => {
  try {
    const report = await Report.findById(req.params.id);
    if (!report) {
      return res.status(404).json({ success: false, message: 'Report not found.' });
    }

    if (report.post) {
      await Post.findByIdAndUpdate(report.post, { isDeleted: true, deletedAt: new Date() });
      await Comment.deleteMany({ post: report.post });

      await logAuditEvent({
        actorId: req.user._id,
        action: 'CONTENT_REMOVED',
        targetType: 'Post',
        targetId: report.post,
        metadata: { reportId: report._id },
        req
      });
    } else if (report.comment) {
      await Comment.findByIdAndDelete(report.comment);

      await logAuditEvent({
        actorId: req.user._id,
        action: 'CONTENT_REMOVED',
        targetType: 'Comment',
        targetId: report.comment,
        metadata: { reportId: report._id },
        req
      });
    }

    report.status = 'resolved';
    report.resolutionNotes = 'Content removed by platform administrator.';
    report.resolvedBy = req.user._id;
    await report.save();

    await logAuditEvent({
      actorId: req.user._id,
      action: 'REPORT_RESOLVED',
      targetType: 'Report',
      targetId: report._id,
      metadata: { status: 'resolved', actionTaken: 'content_deleted' },
      req
    });

    return res.status(200).json({
      success: true,
      message: 'Reported content deleted and report resolved.'
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Platform-Wide Audit Logs (System Admin only)
// @route   GET /api/admin/audit-logs
// @access  Private (Admin)
const getAdminAuditLogs = async (req, res) => {
  try {
    const { action, targetType, actorId, page = 1, limit = 25 } = req.query;
    const filter = {};

    if (action && action !== 'all') filter.action = action;
    if (targetType && targetType !== 'all') filter.targetType = targetType;
    if (actorId && mongoose.Types.ObjectId.isValid(actorId)) filter.actor = actorId;

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const total = await AuditLog.countDocuments(filter);

    const logs = await AuditLog.find(filter)
      .populate('actor', 'fullName email role avatarUrl')
      .populate('organization', 'name code type')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    return res.status(200).json({
      success: true,
      total,
      page: parseInt(page),
      pages: Math.ceil(total / parseInt(limit)),
      logs
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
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
};
