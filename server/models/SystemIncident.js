const mongoose = require('mongoose');

const systemIncidentSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Incident title is required'],
      trim: true,
      maxlength: 200
    },
    description: {
      type: String,
      required: [true, 'Incident description is required'],
      trim: true
    },
    severity: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical'],
      default: 'medium',
      index: true
    },
    status: {
      type: String,
      enum: ['detected', 'investigating', 'mitigated', 'resolved'],
      default: 'detected',
      index: true
    },
    service: {
      type: String,
      enum: ['database', 'socket', 'api', 'auth', 'storage', 'background', 'network'],
      required: [true, 'Impacted service is required'],
      index: true
    },
    startedAt: {
      type: Date,
      default: Date.now,
      index: true
    },
    resolvedAt: {
      type: Date,
      default: null
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    resolvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    resolutionNotes: {
      type: String,
      default: '',
      trim: true
    },
    requestId: {
      type: String,
      default: null,
      index: true
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    }
  },
  {
    timestamps: true
  }
);

systemIncidentSchema.index({ status: 1, severity: 1, startedAt: -1 });

module.exports = mongoose.model('SystemIncident', systemIncidentSchema);

