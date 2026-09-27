const express = require('express');
const router = express.Router();
const {
  initiateCall,
  acceptCall,
  rejectCall,
  cancelCall,
  joinCallRoom,
  getCallRoom,
  leaveCallRoom,
  getCallHistory
} = require('../controllers/callController');
const { protect } = require('../middleware/authMiddleware');

router.use(protect);

router.post('/initiate', initiateCall);
router.get('/history', getCallHistory);

router.post('/:roomId/accept', acceptCall);
router.post('/:roomId/reject', rejectCall);
router.post('/:roomId/cancel', cancelCall);
router.post('/:roomId/join', joinCallRoom);
router.get('/:roomId', getCallRoom);
router.post('/:roomId/leave', leaveCallRoom);

module.exports = router;
