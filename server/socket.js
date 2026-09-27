const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');

let io = null;

const socketMetrics = {
  totalConnections: 0,
  totalDisconnections: 0,
  totalErrors: 0,
  disconnectReasons: {}
};

const getSocketMetrics = () => ({
  ...socketMetrics,
  connectedSockets: io && io.sockets && io.sockets.sockets ? io.sockets.sockets.size : 0,
  activeRoomsCount: io && io.sockets && io.sockets.adapter && io.sockets.adapter.rooms ? io.sockets.adapter.rooms.size : 0
});

const initSocket = (httpServer) => {
  io = new Server(httpServer, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
      credentials: true
    },
    transports: ['websocket', 'polling']
  });

  // Socket Authentication Middleware
  io.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        socket.handshake.query?.token ||
        (socket.handshake.headers?.authorization
          ? socket.handshake.headers.authorization.split(' ')[1]
          : null);

      if (!token) {
        return next(new Error('Authentication token missing'));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET || 'hive_college_secret_key_2026');
      socket.userId = decoded.id || decoded._id;
      socket.user = decoded;

      // Trust & Safety: Check if user is suspended
      try {
        const UserSafetyState = require('./models/UserSafetyState');
        const safetyState = await UserSafetyState.findOne({ user: socket.userId });
        if (safetyState && safetyState.status === 'suspended') {
          if (!safetyState.suspendedUntil || new Date(safetyState.suspendedUntil) >= new Date()) {
            return next(new Error('Account is suspended: access denied'));
          }
        }
      } catch (safetyErr) {
        // If query error, continue safely
      }

      return next();
    } catch (err) {
      console.warn('Socket authentication error:', err.message);
      return next(new Error('Authentication failed: ' + err.message));
    }
  });

  const onlineUsers = new Map(); // userId -> count of sockets

  io.on('connection', (socket) => {
    socketMetrics.totalConnections++;
    const userId = socket.userId?.toString();
    const userRoom = `user:${userId}`;
    socket.join(userRoom);

    socket.on('error', (err) => {
      socketMetrics.totalErrors++;
      console.warn(`Socket error for user ${userId}:`, err?.message || err);
    });

    // Track online presence
    const currentCount = onlineUsers.get(userId) || 0;
    onlineUsers.set(userId, currentCount + 1);

    if (currentCount === 0) {
      io.emit('presence:update', { userId, status: 'online' });
      const User = require('./models/User');
      User.findByIdAndUpdate(userId, { isOnline: true }).catch(() => {});
    }

    console.log(`🔌 Socket connected: User ${userId} (Socket ID: ${socket.id}) -> Joined room ${userRoom}`);

    // Chat Room Join/Leave with Authorization Check
    socket.on('chat:join-room', async (rawRoom) => {
      const roomId = typeof rawRoom === 'object' && rawRoom !== null ? rawRoom.roomId : rawRoom;
      if (!roomId) return;
      try {
        if (roomId.startsWith('group:')) {
          const gId = roomId.replace('group:', '');
          const ChatGroup = require('./models/ChatGroup');
          const { isManagementUser, isOrgAdmin } = require('./middleware/roleMiddleware');

          const group = await ChatGroup.findById(gId);
          if (!group) {
            return socket.emit('chat:error', { success: false, message: 'Group not found.' });
          }

          const isMember = (group.members || []).some(m => m.toString() === userId.toString());
          const isCreator = group.createdBy && group.createdBy.toString() === userId.toString();
          const isMgmt = await isManagementUser(userId);
          let isOrgAdminUser = false;
          if (group.organization) {
            isOrgAdminUser = await isOrgAdmin(userId, group.organization);
          }
          const isPublicDeptGroup = group.privacy === 'public' && group.department && socket.user?.department && group.department.toLowerCase() === socket.user.department.toLowerCase();

          if (!isMember && !isCreator && !isMgmt && !isOrgAdminUser && !isPublicDeptGroup) {
            socket.emit('chat:error', { success: false, message: '403 Forbidden: You do not have permission to join this chat group.' });
            const SecurityLog = require('./models/SecurityLog');
            SecurityLog.create({
              action: 'UNAUTHORIZED_CHAT_ROOM_ACCESS',
              user: userId,
              details: `User ${userId} attempted unauthorized socket join for group ${gId}`,
              severity: 'medium'
            }).catch(() => {});
            return;
          }
        }
        if (roomId.startsWith('conversation:')) {
          const convId = roomId.replace('conversation:', '');
          const parts = convId.split('_');
          if (parts.length === 2 && !parts.includes(userId.toString())) {
            socket.emit('chat:error', { success: false, message: '403 Forbidden: You are not a participant in this direct message conversation.' });
            return;
          }
        }

        socket.join(roomId);
        console.log(`💬 Socket ${socket.id} joined chat room ${roomId}`);
      } catch (err) {
        console.warn('Socket chat:join-room error:', err.message);
      }
    });

    socket.on('chat:leave-room', (roomId) => {
      if (roomId) {
        socket.leave(roomId);
      }
    });

    // Real-Time Typing Indicators
    socket.on('chat:typing', ({ roomId, isTyping, userName }) => {
      if (roomId && socket.rooms.has(roomId)) {
        socket.to(roomId).emit('chat:user-typing', {
          userId,
          userName: userName || 'User',
          isTyping
        });
      }
    });

    // Real-Time Message Dispatch
    socket.on('chat:message-sent', async (data) => {
      if (data.roomId) {
        try {
          const UserSafetyState = require('./models/UserSafetyState');
          const safety = await UserSafetyState.findOne({ user: userId });
          if (safety && (safety.status === 'suspended' || safety.restrictions?.canMessage === false)) {
            return socket.emit('chat:error', {
              success: false,
              message: 'Your account is currently restricted from sending messages.',
              code: 'RESTRICTED_CANNOT_MESSAGE'
            });
          }
        } catch (e) {}

        socket.to(data.roomId).emit('chat:new-message', data.message);
      }
    });

    // Real-Time Message Reactions
    socket.on('chat:reaction', ({ roomId, messageId, reactions }) => {
      if (roomId) {
        io.to(roomId).emit('chat:reaction-updated', { messageId, reactions });
      }
    });

    // Real-Time Message Read State
    socket.on('chat:mark-read', ({ conversationId, messageId }) => {
      if (conversationId) {
        io.to(conversationId).emit('chat:message-read', { conversationId, messageId, readBy: userId });
      }
    });

    // WebRTC Call Room Signaling with Authorization Verification
    socket.on('call:join-room', async ({ roomId, callAccessToken }) => {
      if (!roomId) return;

      try {
        const CallRoom = require('./models/CallRoom');
        const ChatGroup = require('./models/ChatGroup');
        const SecurityLog = require('./models/SecurityLog');

        const callRoom = await CallRoom.findById(roomId);
        if (!callRoom || (callRoom.status !== 'active' && callRoom.status !== 'ringing')) {
          return socket.emit('call:error', { success: false, message: 'Call room active session not found.' });
        }

        // Verify group membership if call room belongs to a group
        if (callRoom.groupId) {
          const group = await ChatGroup.findById(callRoom.groupId);
          if (group) {
            const isMember = (group.members || []).some(m => m.toString() === userId.toString());
            const isCreator = group.createdBy && group.createdBy.toString() === userId.toString();
            const isAdminOrMgmt = ['admin', 'management'].includes((socket.user?.role || '').toLowerCase());

            if (!isMember && !isCreator && !isAdminOrMgmt) {
              socket.emit('call:error', { success: false, message: '403 Forbidden: You don\'t have permission to join this call.' });
              SecurityLog.create({
                action: 'UNAUTHORIZED_CALL_ROOM_ACCESS',
                user: userId,
                details: `User ${userId} attempted unauthorized socket call join for room ${roomId}`,
                severity: 'high'
              }).catch(() => {});
              return;
            }
          }
        } else if (callRoom.conversationId) {
          const parts = callRoom.conversationId.split('_');
          if (parts.length === 2 && !parts.includes(userId.toString())) {
            socket.emit('call:error', { success: false, message: '403 Forbidden: You are not a participant in this call.' });
            SecurityLog.create({
              action: 'UNAUTHORIZED_CALL_ROOM_ACCESS',
              user: userId,
              details: `User ${userId} attempted unauthorized socket DM call join for room ${roomId}`,
              severity: 'high'
            }).catch(() => {});
            return;
          }
        }

        const callRoomName = `call:${roomId}`;
        socket.join(callRoomName);
        console.log(`📞 User ${userId} verified and joined call room ${callRoomName}`);

        socket.to(callRoomName).emit('call:peer-joined', {
          peerId: userId,
          socketId: socket.id,
          user: socket.user
        });
      } catch (err) {
        console.error('Socket call:join-room authorization error:', err.message);
        socket.emit('call:error', { success: false, message: err.message });
      }
    });

    socket.on('call:leave-room', ({ roomId }) => {
      if (roomId) {
        const callRoomName = `call:${roomId}`;
        socket.leave(callRoomName);
        socket.to(callRoomName).emit('call:peer-left', {
          peerId: userId,
          socketId: socket.id
        });
      }
    });

    // WebRTC SDP Signal Exchange (Offer / Answer / ICE Candidates)
    socket.on('call:signal', ({ targetUserId, targetSocketId, signal, sdp, candidate, roomId }) => {
      const payload = {
        senderId: userId,
        senderSocketId: socket.id,
        signal: signal || sdp || candidate,
        sdp: sdp || (signal?.type ? signal : null),
        candidate: candidate || (signal?.candidate ? signal : null),
        roomId
      };
      if (targetSocketId) {
        io.to(targetSocketId).emit('call:signal', payload);
      } else if (targetUserId) {
        io.to(`user:${targetUserId}`).emit('call:signal', payload);
      } else if (roomId) {
        socket.to(`call:${roomId}`).emit('call:signal', payload);
      }
    });

    socket.on('webrtc:offer', ({ targetUserId, targetSocketId, offer, roomId }) => {
      const payload = { senderId: userId, senderSocketId: socket.id, offer, roomId };
      if (targetSocketId) io.to(targetSocketId).emit('webrtc:offer', payload);
      else if (targetUserId) io.to(`user:${targetUserId}`).emit('webrtc:offer', payload);
      else if (roomId) socket.to(`call:${roomId}`).emit('webrtc:offer', payload);
    });

    socket.on('webrtc:answer', ({ targetUserId, targetSocketId, answer, roomId }) => {
      const payload = { senderId: userId, senderSocketId: socket.id, answer, roomId };
      if (targetSocketId) io.to(targetSocketId).emit('webrtc:answer', payload);
      else if (targetUserId) io.to(`user:${targetUserId}`).emit('webrtc:answer', payload);
      else if (roomId) socket.to(`call:${roomId}`).emit('webrtc:answer', payload);
    });

    socket.on('webrtc:ice-candidate', ({ targetUserId, targetSocketId, candidate, roomId }) => {
      const payload = { senderId: userId, senderSocketId: socket.id, candidate, roomId };
      if (targetSocketId) io.to(targetSocketId).emit('webrtc:ice-candidate', payload);
      else if (targetUserId) io.to(`user:${targetUserId}`).emit('webrtc:ice-candidate', payload);
      else if (roomId) socket.to(`call:${roomId}`).emit('webrtc:ice-candidate', payload);
    });

    // WebRTC Media Controls (Mute / Camera Toggle Broadcast)
    socket.on('call:toggle-media', async ({ roomId, isMuted, isCameraOff }) => {
      if (roomId) {
        socket.to(`call:${roomId}`).emit('call:media-state-changed', {
          userId,
          isMuted,
          isCameraOff
        });

        // Persist media toggle state in CallRoom document
        try {
          const CallRoom = require('./models/CallRoom');
          await CallRoom.updateOne(
            { _id: roomId, 'participants.user': userId },
            {
              $set: {
                'participants.$.isMuted': !!isMuted,
                'participants.$.isCameraOff': !!isCameraOff
              }
            }
          );
        } catch (e) {}
      }
    });

    // Group Music Sync Broadcasting
    socket.on('music:sync-state', ({ groupId, musicState }) => {
      if (groupId) {
        io.to(`group:${groupId}`).emit('music:state-updated', musicState);
      }
    });

    // Voice Channel Participant Tracking
    socket.on('voice:join-channel', ({ channelId, groupId, user: userData }) => {
      if (!channelId) return;
      socket.join(`voice:${channelId}`);
      if (groupId) socket.join(`group:${groupId}`);

      if (!global.voiceChannelParticipants) {
        global.voiceChannelParticipants = new Map();
      }
      if (!global.voiceChannelParticipants.has(channelId)) {
        global.voiceChannelParticipants.set(channelId, new Map());
      }
      const channelMap = global.voiceChannelParticipants.get(channelId);
      channelMap.set(userId, {
        userId,
        socketId: socket.id,
        fullName: userData?.fullName || socket.user?.fullName || 'User',
        avatarUrl: userData?.avatarUrl || socket.user?.avatarUrl || '',
        role: userData?.role || socket.user?.role || 'student',
        isMuted: false,
        isDeafened: false
      });

      const participants = Array.from(channelMap.values());
      io.to(`voice:${channelId}`).emit('voice:participants-updated', { channelId, groupId, participants });
      if (groupId) {
        io.to(`group:${groupId}`).emit('voice:participants-updated', { channelId, groupId, participants });
      }
    });

    socket.on('voice:leave-channel', ({ channelId, groupId }) => {
      if (!channelId || !global.voiceChannelParticipants) return;
      const channelMap = global.voiceChannelParticipants.get(channelId);
      if (channelMap) {
        channelMap.delete(userId);
        socket.leave(`voice:${channelId}`);
        const participants = Array.from(channelMap.values());
        io.to(`voice:${channelId}`).emit('voice:participants-updated', { channelId, groupId, participants });
        if (groupId) {
          io.to(`group:${groupId}`).emit('voice:participants-updated', { channelId, groupId, participants });
        }
      }
    });

    socket.on('disconnect', (reason) => {
      // Clean up voice channel memberships
      if (global.voiceChannelParticipants) {
        for (const [chId, chMap] of global.voiceChannelParticipants.entries()) {
          if (chMap.has(userId)) {
            chMap.delete(userId);
            const participants = Array.from(chMap.values());
            io.to(`voice:${chId}`).emit('voice:participants-updated', { channelId: chId, participants });
          }
        }
      }

      const count = onlineUsers.get(userId) || 1;
      if (count <= 1) {
        onlineUsers.delete(userId);
        io.emit('presence:update', { userId, status: 'offline' });
        const User = require('./models/User');
        User.findByIdAndUpdate(userId, { isOnline: false, lastSeen: new Date() }).catch(() => {});
      } else {
        onlineUsers.set(userId, count - 1);
      }
      socketMetrics.totalDisconnections++;
      const safeReason = reason ? String(reason) : 'unknown';
      socketMetrics.disconnectReasons[safeReason] = (socketMetrics.disconnectReasons[safeReason] || 0) + 1;
      console.log(`🔌 Socket disconnected: User ${userId} (${reason})`);
    });

  });

  return io;
};

