const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['channel', 'direct', 'group'],
      default: 'channel'
    },
    server: {
      type: String,
      default: 'psg-mca'
    },
    channel: {
      type: String,
      default: 'general-discussion'
    },
    conversationId: {
      type: String,
      index: true
    },
    groupId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ChatGroup',
      index: true
    },
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    authorName: {
      type: String,
      required: true
    },
    authorRole: {
      type: String,
      default: 'student'
    },
    badge: {
      type: String,
      default: 'MEMBER'
    },
    authorAvatar: {
      type: String
    },
    text: {
      type: String,
      required: [true, 'Message text is required'],
      trim: true,
      maxlength: 3000
    },
    mediaUrl: {
      type: String,
      default: ''
    },
    mediaType: {
      type: String,
      enum: ['none', 'image', 'video', 'file', 'audio', 'link'],
      default: 'none'
    },
    attachments: [
      {
        url: { type: String, required: true },
        filename: { type: String, required: true },
        mimeType: { type: String, default: 'application/octet-stream' },
        size: { type: Number, default: 0 }
      }
    ],
    reactions: [
      {
        user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        emoji: String
      }
    ],
    pinned: {
      type: Boolean,
      default: false
    },
    pinnedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    pinnedAt: {
      type: Date
    },
    isEdited: {
      type: Boolean,
      default: false
    },
    editedAt: {
      type: Date
    },
    replyTo: {
      messageId: { type: mongoose.Schema.Types.ObjectId, ref: 'Message' },
      authorName: String,
      text: String
    },
    parentThreadId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Message',
      default: null,
      index: true
    },
    threadCount: {
      type: Number,
      default: 0
    },
    lastThreadReplyAt: {
      type: Date
    },
    status: {
      type: String,
      enum: ['sent', 'delivered', 'read'],
      default: 'sent'
    },
    isDeleted: {
      type: Boolean,
      default: false
    }
  },
  {
    timestamps: true
  }
);

messageSchema.index({ conversationId: 1, createdAt: 1 });
messageSchema.index({ groupId: 1, createdAt: 1 });
messageSchema.index({ server: 1, channel: 1, createdAt: 1 });

module.exports = mongoose.model('Message', messageSchema);
