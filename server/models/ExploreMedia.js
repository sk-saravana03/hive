const mongoose = require('mongoose');

const exploreMediaSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['image', 'video'],
      default: 'image'
    },
    mediaUrl: {
      type: String,
      required: true
    },
    videoUrl: {
      type: String
    },
    duration: {
      type: String
    },
    title: {
      type: String,
      required: true,
      trim: true
    },
    caption: {
      type: String,
      required: true,
      trim: true
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    authorName: {
      type: String,
      required: true
    },
    authorHandle: {
      type: String,
      required: true
    },
    authorAvatar: {
      type: String
    },
    tag: {
      type: String,
      default: 'Campus'
    },
    likes: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }
    ],
    comments: [
      {
        user: String,
        text: String,
        createdAt: {
          type: Date,
          default: Date.now
        }
      }
    ]
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model('ExploreMedia', exploreMediaSchema);
