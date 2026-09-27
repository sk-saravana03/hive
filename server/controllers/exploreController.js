const ExploreMedia = require('../models/ExploreMedia');
const mongoose = require('mongoose');

const isDbConnected = () => mongoose.connection.readyState === 1;

// @desc    Get Explore Media Grid
// @route   GET /api/explore
const getExploreMedia = async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({ success: false, message: 'Database connecting...' });
    }

    const { filter } = req.query;
    let query = {};

    if (filter === 'reels') {
      query.type = 'video';
    } else if (filter === 'photos') {
      query.type = 'image';
    }

    let items = await ExploreMedia.find(query).sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: items.length,
      items
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Add Comment to Explore Media
// @route   POST /api/explore/:id/comments
const addExploreComment = async (req, res) => {
  try {
    const { text } = req.body;
    if (!text || !text.trim()) {
      return res.status(400).json({ success: false, message: 'Comment text is required' });
    }

    const item = await ExploreMedia.findById(req.params.id);
    if (!item) {
      return res.status(404).json({ success: false, message: 'Media post not found' });
    }

    const comment = {
      user: req.user.fullName || 'Academic Member',
      text: text.trim(),
      createdAt: new Date()
    };

    item.comments.push(comment);
    await item.save();

    return res.status(201).json({
      success: true,
      comment
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  getExploreMedia,
  addExploreComment
};
