const mongoose = require('mongoose');
const Report = require('../models/Report');
const UserSafetyState = require('../models/UserSafetyState');
const AuditLog = require('../models/AuditLog');
const Notification = require('../models/Notification');
const User = require('../models/User');
const Post = require('../models/Post');
const Comment = require('../models/Comment');
const Community = require('../models/Community');
const ChatGroup = require('../models/ChatGroup');
const Message = require('../models/Message');
const DiscussionQuestion = require('../models/DiscussionQuestion');
const Event = require('../models/Event');
const AlumniOpportunity = require('../models/AlumniOpportunity');
const Organization = require('../models/Organization');
const OrganizationMembership = require('../models/OrganizationMembership');

const {
  detectSpamPatterns,
  detectRepeatOffender,
  detectReporterAbuse,
  calculateSignalsForTarget
} = require('../services/moderationService');

const { logAuditEvent } = require('../utils/auditLogger');
const { isManagementUser, isOrgAdmin } = require('../middleware/roleMiddleware');
const { evictUserFromAllRooms, sendNotificationToUser } = require('../socket');

// Helper to notify a user and persist notification
const notifyUserSafety = async ({ recipientId, title, content, type = 'moderation', priority = 'high' }) => {
  if (!recipientId) return;
  try {
    const notif = await Notification.create({
      recipient: recipientId,
      title,
      content,
      type,
      priority
    });
    sendNotificationToUser(recipientId, notif);
  } catch (err) {
    console.error('Error dispatching safety notification:', err);
  }
};

/**
 * 1. Submit a Report
 * @route POST /api/moderation/reports
 * @access Private (All authenticated users)
 */
