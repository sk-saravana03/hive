// System Health & Operational Telemetry Controller

const mongoose = require('mongoose');
const {
  getProcessHealth,
  getDatabaseHealth,
  getSocketHealth,
  getStorageHealth,
  getDisasterRecoveryReadiness
} = require('../services/healthService');
const { metricsStore } = require('../middleware/requestMetricsMiddleware');
const errorTrackingService = require('../services/errorTrackingService');
const backgroundJobTracker = require('../services/backgroundJobTracker');
const SystemIncident = require('../models/SystemIncident');
const BackupRecord = require('../models/BackupRecord');
const { logAuditEvent } = require('../utils/auditLogger');

// @desc    Get Comprehensive System Health Overview
// @route   GET /api/system-health
// @access  Private (System Admin only)
const getSystemHealthSummary = async (req, res) => {
  try {
    const processHealth = getProcessHealth();
    const dbHealth = await getDatabaseHealth();
    const socketHealth = getSocketHealth();
    const storageHealth = getStorageHealth();
    const apiMetrics = metricsStore.getMetrics(15);
    const errorStats = errorTrackingService.getErrorStats();
    const recoveryReadiness = await getDisasterRecoveryReadiness();

    const activeIncidents = await SystemIncident.find({
      status: { $in: ['detected', 'investigating', 'mitigated'] }
    })
      .sort({ startedAt: -1 })
      .limit(5);

    // Compute Overall System Operational Status
    let systemStatus = 'healthy';
    if (dbHealth.status === 'critical' || activeIncidents.some(i => i.severity === 'critical')) {
      systemStatus = 'critical';
    } else if (
      dbHealth.status === 'warning' ||
      apiMetrics.errorRates.totalErrorRate > 10 ||
      activeIncidents.length > 0 ||
      recoveryReadiness.status === 'degraded'
    ) {
      systemStatus = 'degraded';
    }

    return res.status(200).json({
      success: true,
      systemStatus,
      timestamp: new Date().toISOString(),
      process: processHealth,
      database: dbHealth,
      realtime: socketHealth,
      storage: storageHealth,
      api: {
        requestsCount: apiMetrics.requestsCount,
        requestsPerMinute: apiMetrics.requestsPerMinute,
        avgLatencyMs: apiMetrics.latency.avgMs,
        p95LatencyMs: apiMetrics.latency.p95Ms,
        errorRate: apiMetrics.errorRates.totalErrorRate
      },
      errors: {
        totalRecorded: errorStats.totalRecorded,
        topRoutes: errorStats.topRoutes
      },
      incidents: {
        activeCount: activeIncidents.length,
        recent: activeIncidents
      },
      disasterRecovery: {
        status: recoveryReadiness.status,
        score: recoveryReadiness.readinessScore,
        reasons: recoveryReadiness.reasons,
        backupStatus: recoveryReadiness.backup.status
      }
    });
  } catch (error) {
    console.error('Error fetching system health summary:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve system health overview.'
    });
  }
};

