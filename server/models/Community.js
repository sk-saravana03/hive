const mongoose = require('mongoose');

const communitySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Please provide community name'],
      trim: true,
      maxlength: 100
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },
    description: {
      type: String,
      trim: true,
      default: 'A verified campus community at PSG College of Arts and Science.'
    },
    category: {
      type: String,
      enum: ['department', 'club', 'interest_group', 'batch'],
      default: 'club'
    },
    isOfficial: {
      type: Boolean,
      default: false
    },
    privacy: {
      type: String,
      enum: ['public', 'private'],
      default: 'public'
    },
    lead: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    leadName: {
      type: String,
      required: true
    },
    leadRole: {
      type: String,
      default: 'student'
    },
    department: {
      type: String,
      default: ''
    },
    moderators: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }
    ],
    members: [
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
    avatarUrl: {
      type: String
    },
    bannerUrl: {
      type: String
    },
    rules: [
      {
        type: String,
        trim: true
      }
    ],
    membersCount: {
      type: Number,
      default: 1
    },
    postsCount: {
      type: Number,
      default: 0
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model('Community', communitySchema);
