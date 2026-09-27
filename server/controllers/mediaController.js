const MediaAsset = require('../models/MediaAsset');
const User = require('../models/User');
const mongoose = require('mongoose');

const isDbConnected = () => mongoose.connection.readyState === 1;

const fs = require('fs');
const path = require('path');

const saveMediaBuffer = (dataUrl, originalName, mediaType) => {
  if (!dataUrl || !dataUrl.startsWith('data:')) {
    return dataUrl;
  }
  const uploadsDir = path.resolve(__dirname, '../uploads');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }

  const base64Data = dataUrl.split(',')[1] || '';
  const buffer = Buffer.from(base64Data, 'base64');

  let ext = path.extname(originalName || '');
  if (!ext) {
    const mimeMatch = dataUrl.match(/^data:([^;]+);base64,/);
    if (mimeMatch) {
      const mime = mimeMatch[1].toLowerCase();
      if (mime.includes('mp4')) ext = '.mp4';
      else if (mime.includes('webm')) ext = '.webm';
      else if (mime.includes('ogg')) ext = '.ogv';
      else if (mime.includes('pdf')) ext = '.pdf';
      else if (mime.includes('png')) ext = '.png';
      else if (mime.includes('webp')) ext = '.webp';
      else if (mime.includes('gif')) ext = '.gif';
      else if (mime.includes('jpeg') || mime.includes('jpg')) ext = '.jpg';
    }
  }
  if (!ext) {
    ext = mediaType === 'video' ? '.mp4' : mediaType === 'document' ? '.pdf' : '.jpg';
  }
  const safeBase = path.basename(originalName || 'media', ext).replace(/[^a-zA-Z0-9_-]/g, '_');
  const storedFileName = `${Date.now()}_${safeBase}${ext}`;
  const filePath = path.join(uploadsDir, storedFileName);

  fs.writeFileSync(filePath, buffer);
  return `/uploads/${storedFileName}`;
};

// @desc    Upload and validate a media asset
// @route   POST /api/media/upload
const uploadMedia = async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({ success: false, message: 'Database connecting...' });
    }

    const { purpose = 'general', dimensions } = req.body;
    const { originalName, mimeType, mediaType, fileSize, dataUrl } = req.validatedMedia;
    const user = req.user;

    const storedUrl = saveMediaBuffer(dataUrl, originalName, mediaType);

    const newAsset = await MediaAsset.create({
      uploader: user._id,
      originalName,
      mimeType,
      mediaType,
      purpose,
      fileSize,
      url: storedUrl,
      dimensions: dimensions || {}
    });

    // If uploading profile avatar, automatically sync to user profile
    if (purpose === 'profile_avatar') {
      await User.findByIdAndUpdate(user._id, { $set: { avatarUrl: storedUrl } });
    }

    return res.status(201).json({
      success: true,
      message: 'Media uploaded and verified successfully.',
      url: storedUrl,
      asset: {
        _id: newAsset._id,
        originalName: newAsset.originalName,
        mediaType: newAsset.mediaType,
        mimeType: newAsset.mimeType,
        fileSize: newAsset.fileSize,
        url: storedUrl,
        purpose: newAsset.purpose,
        createdAt: newAsset.createdAt
      }
    });
  } catch (error) {
    console.error('Error uploading media:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get current user's media storage analytics & list
// @route   GET /api/media/my-storage
const getMyStorageUsage = async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({ success: false, message: 'Database connecting...' });
    }

    const userId = req.user._id;
    const assets = await MediaAsset.find({ uploader: userId, isDeleted: false })
      .sort({ createdAt: -1 })
      .select('originalName mimeType mediaType purpose fileSize createdAt');

    const totalBytes = assets.reduce((sum, a) => sum + (a.fileSize || 0), 0);
    const totalMb = (totalBytes / (1024 * 1024)).toFixed(2);

    const breakdown = {
      image: assets.filter(a => a.mediaType === 'image').length,
      video: assets.filter(a => a.mediaType === 'video').length,
      document: assets.filter(a => a.mediaType === 'document').length
    };

    return res.status(200).json({
      success: true,
      totalFiles: assets.length,
      totalBytes,
      totalMb,
      breakdown,
      assets
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Delete a media asset
// @route   DELETE /api/media/:id
const deleteMedia = async (req, res) => {
  try {
    const asset = await MediaAsset.findOne({ _id: req.params.id, uploader: req.user._id });
    if (!asset) {
      return res.status(404).json({ success: false, message: 'Media asset not found.' });
    }

    asset.isDeleted = true;
    await asset.save();

    return res.status(200).json({
      success: true,
      message: 'Media asset removed successfully.'
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get secure attachment with authorization verification
// @route   GET /api/media/attachment/:id
const getSecureAttachment = async (req, res) => {
  try {
    const asset = await MediaAsset.findById(req.params.id);
    if (!asset || asset.isDeleted) {
      return res.status(404).json({ success: false, message: 'Attachment not found.' });
    }

    const userId = req.user._id.toString();
    const isUploader = asset.uploader.toString() === userId;
    const isManagementOrAdmin = ['admin', 'management'].includes((req.user.role || '').toLowerCase());

    if (!isUploader && !isManagementOrAdmin) {
      // Security audit log for unauthorized access attempt
      const SecurityLog = require('../models/SecurityLog');
      await SecurityLog.create({
        action: 'UNAUTHORIZED_ATTACHMENT_ACCESS',
        user: req.user._id,
        details: `User ${userId} attempted unauthorized access to attachment ${asset._id}`,
        severity: 'high'
      }).catch(() => {});

      return res.status(403).json({
        success: false,
        message: '403 Forbidden: You do not have permission to view or download this private attachment.'
      });
    }

    return res.status(200).json({
      success: true,
      asset: {
        _id: asset._id,
        originalName: asset.originalName,
        mimeType: asset.mimeType,
        mediaType: asset.mediaType,
        fileSize: asset.fileSize,
        url: asset.url
      }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  uploadMedia,
  getMyStorageUsage,
  deleteMedia,
  getSecureAttachment,
  saveMediaBuffer
};

