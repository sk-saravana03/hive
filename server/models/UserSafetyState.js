const mongoose = require('mongoose');

const userSafetyStateSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true
    },
    status: {
      type: String,
      enum: ['active', 'warned', 'restricted', 'suspended'],
      default: 'active',
      index: true
    },
    restrictions: {
      canPost: { type: Boolean, default: true },
      canComment: { type: Boolean, default: true },
      canMessage: { type: Boolean, default: true },
      canCreateCommunity: { type: Boolean, default: true }
    },
    warnings: [
      {
        reason: { type: String, required: true },
        issuedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        issuedAt: { type: Date, default: Date.now },
        acknowledged: { type: Boolean, default: false }
      }
    ],
    suspensionReason: {
      type: String,
      default: ''
    },
    suspendedAt: {
      type: Date
    },
    suspendedUntil: {
      type: Date
    },
    suspendedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    restrictionReason: {
      type: String,
      default: ''
    },
    restrictedAt: {
      type: Date
    },
    restrictedUntil: {
      type: Date
    },
    restrictedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      default: null,
      index: true
    },
    violationCount: {
      type: Number,
      default: 0
    },
    history: [
      {
        action: { type: String, required: true },
        reason: { type: String, default: '' },
        actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        timestamp: { type: Date, default: Date.now }
      }
    ]
  },
  {
    timestamps: true
  }
);

userSafetyStateSchema.index({ status: 1, organization: 1 });

module.exports = mongoose.model('UserSafetyState', userSafetyStateSchema);