const getIO = () => {
  return io;
};

const sendNotificationToUser = (recipientId, notification) => {
  if (!io) return;
  if (!recipientId) return;

  const rId = typeof recipientId === 'object' ? recipientId.toString() : recipientId;
  const room = `user:${rId}`;
  
  console.log(`🔔 Emitting 'notification:new' to room ${room}`);
  io.to(room).emit('notification:new', notification);
};

const emitToUser = (userId, event, data) => {
  if (!io || !userId) return;
  const uId = typeof userId === 'object' ? userId.toString() : userId;
  const room = `user:${uId}`;
  
  io.to(room).emit(event, data);
};

const evictUserFromRoom = (userId, roomId) => {
  if (!io || !userId || !roomId) return;
  const uId = typeof userId === 'object' ? userId.toString() : userId;
  const userRoom = `user:${uId}`;

  const sockets = io.sockets.adapter.rooms.get(userRoom);
  if (sockets) {
    for (const socketId of sockets) {
      const socket = io.sockets.sockets.get(socketId);
      if (socket) {
        socket.leave(roomId);
        socket.emit('chat:left-room', { roomId, reason: 'access_revoked' });
      }
    }
  }
};

const evictUserFromAllRooms = (userId) => {
  if (!io || !userId) return;
  const uId = typeof userId === 'object' ? userId.toString() : userId;
  const userRoom = `user:${uId}`;

  const sockets = io.sockets.adapter.rooms.get(userRoom);
  if (sockets) {
    for (const socketId of sockets) {
      const socket = io.sockets.sockets.get(socketId);
      if (socket) {
        for (const r of socket.rooms) {
          if (r !== socket.id && r !== userRoom) {
            socket.leave(r);
          }
        }
        socket.emit('account:safety-updated', { status: 'suspended', message: 'Account access restricted by moderation.' });
        socket.disconnect(true);
      }
    }
  }
};

module.exports = {
  initSocket,
  getIO,
  getSocketMetrics,
  sendNotificationToUser,
  emitToUser,
  evictUserFromRoom,
  evictUserFromAllRooms
};
