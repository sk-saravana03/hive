const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const {
  sendConnectionRequest,
  acceptConnectionRequest,
  rejectConnectionRequest,
  cancelConnectionRequest,
  removeConnection,
  getIncomingRequests,
  getOutgoingRequests,
  getMyConnections,
  getMutualConnections,
  getNetworkSuggestions,
  getCircleCounts,
  getFollowers,
  getFollowing,
  getConnectionStatus
} = require('../controllers/connectionController');

router.use(protect);

router.post('/request', sendConnectionRequest);
router.post('/request/:targetUserId', sendConnectionRequest);
router.post('/requests', sendConnectionRequest);
router.post('/accept/:requestId', acceptConnectionRequest);
router.post('/reject/:requestId', rejectConnectionRequest);
router.post('/cancel/:requestId', cancelConnectionRequest);

// Disconnect / Remove Connection routes
router.delete('/:targetUserId', removeConnection);
router.post('/disconnect/:targetUserId', removeConnection);
router.delete('/disconnect/:targetUserId', removeConnection);

// Circle / Network counts & lists
router.get('/circle/counts', getCircleCounts);
router.get('/counts', getCircleCounts);
router.get('/followers', getFollowers);
router.get('/following', getFollowing);
router.get('/status/:targetUserId', getConnectionStatus);

router.get('/requests/incoming', getIncomingRequests);
router.get('/requests/outgoing', getOutgoingRequests);
router.get('/my', getMyConnections);
router.get('/mutual/:targetUserId', getMutualConnections);
router.get('/suggestions', getNetworkSuggestions);

module.exports = router;

