const express = require('express');
const router = express.Router();
const {
  unifiedSearch,
  getDiscoverySuggestions,
  getMentionSuggestions,
  getRecentSearches,
  addRecentSearch,
  clearRecentSearches
} = require('../controllers/searchController');
const { protect } = require('../middleware/authMiddleware');

router.get('/', protect, unifiedSearch);
router.get('/suggestions', protect, getDiscoverySuggestions);
router.get('/mentions', protect, getMentionSuggestions);
router.get('/recent', protect, getRecentSearches);
router.post('/recent', protect, addRecentSearch);
router.delete('/recent', protect, clearRecentSearches);

module.exports = router;
