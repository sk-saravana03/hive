const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema(
  {
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    action: {
      type: String,
      enum: [
        'USER_DEACTIVATED',
        'USER_REACTIVATED',
        'ORGANIZATION_CREATED',
        'ORGANIZATION_UPDATED',
        'ORGANIZATION_ARCHIVED',
        'ORGANIZATION_REACTIVATED',
        'ORG_ADMIN_ASSIGNED',
        'ORG_ADMIN_REMOVED',
        'MEMBER_ADDED',
        'MEMBER_REMOVED',
        'MEMBERSHIP_APPROVED',
        'MEMBERSHIP_REJECTED',
        'MODERATION_REVIEWED',
        'CONTENT_REMOVED',
        'CONTENT_RESTORED',
        'REPORT_CREATED',
        'REPORT_REVIEW_STARTED',
        'REPORT_RESOLVED',
        'REPORT_DISMISSED',
        'USER_WARNED',
        'USER_RESTRICTED',
        'USER_UNRESTRICTED',
        'USER_SUSPENDED',
        'USER_UNSUSPENDED',
        'MODERATION_ACTION',
        'INCIDENT_CREATED',
        'INCIDENT_UPDATED',
        'BACKUP_VERIFIED'
      ],
      required: true
    },
    targetType: {
      type: String,
      enum: [
        'User',
        'Organization',
        'OrganizationMembership',
        'Report',
        'Post',
        'Comment',
        'Community',
        'ChatGroup',
        'Message',
        'DiscussionQuestion',
        'Event',
        'AlumniOpportunity',
        'SystemIncident',
        'BackupRecord'
      ],
      required: true
    },
    targetId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true
    },
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      default: null
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    },
    ip: {
      type: String,
      default: 'unknown'
    },
    userAgent: {
      type: String,
      default: ''
    }
  },
  {
    timestamps: true
  }
);

// Indexes for performant filtering and isolation
auditLogSchema.index({ organization: 1, createdAt: -1 });
auditLogSchema.index({ actor: 1, createdAt: -1 });
auditLogSchema.index({ action: 1, createdAt: -1 });
auditLogSchema.index({ targetType: 1, targetId: 1 });

module.exports = mongoose.model('AuditLog', auditLogSchema);

