const mongoose = require('mongoose');

const hashtagSchema = new mongoose.Schema(
  {
    tag: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true
    },
    displayName: {
      type: String,
      required: true,
      trim: true
    },
    postCount: {
      type: Number,
      default: 0
    },
    recentCount: {
      type: Number,
      default: 0
    },
    score: {
      type: Number,
      default: 0,
      index: true
    },
    lastUsedAt: {
      type: Date,
      default: Date.now,
      index: true
    }
  },
  {
    timestamps: true
  }
);

hashtagSchema.index({ score: -1, lastUsedAt: -1 });

module.exports = mongoose.model('Hashtag', hashtagSchema);
