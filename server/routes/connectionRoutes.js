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
  getNetworkSuggestions
} = require('../controllers/connectionController');

router.use(protect);

router.post('/request', sendConnectionRequest);
router.post('/request/:targetUserId', sendConnectionRequest);
router.post('/accept/:requestId', acceptConnectionRequest);
router.post('/reject/:requestId', rejectConnectionRequest);
router.post('/cancel/:requestId', cancelConnectionRequest);
router.delete('/:targetUserId', removeConnection);

router.get('/requests/incoming', getIncomingRequests);
router.get('/requests/outgoing', getOutgoingRequests);
router.get('/my', getMyConnections);
router.get('/mutual/:targetUserId', getMutualConnections);
router.get('/suggestions', getNetworkSuggestions);

module.exports = router;

