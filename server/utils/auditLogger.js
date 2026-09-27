const SecurityLog = require('../models/SecurityLog');
const AuditLog = require('../models/AuditLog');
const mongoose = require('mongoose');

/**
 * Asynchronously records a security event to the audit log
 * @param {Object} options
 * @param {string} options.eventType - Type of security event
 * @param {string} [options.userId] - Associated user ID
 * @param {string} [options.email] - Associated user email
 * @param {Object} [options.req] - Express request object for IP and User-Agent extraction
 * @param {string} [options.severity] - 'info' | 'warning' | 'critical'
 * @param {string} [options.details] - Descriptive details
 */
const logSecurityEvent = async (options) => {
  try {
    if (mongoose.connection.readyState !== 1) return;

    const { eventType, userId, email, req, severity = 'info', details = '' } = options;

    const ip = req ? (req.headers['x-forwarded-for'] || req.ip || req.connection?.remoteAddress || 'unknown') : 'unknown';
    const userAgent = req ? (req.headers['user-agent'] || '') : '';

    await SecurityLog.create({
      eventType,
      user: userId || undefined,
      email: email || '',
      ip: typeof ip === 'string' ? ip.split(',')[0].trim() : 'unknown',
      userAgent,
      severity,
      details
    });
  } catch (error) {
    console.warn('Security audit logging notice:', error.message);
  }
};

/**
 * Asynchronously records an institutional administrative audit event
 * @param {Object} options
 * @param {string|ObjectId} options.actorId - User ID who performed the action
 * @param {string} options.action - Audit action enum
 * @param {string} options.targetType - 'User' | 'Organization' | 'OrganizationMembership' | 'Report' | 'Post' | 'Comment'
 * @param {string|ObjectId} options.targetId - ID of the target resource
 * @param {string|ObjectId} [options.organizationId] - Organization ID if action is organization-scoped
 * @param {Object} [options.metadata] - Safe metadata object (passwords/hashes/tokens strictly stripped)
 * @param {Object} [options.req] - Express request object
 */
const logAuditEvent = async (options) => {
  try {
    if (mongoose.connection.readyState !== 1) return;

    const {
      actorId,
      action,
      targetType,
      targetId,
      organizationId,
      metadata = {},
      req
    } = options;

    if (!actorId || !action || !targetType || !targetId) {
      console.warn('Incomplete audit log parameters skipped');
      return;
    }

    const ip = req ? (req.headers['x-forwarded-for'] || req.ip || req.connection?.remoteAddress || 'unknown') : 'unknown';
    const userAgent = req ? (req.headers['user-agent'] || '') : '';

    // Sanitize metadata to guarantee no passwords, password hashes, or token secrets are ever persisted
    const safeMetadata = { ...metadata };
    delete safeMetadata.password;
    delete safeMetadata.passwordHash;
    delete safeMetadata.token;
    delete safeMetadata.tokenVersion;
    delete safeMetadata.secret;

    await AuditLog.create({
      actor: actorId,
      action,
      targetType,
      targetId,
      organization: organizationId || null,
      metadata: safeMetadata,
      ip: typeof ip === 'string' ? ip.split(',')[0].trim() : 'unknown',
      userAgent
    });
  } catch (error) {
    console.warn('Institutional audit logging notice:', error.message);
  }
};

module.exports = {
  logSecurityEvent,
  logAuditEvent
};
