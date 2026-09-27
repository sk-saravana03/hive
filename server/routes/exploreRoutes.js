const express = require('express');
const router = express.Router();
const {
  getExploreMedia,
  addExploreComment
} = require('../controllers/exploreController');
const { protect } = require('../middleware/authMiddleware');

router.get('/', protect, getExploreMedia);
router.post('/:id/comments', protect, addExploreComment);

module.exports = router;
