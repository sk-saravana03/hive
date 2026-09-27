const mongoose = require('mongoose');

const messageRequestSchema = new mongoose.Schema(
  {
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    initialMessage: {
      type: String,
      default: ''
    },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'rejected'],
      default: 'pending'
    },
    acceptedAt: Date,
    rejectedAt: Date
  },
  {
    timestamps: true
  }
);

messageRequestSchema.index({ sender: 1, recipient: 1 }, { unique: true });

module.exports = mongoose.model('MessageRequest', messageRequestSchema);

