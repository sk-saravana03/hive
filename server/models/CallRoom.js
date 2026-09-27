const mongoose = require('mongoose');

const callRoomSchema = new mongoose.Schema(
  {
    conversationId: {
      type: String,
      index: true,
      default: ''
    },
    groupId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ChatGroup',
      index: true
    },
    communityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Community'
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    roomType: {
      type: String,
      enum: ['direct_audio', 'direct_video', 'group_audio', 'group_video'],
      default: 'group_video'
    },
    title: {
      type: String,
      default: 'Voice & Video Room'
    },
    status: {
      type: String,
      enum: ['ringing', 'active', 'ended', 'rejected', 'missed', 'cancelled'],
      default: 'ringing'
    },
    participants: [
      {
        user: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
          required: true
        },
        name: String,
        avatar: String,
        joinedAt: {
          type: Date,
          default: Date.now
        },
        isMuted: {
          type: Boolean,
          default: false
        },
        isCameraOff: {
          type: Boolean,
          default: false
        }
      }
    ],
    maxParticipants: {
      type: Number,
      default: 10
    },
    startedAt: {
      type: Date,
      default: Date.now
    },
    answeredAt: Date,
    endedAt: Date,
    duration: {
      type: Number,
      default: 0
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model('CallRoom', callRoomSchema);

