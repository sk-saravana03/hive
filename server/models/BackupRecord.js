const mongoose = require('mongoose');

const backupRecordSchema = new mongoose.Schema(
  {
    backupId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true
    },
    provider: {
      type: String,
      enum: ['mongodb_dump', 'automated_snapshot', 'filesystem', 'none'],
      default: 'none'
    },
    startedAt: {
      type: Date,
      default: Date.now,
      index: true
    },
    completedAt: {
      type: Date,
      default: null
    },
    status: {
      type: String,
      enum: ['completed', 'failed', 'in_progress', 'unavailable'],
      default: 'unavailable',
      index: true
    },
    size: {
      type: Number,
      default: 0 // In bytes
    },
    checksum: {
      type: String,
      default: ''
    },
    verifiedAt: {
      type: Date,
      default: null
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    restoreTested: {
      type: Boolean,
      default: false
    },
    notes: {
      type: String,
      default: '',
      trim: true
    }
  },
  {
    timestamps: true
  }
);

backupRecordSchema.index({ status: 1, completedAt: -1 });

module.exports = mongoose.model('BackupRecord', backupRecordSchema);

