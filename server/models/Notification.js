const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      index: true
    },
    senderName: {
      type: String,
      default: 'Campus Member'
    },
    senderAvatar: {
      type: String
    },
    type: {
      type: String,
      default: 'system',
      index: true
    },
    priority: {
      type: String,
      enum: ['high', 'medium', 'low'],
      default: 'medium'
    },
    title: {
      type: String,
      required: true,
      trim: true
    },
    content: {
      type: String,
      required: true,
      trim: true
    },
    link: {
      type: String,
      default: ''
    },
    entityType: {
      type: String,
      default: ''
    },
    entityId: {
      type: String,
      default: ''
    },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'rejected', 'none'],
      default: 'pending',
      index: true
    },
    senderDepartment: {
      type: String,
      default: ''
    },
    senderRole: {
      type: String,
      default: ''
    },
    connection: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Connection'
    },
    eventKey: {
      type: String,
      index: true,
      default: ''
    },
    targetPost: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Post'
    },
    targetCommunity: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Community'
    },
    aggregateCount: {
      type: Number,
      default: 1
    },
    actors: [
      {
        id: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        name: String,
        avatar: String
      }
    ],
    isRead: {
      type: Boolean,
      default: false,
      index: true
    },
    readAt: Date
  },
  {
    timestamps: true
  }
);

notificationSchema.index({ recipient: 1, createdAt: -1 });
notificationSchema.index({ recipient: 1, isRead: 1 });

module.exports = mongoose.model('Notification', notificationSchema);
