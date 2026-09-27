const mongoose = require('mongoose');

const mediaAssetSchema = new mongoose.Schema(
  {
    uploader: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    originalName: {
      type: String,
      required: true
    },
    mimeType: {
      type: String,
      required: true
    },
    mediaType: {
      type: String,
      enum: ['image', 'video', 'document'],
      required: true
    },
    purpose: {
      type: String,
      enum: [
        'profile_avatar',
        'post_media',
        'community_avatar',
        'community_banner',
        'chat_attachment',
        'resume',
        'general'
      ],
      default: 'general'
    },
    fileSize: {
      type: Number, // In bytes
      required: true
    },
    url: {
      type: String,
      required: true
    },
    dimensions: {
      width: Number,
      height: Number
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

module.exports = mongoose.model('MediaAsset', mediaAssetSchema);
