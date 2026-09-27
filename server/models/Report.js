const mongoose = require('mongoose');

const reportSchema = new mongoose.Schema(
  {
    reporter: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    // Generic Target Fields (Phase 19)
    target: {
      type: mongoose.Schema.Types.ObjectId,
      index: true
    },
    targetType: {
      type: String,
      enum: [
        'post',
        'comment',
        'user',
        'community',
        'group',
        'message',
        'discussion',
        'event',
        'opportunity',
        'Post',
        'Comment',
        'User'
      ],
      default: 'post',
      index: true
    },
    category: {
      type: String,
      default: 'other',
      index: true
    },
    description: {
      type: String,
      default: ''
    },
    severity: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical'],
      default: 'low',
      index: true
    },
    // Organization Scoping (Phase 19 isolation)
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      default: null,
      index: true
    },
    // Legacy Target References (Phases 0-18 Compatibility)
    post: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Post'
    },
    comment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Comment'
    },
    reportedUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    reason: {
      type: String,
      default: 'Non-college or irrelevant content'
    },
    details: {
      type: String,
      default: ''
    },
    status: {
      type: String,
      enum: ['pending', 'under_review', 'reviewed', 'resolved', 'dismissed'],
      default: 'pending',
      index: true
    },
    resolvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    resolvedAt: {
      type: Date
    },
    resolutionNotes: {
      type: String,
      default: ''
    },
    moderatorNotes: {
      type: String,
      default: ''
    }
  },
  {
    timestamps: true
  }
);

// Automatic synchronization hook for backward & forward compatibility
reportSchema.pre('save', function (next) {
  // Sync category and reason
  if (!this.category && this.reason) {
    this.category = this.reason.toLowerCase().replace(/\s+/g, '_');
  }
  if (!this.reason && this.category) {
    this.reason = this.category;
  }

  // Sync details and description
  if (!this.description && this.details) {
    this.description = this.details;
  }
  if (!this.details && this.description) {
    this.details = this.description;
  }

  // Sync target and specific target refs
  if (this.target && this.targetType) {
    const tType = this.targetType.toLowerCase();
    if (tType === 'post' && !this.post) this.post = this.target;
    if (tType === 'comment' && !this.comment) this.comment = this.target;
    if (tType === 'user' && !this.reportedUser) this.reportedUser = this.target;
  } else {
    if (this.post && !this.target) {
      this.target = this.post;
      this.targetType = 'post';
    } else if (this.comment && !this.target) {
      this.target = this.comment;
      this.targetType = 'comment';
    } else if (this.reportedUser && !this.target) {
      this.target = this.reportedUser;
      this.targetType = 'user';
    }
  }

  // Sync resolvedAt
  if (['resolved', 'dismissed'].includes(this.status) && !this.resolvedAt) {
    this.resolvedAt = new Date();
  }

  next();
});

reportSchema.index({ status: 1, severity: 1, createdAt: -1 });
reportSchema.index({ targetType: 1, target: 1 });

module.exports = mongoose.model('Report', reportSchema);
