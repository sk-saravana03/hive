const mongoose = require('mongoose');

const commentSchema = new mongoose.Schema(
  {
    post: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Post',
      required: true,
      index: true
    },
    parentComment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Comment',
      default: null,
      index: true
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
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
    text: {
      type: String,
      required: [true, 'Comment text is required'],
      trim: true,
      maxlength: 500
    },
    mentions: [
      {
        type: String,
        trim: true
      }
    ],
    structuredMentions: [
      {
        userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        handle: { type: String },
        displayName: { type: String }
      }
    ],
    repliesCount: {
      type: Number,
      default: 0
    }
  },
  {
    timestamps: true
  }
);

commentSchema.index({ post: 1, parentComment: 1, createdAt: 1 });
commentSchema.index({ post: 1, createdAt: 1 });
commentSchema.index({ user: 1 });

module.exports = mongoose.model('Comment', commentSchema);