const submitReport = async (req, res) => {
  try {
    const {
      targetId,
      target,
      targetType = 'post',
      category = 'other',
      reason,
      description = '',
      details,
      organizationId
    } = req.body;

    const finalTargetId = targetId || target;
    const finalCategory = (category || reason || 'other').toLowerCase().replace(/\s+/g, '_');
    const finalDescription = description || details || '';

    if (!finalTargetId || !mongoose.Types.ObjectId.isValid(finalTargetId)) {
      return res.status(400).json({ success: false, message: 'A valid targetId is required.' });
    }

    const validTargetTypes = [
      'post', 'comment', 'user', 'community', 'group', 'message', 'discussion', 'event', 'opportunity'
    ];
    const normalizedTargetType = targetType.toLowerCase();
    if (!validTargetTypes.includes(normalizedTargetType)) {
      return res.status(400).json({
        success: false,
        message: `Invalid targetType. Must be one of: ${validTargetTypes.join(', ')}`
      });
    }

    // False report check on reporter
    const reporterCheck = await detectReporterAbuse(req.user._id);

    // Initial signal calculation
    const signals = await calculateSignalsForTarget(normalizedTargetType, finalTargetId);
    let severity = 'low';
    if (signals.riskLevel === 'critical') severity = 'critical';
    else if (signals.riskLevel === 'high') severity = 'high';
    else if (['harassment', 'hate', 'abuse', 'scam'].includes(finalCategory)) severity = 'medium';

    const report = await Report.create({
      reporter: req.user._id,
      target: finalTargetId,
      targetType: normalizedTargetType,
      category: finalCategory,
      reason: finalCategory,
      description: finalDescription,
      details: finalDescription,
      severity,
      organization: organizationId || null,
      status: 'pending'
    });

    await logAuditEvent({
      actorId: req.user._id,
      action: 'REPORT_CREATED',
      targetType: 'Report',
      targetId: report._id,
      organization: organizationId || null,
      metadata: { targetType: normalizedTargetType, category: finalCategory, severity },
      req
    });

    await notifyUserSafety({
      recipientId: req.user._id,
      title: 'Report Received',
      content: 'Your report has been submitted to campus moderators for review. Thank you for keeping Hive safe!',
      priority: 'low'
    });

    return res.status(201).json({
      success: true,
      message: 'Report submitted successfully and queued for moderation review.',
      report,
      signals: {
        riskLevel: signals.riskLevel,
        requiresReview: signals.requiresReview
      }
    });
  } catch (error) {
    console.error('Error submitting report:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * 2. Get Reports (With Privacy Scoping)
 * @route GET /api/moderation/reports
 * @access Private (Scoped)
 */
const getReports = async (req, res) => {
  try {
    const {
      status,
      targetType,
      category,
      severity,
      organizationId,
      page = 1,
      limit = 25
    } = req.query;

    const userRole = (req.user.role || '').toLowerCase();
    const isSysAdmin = userRole === 'admin';
    const isMgmt = await isManagementUser(req.user._id);

    const query = {};

    // Authorization scoping
    if (!isSysAdmin && !isMgmt) {
      if (organizationId) {
        const isOrgAdm = await isOrgAdmin(req.user._id, organizationId);
        if (isOrgAdm) {
          query.organization = organizationId;
        } else {
          return res.status(403).json({
            success: false,
            message: 'Forbidden: You do not have permissions to view reports for this organization.'
          });
        }
      } else {
        // Standard user sees only their own submitted reports
        query.reporter = req.user._id;
      }
    } else if (organizationId) {
      query.organization = organizationId;
    }

    if (status && status !== 'all') query.status = status;
    if (targetType && targetType !== 'all') query.targetType = targetType.toLowerCase();
    if (category && category !== 'all') query.category = category.toLowerCase();
    if (severity && severity !== 'all') query.severity = severity.toLowerCase();

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const total = await Report.countDocuments(query);

    let populateReporter = isSysAdmin || isMgmt;
    let reportDocs = await Report.find(query)
      .populate('reporter', populateReporter ? 'fullName email role avatarUrl' : 'fullName')
      .populate('resolvedBy', 'fullName role')
      .populate('organization', 'name code type')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    // Privacy mask: Anonymize reporter for non-admin viewers
    if (!isSysAdmin && !isMgmt) {
      reportDocs = reportDocs.map(r => {
        const obj = r.toObject();
        if (obj.reporter && obj.reporter._id.toString() !== req.user._id.toString()) {
          obj.reporter = { fullName: 'Anonymous Campus Member' };
        }
        return obj;
      });
    }

    return res.status(200).json({
      success: true,
      total,
      page: parseInt(page),
      pages: Math.ceil(total / parseInt(limit)),
      reports: reportDocs
    });
  } catch (error) {
    console.error('Error fetching reports:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * 3. Get Single Report by ID
 * @route GET /api/moderation/reports/:id
 * @access Private (Scoped)
 */
const getReportById = async (req, res) => {
  try {
    const report = await Report.findById(req.params.id)
      .populate('reporter', 'fullName email role avatarUrl')
      .populate('resolvedBy', 'fullName role')
      .populate('organization', 'name code type');

    if (!report) {
      return res.status(404).json({ success: false, message: 'Report not found.' });
    }

    const userRole = (req.user.role || '').toLowerCase();
    const isSysAdmin = userRole === 'admin';
    const isMgmt = await isManagementUser(req.user._id);

    // Scoping & IDOR check
    const isReporter = report.reporter && report.reporter._id.toString() === req.user._id.toString();
    let isAuthorizedOrgAdmin = false;
    if (report.organization) {
      isAuthorizedOrgAdmin = await isOrgAdmin(req.user._id, report.organization._id);
    }

    if (!isSysAdmin && !isMgmt && !isReporter && !isAuthorizedOrgAdmin) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You do not have permission to view this report.'
      });
    }

    const reportObj = report.toObject();
    if (!isSysAdmin && !isMgmt && !isReporter) {
      reportObj.reporter = { fullName: 'Anonymous Campus Member' };
    }

    // Attach target signals
    const signals = await calculateSignalsForTarget(report.targetType, report.target);

    return res.status(200).json({
      success: true,
      report: reportObj,
      signals
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * 4. Mark Report Under Review
 * @route POST /api/moderation/reports/:id/review
 * @access Private (Org Admin, Mgmt, System Admin)
 */
const reviewReport = async (req, res) => {
  try {
    const report = await Report.findById(req.params.id);
    if (!report) {
      return res.status(404).json({ success: false, message: 'Report not found.' });
    }

    const isSysAdmin = (req.user.role || '').toLowerCase() === 'admin';
    const isMgmt = await isManagementUser(req.user._id);
    let hasOrgAccess = false;
    if (report.organization) {
      hasOrgAccess = await isOrgAdmin(req.user._id, report.organization);
    }

    if (!isSysAdmin && !isMgmt && !hasOrgAccess) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You do not have permission to review this report.'
      });
    }

    report.status = 'under_review';
    if (req.body.notes) report.moderatorNotes = req.body.notes;
    await report.save();

    await logAuditEvent({
      actorId: req.user._id,
      action: 'REPORT_REVIEW_STARTED',
      targetType: 'Report',
      targetId: report._id,
      organization: report.organization,
      metadata: { notes: req.body.notes },
      req
    });

    return res.status(200).json({
      success: true,
      message: 'Report marked as under review.',
      report
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * 5. Moderation Queue (Ranked by severity, report counts, age)
 * @route GET /api/moderation/queue
 * @access Private (Org Admin, Mgmt, System Admin)
 */
const getModerationQueue = async (req, res) => {
  try {
    const userRole = (req.user.role || '').toLowerCase();
    const isSysAdmin = userRole === 'admin';
    const isMgmt = await isManagementUser(req.user._id);

    const {
      status = 'unresolved',
      targetType,
      severity,
      organizationId,
      page = 1,
      limit = 25
    } = req.query;

    const query = {};

    if (status === 'unresolved') {
      query.status = { $in: ['pending', 'under_review'] };
    } else if (status !== 'all') {
      query.status = status;
    }

    if (targetType && targetType !== 'all') query.targetType = targetType.toLowerCase();
    if (severity && severity !== 'all') query.severity = severity.toLowerCase();

    // Check permissions & isolation
    if (!isSysAdmin && !isMgmt) {
      if (!organizationId) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: Organization ID is required for organization administrators.'
        });
      }
      const isOrgAdm = await isOrgAdmin(req.user._id, organizationId);
      if (!isOrgAdm) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: You do not have administrator access to this organization queue.'
        });
      }
      query.organization = organizationId;
    } else if (organizationId) {
      query.organization = organizationId;
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const total = await Report.countDocuments(query);

    // Multi-criteria sorting: critical > high > medium > low, then createdAt
    const reports = await Report.find(query)
      .populate('reporter', 'fullName email role avatarUrl')
      .populate('organization', 'name code type')
      .sort({
        severity: 1, // Will apply custom severity sort in memory
        createdAt: 1
      })
      .skip(skip)
      .limit(parseInt(limit));

    const severityWeight = { critical: 4, high: 3, medium: 2, low: 1 };
    const sortedQueue = reports.sort((a, b) => {
      const wA = severityWeight[a.severity] || 1;
      const wB = severityWeight[b.severity] || 1;
      if (wB !== wA) return wB - wA;
      return new Date(a.createdAt) - new Date(b.createdAt);
    });

    return res.status(200).json({
      success: true,
      total,
      page: parseInt(page),
      pages: Math.ceil(total / parseInt(limit)),
      queue: sortedQueue
    });
  } catch (error) {
    console.error('Error fetching moderation queue:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * 6. Get Signals for a Specific Target
 * @route GET /api/moderation/signals/:targetType/:targetId
 * @access Private (Org Admin, Mgmt, System Admin)
 */
const getSignals = async (req, res) => {
  try {
    const { targetType, targetId } = req.params;
    const signals = await calculateSignalsForTarget(targetType, targetId);
    return res.status(200).json({
      success: true,
      ...signals
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * 7. Execute Moderation Action (Unified Handler)
 * @route POST /api/moderation/actions
 * @access Private (Org Admin Scoped, Management, System Admin)
 */
const executeModerationAction = async (req, res) => {
  try {
    const {
      action,
      targetId,
      targetType,
      reportId,
      reason = '',
      organizationId,
      restrictions = {}
    } = req.body;

    const userRole = (req.user.role || '').toLowerCase();
    const isSysAdmin = userRole === 'admin';
    const isMgmt = await isManagementUser(req.user._id);

    const validActions = [
      'dismiss',
      'remove_content',
      'restore_content',
      'warn',
      'restrict',
      'unrestrict',
      'suspend',
      'unsuspend',
      'resolve'
    ];

    if (!validActions.includes(action)) {
      return res.status(400).json({
        success: false,
        message: `Invalid action. Must be one of: ${validActions.join(', ')}`
      });
    }

    // Suspension requires Management or System Admin
    if (['suspend', 'unsuspend'].includes(action) && !isSysAdmin && !isMgmt) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Suspending or unsuspending users requires institutional management or system admin authority.'
      });
    }

    // IDOR / Scoping Check for Org Admin
    if (!isSysAdmin && !isMgmt) {
      if (!organizationId) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: Organization ID is required for organization-level actions.'
        });
      }
      const isOrgAdm = await isOrgAdmin(req.user._id, organizationId);
      if (!isOrgAdm) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: You do not have permissions to perform moderation actions for this organization.'
        });
      }
    }

    let affectedUserId = null;
    let auditAction = 'MODERATION_ACTION';

    // 1. DISMISS
    if (action === 'dismiss') {
      auditAction = 'REPORT_DISMISSED';
      if (reportId) {
        const report = await Report.findById(reportId);
        if (report) {
          report.status = 'dismissed';
          report.resolvedBy = req.user._id;
          report.resolvedAt = new Date();
          report.resolutionNotes = reason || 'Dismissed by moderator';
          await report.save();
        }
      }
    }

    // 2. REMOVE CONTENT
    else if (action === 'remove_content') {
      auditAction = 'CONTENT_REMOVED';
      const normType = (targetType || 'post').toLowerCase();

      if (normType === 'post') {
        const post = await Post.findById(targetId);
        if (post) {
          post.isDeleted = true;
          post.deletedAt = new Date();
          await post.save();
          affectedUserId = post.author;
        }
      } else if (normType === 'comment') {
        const comment = await Comment.findById(targetId);
        if (comment) {
          affectedUserId = comment.user;
          await Comment.findByIdAndDelete(targetId);
        }
      } else if (normType === 'discussion') {
        const disc = await DiscussionQuestion.findById(targetId);
        if (disc) {
          disc.isDeleted = true;
          await disc.save();
          affectedUserId = disc.author;
        }
      } else if (normType === 'event') {
        const ev = await Event.findById(targetId);
        if (ev) {
          ev.status = 'cancelled';
          await ev.save();
          affectedUserId = ev.creator;
        }
      } else if (normType === 'community') {
        const comm = await Community.findById(targetId);
        if (comm) {
          comm.isArchived = true;
          await comm.save();
        }
      } else if (normType === 'opportunity') {
        const opp = await AlumniOpportunity.findById(targetId);
        if (opp) {
          opp.status = 'closed';
          await opp.save();
          affectedUserId = opp.postedBy;
        }
      }

      if (reportId) {
        await Report.findByIdAndUpdate(reportId, {
          status: 'resolved',
          resolvedBy: req.user._id,
          resolvedAt: new Date(),
          resolutionNotes: `Content removed: ${reason}`
        });
      }

      if (affectedUserId) {
        await notifyUserSafety({
          recipientId: affectedUserId,
          title: 'Content Removed',
          content: `Your ${normType} was removed for violating community guidelines. Reason: ${reason || 'Inappropriate content'}`
        });
      }
    }

    // 3. RESTORE CONTENT
    else if (action === 'restore_content') {
      auditAction = 'CONTENT_RESTORED';
      const normType = (targetType || 'post').toLowerCase();
      if (normType === 'post') {
        await Post.findByIdAndUpdate(targetId, { isDeleted: false, deletedAt: null });
      } else if (normType === 'discussion') {
        await DiscussionQuestion.findByIdAndUpdate(targetId, { isDeleted: false });
      }
    }

    // 4. WARN USER
    else if (action === 'warn') {
      auditAction = 'USER_WARNED';
      affectedUserId = targetId;

      let safetyState = await UserSafetyState.findOne({ user: targetId });
      if (!safetyState) {
        safetyState = new UserSafetyState({ user: targetId, status: 'warned' });
      } else {
        safetyState.status = 'warned';
      }

      safetyState.warnings.push({
        reason: reason || 'Violation of community safety guidelines',
        issuedBy: req.user._id,
        issuedAt: new Date()
      });
      safetyState.violationCount = (safetyState.violationCount || 0) + 1;
      safetyState.history.push({
        action: 'USER_WARNED',
        reason,
        actor: req.user._id
      });
      await safetyState.save();

      await notifyUserSafety({
        recipientId: targetId,
        title: 'Official Account Warning',
        content: `Your account received an official safety warning: ${reason || 'Please adhere to campus trust and safety guidelines.'}`
      });
    }

    // 5. RESTRICT USER
    else if (action === 'restrict') {
      auditAction = 'USER_RESTRICTED';
      affectedUserId = targetId;

      let safetyState = await UserSafetyState.findOne({ user: targetId });
      if (!safetyState) {
        safetyState = new UserSafetyState({ user: targetId });
      }

      safetyState.status = 'restricted';
      safetyState.restrictedAt = new Date();
      safetyState.restrictedBy = req.user._id;
      safetyState.restrictionReason = reason || 'Account restricted by moderation';
      safetyState.violationCount = (safetyState.violationCount || 0) + 1;

      safetyState.restrictions = {
        canPost: restrictions.canPost !== undefined ? restrictions.canPost : false,
        canComment: restrictions.canComment !== undefined ? restrictions.canComment : false,
        canMessage: restrictions.canMessage !== undefined ? restrictions.canMessage : false,
        canCreateCommunity: restrictions.canCreateCommunity !== undefined ? restrictions.canCreateCommunity : false
      };

      safetyState.history.push({
        action: 'USER_RESTRICTED',
        reason,
        actor: req.user._id
      });
      await safetyState.save();

      await notifyUserSafety({
        recipientId: targetId,
        title: 'Account Restricted',
        content: `Your account has been restricted: ${reason || 'Certain actions are temporarily limited.'}`
      });
    }

    // 6. UNRESTRICT USER
    else if (action === 'unrestrict') {
      auditAction = 'USER_UNRESTRICTED';
      affectedUserId = targetId;

      let safetyState = await UserSafetyState.findOne({ user: targetId });
      if (safetyState) {
        safetyState.status = 'active';
        safetyState.restrictions = {
          canPost: true,
          canComment: true,
          canMessage: true,
          canCreateCommunity: true
        };
        safetyState.history.push({
          action: 'USER_UNRESTRICTED',
          reason: 'Restrictions lifted by administrator',
          actor: req.user._id
        });
        await safetyState.save();
      }

      await notifyUserSafety({
        recipientId: targetId,
        title: 'Restrictions Lifted',
        content: 'Your account restrictions have been lifted. You can now use all campus features.',
        priority: 'medium'
      });
    }

    // 7. SUSPEND USER
    else if (action === 'suspend') {
      auditAction = 'USER_SUSPENDED';
      affectedUserId = targetId;

      let safetyState = await UserSafetyState.findOne({ user: targetId });
      if (!safetyState) {
        safetyState = new UserSafetyState({ user: targetId });
      }

      safetyState.status = 'suspended';
      safetyState.suspendedAt = new Date();
      safetyState.suspendedBy = req.user._id;
      safetyState.suspensionReason = reason || 'Account suspended for policy violations';
      safetyState.violationCount = (safetyState.violationCount || 0) + 1;
      safetyState.history.push({
        action: 'USER_SUSPENDED',
        reason,
        actor: req.user._id
      });
      await safetyState.save();

      // Revoke socket connections and active room access immediately
      evictUserFromAllRooms(targetId);

      await notifyUserSafety({
        recipientId: targetId,
        title: 'Account Suspended',
        content: `Your Hive account has been suspended: ${reason || 'Contact administration for inquiries.'}`,
        priority: 'high'
      });
    }

    // 8. UNSUSPEND USER
    else if (action === 'unsuspend') {
      auditAction = 'USER_UNSUSPENDED';
      affectedUserId = targetId;

      let safetyState = await UserSafetyState.findOne({ user: targetId });
      if (safetyState) {
        safetyState.status = 'active';
        safetyState.suspendedAt = null;
        safetyState.suspendedUntil = null;
        safetyState.history.push({
          action: 'USER_UNSUSPENDED',
          reason: 'Account unsuspended by administration',
          actor: req.user._id
        });
        await safetyState.save();
      }

      await notifyUserSafety({
        recipientId: targetId,
        title: 'Account Unsuspended',
        content: 'Your Hive account suspension has been revoked. Welcome back to the campus network.',
        priority: 'medium'
      });
    }

    // 9. RESOLVE REPORT
    else if (action === 'resolve') {
      auditAction = 'REPORT_RESOLVED';
      if (reportId) {
        const report = await Report.findById(reportId);
        if (report) {
          report.status = 'resolved';
          report.resolvedBy = req.user._id;
          report.resolvedAt = new Date();
          report.resolutionNotes = reason || 'Resolved by administrator';
          await report.save();

          await notifyUserSafety({
            recipientId: report.reporter,
            title: 'Report Resolved',
            content: 'The report you submitted has been reviewed and resolved by campus moderators.',
            priority: 'low'
          });
        }
      }
    }

    // Log Audit Event
    await logAuditEvent({
      actorId: req.user._id,
      action: auditAction,
      targetType: targetType ? targetType.charAt(0).toUpperCase() + targetType.slice(1) : 'Report',
      targetId: targetId || reportId,
      organization: organizationId || null,
      metadata: { action, reason, reportId },
      req
    });

    return res.status(200).json({
      success: true,
      message: `Action [${action}] executed successfully.`,
      action,
      targetId
    });
  } catch (error) {
    console.error('Error executing moderation action:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * 8. User Safety Actions (Explicit Helper Routes)
 */
const warnUser = (req, res) => {
  req.body.action = 'warn';
  req.body.targetId = req.params.id;
  req.body.targetType = 'user';
  return executeModerationAction(req, res);
};

const restrictUser = (req, res) => {
  req.body.action = 'restrict';
  req.body.targetId = req.params.id;
  req.body.targetType = 'user';
  return executeModerationAction(req, res);
};

const suspendUser = (req, res) => {
  req.body.action = 'suspend';
  req.body.targetId = req.params.id;
  req.body.targetType = 'user';
  return executeModerationAction(req, res);
};

const unsuspendUser = (req, res) => {
  req.body.action = 'unsuspend';
  req.body.targetId = req.params.id;
  req.body.targetType = 'user';
  return executeModerationAction(req, res);
};

/**
 * 9. Get User's Own Safety Standing
 * @route GET /api/moderation/my-status
 * @access Private (All authenticated users)
 */
const getMySafetyStatus = async (req, res) => {
  try {
    const safetyState = await UserSafetyState.findOne({ user: req.user._id });
    if (!safetyState) {
      return res.status(200).json({
        success: true,
        status: 'active',
        restrictions: {
          canPost: true,
          canComment: true,
          canMessage: true,
          canCreateCommunity: true
        },
        warningsCount: 0,
        recentWarnings: []
      });
    }

    // Return non-confidential safety information
    return res.status(200).json({
      success: true,
      status: safetyState.status,
      restrictions: safetyState.restrictions,
      restrictedUntil: safetyState.restrictedUntil,
      restrictionReason: safetyState.restrictionReason,
      suspendedUntil: safetyState.suspendedUntil,
      suspensionReason: safetyState.suspensionReason,
      warningsCount: (safetyState.warnings || []).length,
      recentWarnings: (safetyState.warnings || []).map(w => ({
        reason: w.reason,
        issuedAt: w.issuedAt
      }))
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * 10. Moderation Analytics (Platform & Scoped)
 * @route GET /api/moderation/analytics
 * @access Private (Org Admin, Mgmt, System Admin)
 */
const getModerationAnalytics = async (req, res) => {
  try {
    const userRole = (req.user.role || '').toLowerCase();
    const isSysAdmin = userRole === 'admin';
    const isMgmt = await isManagementUser(req.user._id);

    const { organizationId } = req.query;
    const filter = {};

    if (!isSysAdmin && !isMgmt) {
      if (!organizationId) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: Organization ID required for organization administrators.'
        });
      }
      const isOrgAdm = await isOrgAdmin(req.user._id, organizationId);
      if (!isOrgAdm) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: Access denied to this organization analytics.'
        });
      }
      filter.organization = organizationId;
    } else if (organizationId) {
      filter.organization = organizationId;
    }

    const totalReports = await Report.countDocuments(filter);
    const openReports = await Report.countDocuments({ ...filter, status: { $in: ['pending', 'under_review'] } });
    const resolvedReports = await Report.countDocuments({ ...filter, status: 'resolved' });
    const dismissedReports = await Report.countDocuments({ ...filter, status: 'dismissed' });

    // Category Distribution
    const categoryStats = await Report.aggregate([
      { $match: filter },
      { $group: { _id: '$category', count: { $sum: 1 } } },
      { $sort: { count: -1 } }
    ]);

    // Target Type Distribution
    const targetTypeStats = await Report.aggregate([
      { $match: filter },
      { $group: { _id: '$targetType', count: { $sum: 1 } } },
      { $sort: { count: -1 } }
    ]);

    // Safe zero-denominator resolution rate
    const processedReports = resolvedReports + dismissedReports;
    const resolutionRate = totalReports > 0 ? parseFloat(((processedReports / totalReports) * 100).toFixed(1)) : 0;

    // Active enforcement counts
    const safetyFilter = filter.organization ? { organization: filter.organization } : {};
    const activeRestrictions = await UserSafetyState.countDocuments({ ...safetyFilter, status: 'restricted' });
    const activeSuspensions = await UserSafetyState.countDocuments({ ...safetyFilter, status: 'suspended' });
    const activeWarnings = await UserSafetyState.countDocuments({ ...safetyFilter, status: 'warned' });

    return res.status(200).json({
      success: true,
      metrics: {
        totalReports,
        openReports,
        resolvedReports,
        dismissedReports,
        resolutionRate,
        activeRestrictions,
        activeSuspensions,
        activeWarnings
      },
      categoryDistribution: categoryStats.map(c => ({ category: c._id || 'other', count: c.count })),
      targetDistribution: targetTypeStats.map(t => ({ targetType: t._id || 'post', count: t.count }))
    });
  } catch (error) {
    console.error('Error in moderation analytics:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * 11. Scoped Organization Moderation
 * @route GET /api/moderation/organization/:id
 * @access Private (Org Admin Scoped, Mgmt, System Admin)
 */
const getOrganizationModeration = async (req, res) => {
  try {
    const orgId = req.params.id;
    const userRole = (req.user.role || '').toLowerCase();
    const isSysAdmin = userRole === 'admin';
    const isMgmt = await isManagementUser(req.user._id);

    if (!isSysAdmin && !isMgmt) {
      const hasAccess = await isOrgAdmin(req.user._id, orgId);
      if (!hasAccess) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: You do not have permissions to access this organization moderation data.'
        });
      }
    }

    req.query.organizationId = orgId;
    return getModerationAnalytics(req, res);
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * 12. Management Institutional Moderation Overview
 * @route GET /api/moderation/management
 * @access Private (Management, System Admin)
 */
const getManagementModeration = async (req, res) => {
  try {
    const userRole = (req.user.role || '').toLowerCase();
    const isSysAdmin = userRole === 'admin';
    const isMgmt = await isManagementUser(req.user._id);

    if (!isSysAdmin && !isMgmt) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Management administrator credentials required.'
      });
    }

    const totalReports = await Report.countDocuments({});
    const openReports = await Report.countDocuments({ status: { $in: ['pending', 'under_review'] } });
    const resolvedReports = await Report.countDocuments({ status: 'resolved' });

    // Departmental breakdown
    const departmentBreakdown = await Report.aggregate([
      { $match: { organization: { $ne: null } } },
      { $group: { _id: '$organization', count: { $sum: 1 } } },
      { $lookup: { from: 'organizations', localField: '_id', foreignField: '_id', as: 'org' } },
      { $unwind: '$org' },
      {
        $project: {
          organizationId: '$_id',
          name: '$org.name',
          type: '$org.type',
          reportsCount: '$count'
        }
      },
      { $sort: { reportsCount: -1 } }
    ]);

    return res.status(200).json({
      success: true,
      institutionalOverview: {
        totalReports,
        openReports,
        resolvedReports
      },
      departmentBreakdown
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * 13. System Admin Telemetry & Platform Moderation
 * @route GET /api/moderation/admin
 * @access Private (System Admin only)
 */
const getAdminModeration = async (req, res) => {
  try {
    const userRole = (req.user.role || '').toLowerCase();
    if (userRole !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Platform system administrator authority required.'
      });
    }

    const totalReports = await Report.countDocuments({});
    const totalWarnings = await UserSafetyState.countDocuments({ status: 'warned' });
    const totalRestrictions = await UserSafetyState.countDocuments({ status: 'restricted' });
    const totalSuspensions = await UserSafetyState.countDocuments({ status: 'suspended' });

    // High risk / repeat offenders
    const repeatOffenders = await UserSafetyState.find({
      $or: [{ violationCount: { $gte: 2 } }, { status: { $in: ['restricted', 'suspended'] } }]
    })
      .populate('user', 'fullName email role department')
      .sort({ violationCount: -1 })
      .limit(20);

    // Recent moderation audit logs
    const recentAudit = await AuditLog.find({
      action: {
        $in: [
          'REPORT_CREATED',
          'REPORT_RESOLVED',
          'REPORT_DISMISSED',
          'CONTENT_REMOVED',
          'CONTENT_RESTORED',
          'USER_WARNED',
          'USER_RESTRICTED',
          'USER_UNRESTRICTED',
          'USER_SUSPENDED',
          'USER_UNSUSPENDED'
        ]
      }
    })
      .populate('actor', 'fullName email role')
      .populate('organization', 'name code type')
      .sort({ createdAt: -1 })
      .limit(25);

    return res.status(200).json({
      success: true,
      telemetry: {
        totalReports,
        totalWarnings,
        totalRestrictions,
        totalSuspensions
      },
      repeatOffenders,
      recentAudit
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  submitReport,
  getReports,
  getReportById,
  reviewReport,
  getModerationQueue,
  getSignals,
  executeModerationAction,
  warnUser,
  restrictUser,
  suspendUser,
  unsuspendUser,
  getMySafetyStatus,
  getModerationAnalytics,
  getOrganizationModeration,
  getManagementModeration,
  getAdminModeration
};

