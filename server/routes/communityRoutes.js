const express = require('express');
const router = express.Router();
const {
  getCommunities,
  getCommunityBySlug,
  getCommunityPosts,
  createCommunity,
  toggleJoinCommunity,
  approveJoinRequest,
  rejectJoinRequest,
  updateCommunitySettings
} = require('../controllers/communityController');
const { protect } = require('../middleware/authMiddleware');
const { assertCanCreateCommunity } = require('../middleware/safetyMiddleware');

router.get('/', protect, getCommunities);
router.post('/', protect, assertCanCreateCommunity, createCommunity);
router.get('/:idOrSlug', protect, getCommunityBySlug);
router.get('/:idOrSlug/posts', protect, getCommunityPosts);
router.post('/:id/join', protect, toggleJoinCommunity);
router.post('/:id/requests/:userId/approve', protect, approveJoinRequest);
router.post('/:id/requests/:userId/reject', protect, rejectJoinRequest);
router.put('/:id/settings', protect, updateCommunitySettings);

module.exports = router;