// @desc    Get Detailed API Performance Metrics
// @route   GET /api/system-health/metrics
// @access  Private (System Admin only)
const getApiMetrics = async (req, res) => {
  try {
    const windowMinutes = Math.min(parseInt(req.query.windowMinutes) || 15, 120);
    const metrics = metricsStore.getMetrics(windowMinutes);

    return res.status(200).json({
      success: true,
      metrics
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Recent Error Events & Error Statistics
// @route   GET /api/system-health/errors
// @access  Private (System Admin only)
const getRecentErrors = async (req, res) => {
  try {
    const { limit = 50, status, errorType, route } = req.query;
    const errors = errorTrackingService.getRecentErrors(limit, { status, errorType, route });
    const stats = errorTrackingService.getErrorStats();

    return res.status(200).json({
      success: true,
      count: errors.length,
      errors,
      stats
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Database Health Details & Latency
// @route   GET /api/system-health/database
// @access  Private (System Admin only)
const getDatabaseHealthDetails = async (req, res) => {
  try {
    const dbHealth = await getDatabaseHealth();
    return res.status(200).json({
      success: true,
      database: dbHealth
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Realtime Socket.IO Telemetry
// @route   GET /api/system-health/realtime
// @access  Private (System Admin only)
const getRealtimeHealthDetails = async (req, res) => {
  try {
    const socketHealth = getSocketHealth();
    return res.status(200).json({
      success: true,
      realtime: socketHealth
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Background Operations Status & History
// @route   GET /api/system-health/background
// @access  Private (System Admin only)
const getBackgroundJobs = async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 20;
    const recentJobs = backgroundJobTracker.getRecentJobs(limit);
    const activeJobs = backgroundJobTracker.getActiveJobs();
    const stats = backgroundJobTracker.getStats();

    return res.status(200).json({
      success: true,
      stats,
      activeJobs,
      recentJobs
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    List System Incidents
// @route   GET /api/system-health/incidents
// @access  Private (System Admin only)
const getIncidents = async (req, res) => {
  try {
    const { status, severity, service, page = 1, limit = 20 } = req.query;
    const query = {};

    if (status && status !== 'all') {
      query.status = status;
    }
    if (severity && severity !== 'all') {
      query.severity = severity;
    }
    if (service && service !== 'all') {
      query.service = service;
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const total = await SystemIncident.countDocuments(query);
    const incidents = await SystemIncident.find(query)
      .populate('createdBy', 'fullName email role')
      .populate('resolvedBy', 'fullName email role')
      .sort({ startedAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    return res.status(200).json({
      success: true,
      total,
      page: parseInt(page),
      limit: parseInt(limit),
      incidents
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Create a System Incident
// @route   POST /api/system-health/incidents
// @access  Private (System Admin only)
const createIncident = async (req, res) => {
  try {
    const { title, description, severity = 'medium', service, metadata } = req.body;

    if (!title || !description || !service) {
      return res.status(400).json({
        success: false,
        message: 'Incident title, description, and impacted service are required.'
      });
    }

    const allowedServices = ['database', 'socket', 'api', 'auth', 'storage', 'background', 'network'];
    if (!allowedServices.includes(service.toLowerCase())) {
      return res.status(400).json({
        success: false,
        message: `Invalid service specified. Allowed: ${allowedServices.join(', ')}`
      });
    }

    const allowedSeverities = ['low', 'medium', 'high', 'critical'];
    if (severity && !allowedSeverities.includes(severity.toLowerCase())) {
      return res.status(400).json({
        success: false,
        message: `Invalid severity. Allowed: ${allowedSeverities.join(', ')}`
      });
    }

    const incident = await SystemIncident.create({
      title: title.trim(),
      description: description.trim(),
      severity: severity.toLowerCase(),
      service: service.toLowerCase(),
      status: 'detected',
      startedAt: new Date(),
      createdBy: req.user._id,
      requestId: req.id || req.requestId || null,
      metadata: metadata || {}
    });

    await logAuditEvent({
      actorId: req.user._id,
      action: 'INCIDENT_CREATED',
      targetType: 'SystemIncident',
      targetId: incident._id,
      metadata: { title: incident.title, severity: incident.severity, service: incident.service },
      req
    });

    return res.status(201).json({
      success: true,
      message: 'System incident registered successfully.',
      incident
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update System Incident Status / Resolution
// @route   PATCH /api/system-health/incidents/:id
// @access  Private (System Admin only)
const updateIncident = async (req, res) => {
  try {
    const { status, resolutionNotes, severity } = req.body;

    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid incident ID format.' });
    }

    const incident = await SystemIncident.findById(req.params.id);
    if (!incident) {
      return res.status(404).json({ success: false, message: 'System incident not found.' });
    }

    const allowedStatuses = ['detected', 'investigating', 'mitigated', 'resolved'];
    if (status && !allowedStatuses.includes(status.toLowerCase())) {
      return res.status(400).json({
        success: false,
        message: `Invalid status. Allowed: ${allowedStatuses.join(', ')}`
      });
    }

    if (status) {
      incident.status = status.toLowerCase();
      if (incident.status === 'resolved') {
        incident.resolvedAt = new Date();
        incident.resolvedBy = req.user._id;
      }
    }

    if (resolutionNotes) {
      incident.resolutionNotes = resolutionNotes.trim();
    }

    if (severity) {
      const allowedSeverities = ['low', 'medium', 'high', 'critical'];
      if (allowedSeverities.includes(severity.toLowerCase())) {
        incident.severity = severity.toLowerCase();
      }
    }

    await incident.save();

    await logAuditEvent({
      actorId: req.user._id,
      action: 'INCIDENT_STATUS_UPDATED',
      targetType: 'SystemIncident',
      targetId: incident._id,
      metadata: { status: incident.status, severity: incident.severity },
      req
    });

    return res.status(200).json({
      success: true,
      message: `Incident status updated to [${incident.status}].`,
      incident
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Disaster Recovery Preparation & Readiness
// @route   GET /api/system-health/recovery
// @access  Private (System Admin only)
const getDisasterRecoveryStatus = async (req, res) => {
  try {
    const readiness = await getDisasterRecoveryReadiness();
    const recentBackups = await BackupRecord.find()
      .sort({ startedAt: -1 })
      .limit(10);

    return res.status(200).json({
      success: true,
      readiness,
      recentBackups
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Record Operational Backup Verification
// @route   POST /api/system-health/recovery/verify
// @access  Private (System Admin only)
const recordBackupVerification = async (req, res) => {
  try {
    const { backupId, provider = 'mongodb_dump', size = 0, checksum = '', restoreTested = false, notes = '' } = req.body;

    if (!backupId) {
      return res.status(400).json({ success: false, message: 'Backup identifier is required.' });
    }

    const backup = await BackupRecord.create({
      backupId: backupId.trim(),
      provider,
      startedAt: new Date(Date.now() - 60000),
      completedAt: new Date(),
      status: 'completed',
      size: Number(size) || 0,
      checksum: checksum || '',
      verifiedAt: new Date(),
      verifiedBy: req.user._id,
      restoreTested: Boolean(restoreTested),
      notes: notes || 'Manual verification entry'
    });

    await logAuditEvent({
      actorId: req.user._id,
      action: 'BACKUP_VERIFIED',
      targetType: 'BackupRecord',
      targetId: backup._id,
      metadata: { backupId: backup.backupId, provider: backup.provider, restoreTested: backup.restoreTested },
      req
    });

    const updatedReadiness = await getDisasterRecoveryReadiness();

    return res.status(201).json({
      success: true,
      message: 'Backup operation recorded and verified successfully.',
      backup,
      readiness: updatedReadiness
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  getSystemHealthSummary,
  getApiMetrics,
  getRecentErrors,
  getDatabaseHealthDetails,
  getRealtimeHealthDetails,
  getBackgroundJobs,
  getIncidents,
  createIncident,
  updateIncident,
  getDisasterRecoveryStatus,
  recordBackupVerification
};

