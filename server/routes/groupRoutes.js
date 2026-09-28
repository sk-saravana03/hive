const express = require('express');
const router = express.Router();
const {
  createGroup,
  getUserGroups,
  getGroupById,
  updateGroup,
  deleteGroup,
  updateMusicState,
  addMembersToGroup,
  removeMemberFromGroup,
  getEligibleMembers,
  joinGroup,
  leaveGroup,
  getJoinRequests,
  approveJoinRequest,
  rejectJoinRequest
} = require('../controllers/groupController');
const { protect } = require('../middleware/authMiddleware');
const { requireGroupMembership } = require('../middleware/roleMiddleware');

router.use(protect);

router.post('/', createGroup);
router.get('/', getUserGroups);
router.get('/:id/eligible-members', getEligibleMembers);
router.get('/:id', requireGroupMembership(), getGroupById);
router.put('/:id', updateGroup);
router.delete('/:id', deleteGroup);
router.put('/:id/music', requireGroupMembership(), updateMusicState);

router.post('/:id/members', addMembersToGroup);
router.delete('/:id/members/:userId', removeMemberFromGroup);

router.post('/:id/join', joinGroup);
router.post('/:id/leave', leaveGroup);
router.get('/:id/join-requests', getJoinRequests);
router.post('/:id/join-requests/:userId/approve', approveJoinRequest);
router.post('/:id/join-requests/:userId/reject', rejectJoinRequest);

module.exports = router;
