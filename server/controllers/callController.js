const CallRoom = require('../models/CallRoom');
const ChatGroup = require('../models/ChatGroup');
const User = require('../models/User');
const MessageRequest = require('../models/MessageRequest');
const jwt = require('jsonwebtoken');
const { getIO } = require('../socket');

const JWT_SECRET = process.env.JWT_SECRET || 'hive_college_secret_key_2026';

// Helper to generate short-lived call access token (5 minutes)
const generateCallAccessToken = (roomId, userId) => {
  return jwt.sign(
    {
      roomId: roomId.toString(),
      userId: userId.toString(),
      scope: 'call_access'
    },
    JWT_SECRET,
    { expiresIn: '5m' }
  );
};

// @desc    Initiate a 1-to-1 Audio/Video Call or Group Call Room
// @route   POST /api/calls/initiate
const initiateCall = async (req, res) => {
  try {
    const { conversationId, groupId, recipientId, roomType = 'group_video', title } = req.body;
    const userId = req.user._id;

    let targetGroup = null;
    let targetRecipientId = recipientId;

    // 1. Direct Message Call Authorization Check
    if (conversationId || recipientId) {
      let parts = conversationId ? conversationId.split('_') : [];
      if (parts.length === 2) {
        if (!parts.includes(userId.toString())) {
          return res.status(403).json({ success: false, message: 'Forbidden: You are not a participant in this conversation.' });
        }
        targetRecipientId = parts.find(id => id !== userId.toString());
      }

      if (targetRecipientId) {
        const recipientUser = await User.findById(targetRecipientId);
        if (!recipientUser) {
          return res.status(404).json({ success: false, message: 'Call recipient not found.' });
        }

        if (recipientUser.blockedUsers && recipientUser.blockedUsers.some(b => b.toString() === userId.toString())) {
          return res.status(403).json({ success: false, message: 'Unable to initiate call to this user.' });
        }
      }
    }

    // 2. Group Call Authorization Check (Strict Private Group Access Control)
    if (groupId) {
      targetGroup = await ChatGroup.findById(groupId);
      if (!targetGroup) {
        return res.status(404).json({ success: false, message: 'Target chat group not found.' });
      }

      const isMember = (targetGroup.members || []).some(m => m.toString() === userId.toString());
      const isCreator = targetGroup.createdBy && targetGroup.createdBy.toString() === userId.toString();
      const isAdminOrMgmt = ['admin', 'management'].includes((req.user.role || '').toLowerCase());

      if (!isMember && !isCreator && !isAdminOrMgmt) {
        return res.status(403).json({
          success: false,
          message: "Forbidden: You don't have permission to start or join a call in this group."
        });
      }
    }

    // Check for existing active/ringing call room
    let callRoom = null;
    if (groupId) {
      callRoom = await CallRoom.findOne({ groupId, status: { $in: ['active', 'ringing'] } });
    } else if (conversationId) {
      callRoom = await CallRoom.findOne({ conversationId, status: { $in: ['active', 'ringing'] } });
    }

    if (!callRoom) {
      callRoom = await CallRoom.create({
        conversationId: conversationId || '',
        groupId: groupId || null,
        communityId: targetGroup?.community || null,
        createdBy: userId,
        recipient: targetRecipientId || null,
        roomType: ['direct_audio', 'direct_video', 'group_audio', 'group_video'].includes(roomType) ? roomType : 'group_video',
        title: title || (targetGroup ? `${targetGroup.name} Call Room` : 'Direct Call'),
        status: groupId ? 'active' : 'ringing',
        maxParticipants: 10,
        participants: [
          {
            user: userId,
            name: req.user.fullName,
            avatar: req.user.avatarUrl,
            joinedAt: new Date(),
            isMuted: false,
            isCameraOff: false
          }
        ]
      });
    } else {
      const exists = callRoom.participants.some(p => p.user.toString() === userId.toString());
      if (!exists) {
        if (callRoom.participants.length >= callRoom.maxParticipants) {
          return res.status(400).json({ success: false, message: `Call room is full (Max ${callRoom.maxParticipants} participants).` });
        }
        callRoom.participants.push({
          user: userId,
          name: req.user.fullName,
          avatar: req.user.avatarUrl,
          joinedAt: new Date(),
          isMuted: false,
          isCameraOff: false
        });
        await callRoom.save();
      }
    }

    const io = getIO();
    if (io) {
      io.to(`call:${callRoom._id}`).emit('call:room-updated', callRoom);
      if (targetRecipientId) {
        io.to(`user:${targetRecipientId}`).emit('call:incoming', {
          callRoom,
          caller: {
            _id: req.user._id,
            fullName: req.user.fullName,
            avatarUrl: req.user.avatarUrl,
            role: req.user.role
          }
        });
      }
    }

    const callAccessToken = generateCallAccessToken(callRoom._id, userId);

    return res.status(200).json({
      success: true,
      callRoom,
      callAccessToken
    });
  } catch (error) {
    console.error('Initiate call error:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Accept an Incoming Call
// @route   POST /api/calls/:roomId/accept
const acceptCall = async (req, res) => {
  try {
    const { roomId } = req.params;
    const userId = req.user._id;

    const callRoom = await CallRoom.findById(roomId);
    if (!callRoom || (callRoom.status !== 'ringing' && callRoom.status !== 'active')) {
      return res.status(404).json({ success: false, message: 'Active call room not found or expired.' });
    }

    // Security check: DM participant or group member
    if (callRoom.conversationId) {
      const parts = callRoom.conversationId.split('_');
      if (parts.length === 2 && !parts.includes(userId.toString())) {
        return res.status(403).json({ success: false, message: 'Forbidden: You are not authorized to accept this call.' });
      }
    } else if (callRoom.groupId) {
      const group = await ChatGroup.findById(callRoom.groupId);
      const isMember = (group?.members || []).some(m => m.toString() === userId.toString());
      if (!isMember && req.user.role !== 'admin') {
        return res.status(403).json({ success: false, message: 'Forbidden: You are not a member of this group.' });
      }
    }

    callRoom.status = 'active';
    if (!callRoom.answeredAt) {
      callRoom.answeredAt = new Date();
    }

    const existingIndex = callRoom.participants.findIndex(p => p.user.toString() === userId.toString());
    if (existingIndex === -1) {
      callRoom.participants.push({
        user: userId,
        name: req.user.fullName,
        avatar: req.user.avatarUrl,
        joinedAt: new Date(),
        isMuted: false,
        isCameraOff: false
      });
    }

    await callRoom.save();

    const io = getIO();
    if (io) {
      io.to(`call:${callRoom._id}`).emit('call:accepted', { callRoom, acceptedBy: userId.toString() });
      io.to(`user:${callRoom.createdBy}`).emit('call:accepted', { callRoom, acceptedBy: userId.toString() });
    }

    const callAccessToken = generateCallAccessToken(callRoom._id, userId);

    return res.status(200).json({
      success: true,
      callRoom,
      callAccessToken
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Reject an Incoming Call
// @route   POST /api/calls/:roomId/reject
const rejectCall = async (req, res) => {
  try {
    const { roomId } = req.params;
    const userId = req.user._id;

    const callRoom = await CallRoom.findById(roomId);
    if (!callRoom) {
      return res.status(404).json({ success: false, message: 'Call room not found' });
    }

    if (callRoom.conversationId) {
      const parts = callRoom.conversationId.split('_');
      if (parts.length === 2 && !parts.includes(userId.toString())) {
        return res.status(403).json({ success: false, message: 'Forbidden: You are not authorized to reject this call.' });
      }
    }

    callRoom.status = 'rejected';
    callRoom.endedAt = new Date();
    await callRoom.save();

    const io = getIO();
    if (io) {
      io.to(`call:${callRoom._id}`).emit('call:rejected', { roomId, rejectedBy: userId.toString() });
      io.to(`user:${callRoom.createdBy}`).emit('call:rejected', { roomId, rejectedBy: userId.toString() });
    }

    return res.status(200).json({
      success: true,
      message: 'Call rejected.',
      callRoom
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Cancel Outgoing Call Before Answer
// @route   POST /api/calls/:roomId/cancel
const cancelCall = async (req, res) => {
  try {
    const { roomId } = req.params;
    const userId = req.user._id;

    const callRoom = await CallRoom.findById(roomId);
    if (!callRoom) {
      return res.status(404).json({ success: false, message: 'Call room not found' });
    }

    if (callRoom.createdBy.toString() !== userId.toString()) {
      return res.status(403).json({ success: false, message: 'Forbidden: Only the caller can cancel the call.' });
    }

    callRoom.status = 'cancelled';
    callRoom.endedAt = new Date();
    await callRoom.save();

    const io = getIO();
    if (io) {
      io.to(`call:${callRoom._id}`).emit('call:cancelled', { roomId });
      if (callRoom.recipient) {
        io.to(`user:${callRoom.recipient}`).emit('call:cancelled', { roomId });
      }
    }

    return res.status(200).json({
      success: true,
      message: 'Call cancelled.',
      callRoom
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Join an active Call Room with strict security check
// @route   POST /api/calls/:roomId/join
const joinCallRoom = async (req, res) => {
  try {
    const { roomId } = req.params;
    const userId = req.user._id;

    const callRoom = await CallRoom.findById(roomId);
    if (!callRoom || (callRoom.status !== 'active' && callRoom.status !== 'ringing')) {
      return res.status(404).json({ success: false, message: 'Active call room not found or has ended.' });
    }

    // MANDATORY SECURITY TEST: Verify user is a member of the group hosting the call
    if (callRoom.groupId) {
      const group = await ChatGroup.findById(callRoom.groupId);
      if (!group) {
        return res.status(404).json({ success: false, message: 'Associated chat group not found.' });
      }

      const isMember = (group.members || []).some(m => m.toString() === userId.toString());
      const isCreator = group.createdBy && group.createdBy.toString() === userId.toString();
      const isAdminOrMgmt = ['admin', 'management'].includes((req.user.role || '').toLowerCase());

      if (!isMember && !isCreator && !isAdminOrMgmt) {
        return res.status(403).json({
          success: false,
          message: "Forbidden: You don't have permission to join this call."
        });
      }
    } else if (callRoom.conversationId) {
      const parts = callRoom.conversationId.split('_');
      if (parts.length === 2 && !parts.includes(userId.toString())) {
        return res.status(403).json({
          success: false,
          message: "Forbidden: You are not a participant in this direct call."
        });
      }
    }

    if (callRoom.status === 'ringing' && callRoom.recipient && callRoom.recipient.toString() === userId.toString()) {
      callRoom.status = 'active';
      callRoom.answeredAt = new Date();
    }

    // Participant capacity check
    const existingIndex = callRoom.participants.findIndex(p => p.user.toString() === userId.toString());
    if (existingIndex === -1) {
      if (callRoom.participants.length >= callRoom.maxParticipants) {
        return res.status(400).json({ success: false, message: `Call room has reached maximum limit of ${callRoom.maxParticipants} participants.` });
      }
      callRoom.participants.push({
        user: userId,
        name: req.user.fullName,
        avatar: req.user.avatarUrl,
        joinedAt: new Date(),
        isMuted: false,
        isCameraOff: false
      });
      await callRoom.save();
    }

    const io = getIO();
    if (io) {
      io.to(`call:${callRoom._id}`).emit('call:user-joined', {
        userId: userId.toString(),
        name: req.user.fullName,
        avatar: req.user.avatarUrl,
        participants: callRoom.participants
      });
    }

    const callAccessToken = generateCallAccessToken(callRoom._id, userId);

    return res.status(200).json({
      success: true,
      callRoom,
      callAccessToken
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Call Room Status & Participants
// @route   GET /api/calls/:roomId
const getCallRoom = async (req, res) => {
  try {
    const { roomId } = req.params;
    const userId = req.user._id;

    const callRoom = await CallRoom.findById(roomId).populate('participants.user', 'fullName email avatarUrl role');
    if (!callRoom) {
      return res.status(404).json({ success: false, message: 'Call room not found' });
    }

    if (callRoom.groupId) {
      const group = await ChatGroup.findById(callRoom.groupId);
      if (group) {
        const isMember = (group.members || []).some(m => m.toString() === userId.toString());
        const isCreator = group.createdBy && group.createdBy.toString() === userId.toString();
        const isAdminOrMgmt = ['admin', 'management'].includes((req.user.role || '').toLowerCase());

        if (!isMember && !isCreator && !isAdminOrMgmt) {
          return res.status(403).json({
            success: false,
            message: "Forbidden: You don't have permission to view this call."
          });
        }
      }
    } else if (callRoom.conversationId) {
      const parts = callRoom.conversationId.split('_');
      if (parts.length === 2 && !parts.includes(userId.toString())) {
        return res.status(403).json({
          success: false,
          message: "Forbidden: You are not a participant in this conversation."
        });
      }
    }

    return res.status(200).json({
      success: true,
      callRoom
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Leave / End Call Room
// @route   POST /api/calls/:roomId/leave
const leaveCallRoom = async (req, res) => {
  try {
    const { roomId } = req.params;
    const userId = req.user._id;

    const callRoom = await CallRoom.findById(roomId);
    if (!callRoom) {
      return res.status(404).json({ success: false, message: 'Call room not found' });
    }

    callRoom.participants = callRoom.participants.filter(p => p.user.toString() !== userId.toString());

    if (callRoom.participants.length === 0 || callRoom.conversationId) {
      callRoom.status = 'ended';
      callRoom.endedAt = new Date();
      if (callRoom.startedAt) {
        const startTime = callRoom.answeredAt || callRoom.startedAt;
        callRoom.duration = Math.max(0, Math.round((callRoom.endedAt.getTime() - startTime.getTime()) / 1000));
      }
    }

    await callRoom.save();

    const io = getIO();
    if (io) {
      io.to(`call:${callRoom._id}`).emit('call:user-left', {
        userId: userId.toString(),
        participants: callRoom.participants,
        status: callRoom.status
      });
      io.to(`call:${callRoom._id}`).emit('call:peer-left', {
        peerId: userId.toString(),
        status: callRoom.status
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Left call room.',
      callRoom
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Call History for Current User
// @route   GET /api/calls/history
const getCallHistory = async (req, res) => {
  try {
    const userId = req.user._id;
    const history = await CallRoom.find({
      $or: [
        { createdBy: userId },
        { recipient: userId },
        { 'participants.user': userId }
      ]
    })
      .sort({ createdAt: -1 })
      .limit(50)
      .populate('createdBy', 'fullName avatarUrl role')
      .populate('recipient', 'fullName avatarUrl role')
      .populate('participants.user', 'fullName avatarUrl role');

    return res.status(200).json({
      success: true,
      count: history.length,
      history
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  initiateCall,
  acceptCall,
  rejectCall,
  cancelCall,
  joinCallRoom,
  getCallRoom,
  leaveCallRoom,
  getCallHistory,
  generateCallAccessToken
};
