const mongoose = require('mongoose');

const chatGroupSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Please provide group name'],
      trim: true,
      maxlength: 100
    },
    slug: {
      type: String,
      lowercase: true,
      trim: true
    },
    description: {
      type: String,
      trim: true,
      default: ''
    },
    type: {
      type: String,
      enum: ['batch', 'department_group', 'club_channel', 'custom_group'],
      default: 'batch'
    },
    department: {
      type: String,
      default: ''
    },
    memberAccess: {
      type: String,
      enum: ['department_only', 'external_allowed'],
      default: 'department_only'
    },
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization'
    },
    community: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Community'
    },
    categoryName: {
      type: String,
      default: 'DISCUSSION'
    },
    channelType: {
      type: String,
      enum: ['text', 'voice', 'announcement'],
      default: 'text'
    },
    joinMethod: {
      type: String,
      enum: ['open', 'approval', 'staff_only'],
      default: 'open'
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    members: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }
    ],
    admins: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }
    ],
    joinRequests: [
      {
        user: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User'
        },
        userName: String,
        userRole: String,
        userAvatar: String,
        userEmail: String,
        requestedAt: {
          type: Date,
          default: Date.now
        }
      }
    ],
    pinnedMessages: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Message'
      }
    ],
    privacy: {
      type: String,
      enum: ['public', 'private'],
      default: 'private'
    },
    musicState: {
      currentTrack: {
        title: { type: String, default: '' },
        artist: { type: String, default: '' },
        url: { type: String, default: '' },
        duration: { type: Number, default: 0 },
        sharedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
      },
      isPlaying: { type: Boolean, default: false },
      playbackTime: { type: Number, default: 0 }
    }
  },
  {
    timestamps: true
  }
);

chatGroupSchema.index({ organization: 1 });
chatGroupSchema.index({ members: 1 });

module.exports = mongoose.model('ChatGroup', chatGroupSchema);

