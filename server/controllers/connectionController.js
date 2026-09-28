const Connection = require('../models/Connection');
const Notification = require('../models/Notification');
const User = require('../models/User');
const OrganizationMembership = require('../models/OrganizationMembership');
const { createAppNotification } = require('../services/notificationService');
const { emitToUser } = require('../socket');
const mongoose = require('mongoose');

const isDbConnected = () => mongoose.connection.readyState === 1;

// Helper to construct deterministic relationship key
const getRelationshipKey = (userAId, userBId) => {
  const ids = [userAId.toString(), userBId.toString()].sort();
  return `${ids[0]}_${ids[1]}`;
};

// Helper to check if two users have an active block between them
const isBlockedPair = async (userAId, userBId) => {
  if (!userAId || !userBId) return false;
  const userA = await User.findById(userAId).select('blockedUsers');
  if (userA?.blockedUsers?.some(id => id.toString() === userBId.toString())) return true;

  const userB = await User.findById(userBId).select('blockedUsers');
  if (userB?.blockedUsers?.some(id => id.toString() === userAId.toString())) return true;

  return false;
};

// Helper to recalculate user connectionsCount
const syncUserConnectionCount = async (userId) => {
  try {
    const count = await Connection.countDocuments({
      $or: [{ requester: userId }, { recipient: userId }],
      status: 'accepted'
    });
    await User.findByIdAndUpdate(userId, { connectionsCount: count });
    return count;
  } catch (err) {
    console.warn('Error syncing connection count:', err.message);
    return 0;
  }
};

// @desc    Send Connection Request
// @route   POST /api/connections/request/:targetUserId
const sendConnectionRequest = async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({ success: false, message: 'Database connecting...' });
    }

    const currentUserId = req.user._id;
    const targetUserId = req.params.targetUserId || req.body.targetUserId;

    if (!targetUserId) {
      return res.status(400).json({ success: false, message: 'Target user ID is required.' });
    }

    if (currentUserId.toString() === targetUserId.toString()) {
      return res.status(400).json({ success: false, message: 'Cannot send connection request to yourself.' });
    }

    const targetUser = await User.findById(targetUserId);
    if (!targetUser || targetUser.isActive === false) {
      return res.status(404).json({ success: false, message: 'Target user not found or account inactive.' });
    }

    // Bidirectional Block Check
    const blocked = await isBlockedPair(currentUserId, targetUserId);
    if (blocked) {
      return res.status(403).json({ success: false, message: 'Cannot connect with this user.' });
    }

    // Connection Permissions Privacy Check
    const connPerm = targetUser.privacySettings?.connectionPermissions || 'everyone';
    if (connPerm === 'none') {
      return res.status(403).json({ success: false, message: 'This user is not accepting new connections.' });
    }

    if (connPerm === 'department_only') {
      const sameDept = req.user.department && targetUser.department &&
        req.user.department.toLowerCase().trim() === targetUser.department.toLowerCase().trim();
      if (!sameDept) {
        return res.status(403).json({ success: false, message: `This user only accepts connections from the ${targetUser.department} department.` });
      }
    }

    const relKey = getRelationshipKey(currentUserId, targetUserId);
    let connection = await Connection.findOne({ relationshipKey: relKey });

    if (connection) {
      if (connection.status === 'accepted') {
        return res.status(400).json({ success: false, message: 'You are already connected with this user.' });
      }
      if (connection.status === 'pending') {
        if (connection.requester.toString() === currentUserId.toString()) {
          return res.status(400).json({ success: false, message: 'A connection request has already been sent.' });
        } else {
          return res.status(400).json({ success: false, message: 'This user has already sent you a connection request. Please respond to it.' });
        }
      }
      // Re-activate previously rejected/cancelled/removed connection
      connection.requester = currentUserId;
      connection.recipient = targetUserId;
      connection.status = 'pending';
      connection.requestedAt = new Date();
      connection.respondedAt = null;
      await connection.save();
    } else {
      connection = new Connection({
        requester: currentUserId,
        recipient: targetUserId,
        status: 'pending',
        relationshipKey: relKey
      });
      await connection.save();
    }

    // Send Notification
    try {
      const notifDoc = await createAppNotification({
        recipient: targetUserId,
        sender: currentUserId,
        type: 'CONNECTION_REQUEST',
        title: '🤝 Connection Request',
        content: `${req.user.fullName} wants to connect with you (connection request).`,
        link: `/profile/${currentUserId}`,
        entityType: 'connection',
        entityId: connection._id.toString(),
        status: 'pending',
        eventKey: `connection_request_${relKey}`
      });
      console.log(`[Connection] Notification created for User ${targetUserId}: id=${notifDoc?._id}`);
    } catch (notifErr) {
      console.warn('Connection request notification error:', notifErr.message);
    }

    // Real-time socket events
    try {
      emitToUser(targetUserId, 'connection:request', { connection, requester: req.user });
      emitToUser(targetUserId, 'connection:update', { connectionStatus: 'pending_incoming', connectionId: connection._id, user: req.user, targetUserId: currentUserId });
      emitToUser(currentUserId, 'connection:update', { connectionStatus: 'pending_outgoing', connectionId: connection._id, targetUserId });
    } catch (sockErr) {
      console.warn('Connection socket emit error:', sockErr.message);
    }

    return res.status(201).json({
      success: true,
      message: 'Connection request sent successfully.',
      connection
    });
  } catch (error) {
    console.error('Error sending connection request:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Accept Connection Request
// @route   POST /api/connections/accept/:requestId
const acceptConnectionRequest = async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({ success: false, message: 'Database connecting...' });
    }

    const { requestId } = req.params;
    const currentUserId = req.user._id;

    let connection = await Connection.findById(requestId);
    if (!connection && mongoose.Types.ObjectId.isValid(requestId)) {
      // Check if requestId was a Notification ID
      const notif = await Notification.findById(requestId);
      if (notif && notif.entityType === 'connection' && notif.entityId) {
        connection = await Connection.findById(notif.entityId);
      }
      if (!connection) {
        const relKey = getRelationshipKey(currentUserId, requestId);
        connection = await Connection.findOne({ relationshipKey: relKey });
      }
    }

    if (!connection || connection.recipient.toString() !== currentUserId.toString()) {
      return res.status(403).json({ success: false, message: 'Connection request not found or access denied.' });
    }

    if (connection.status !== 'pending') {
      return res.status(400).json({ success: false, message: `Cannot accept connection request with status '${connection.status}'.` });
    }

    connection.status = 'accepted';
    connection.respondedAt = new Date();
    await connection.save();

    // Recalculate connectionsCount for both users
    const userACount = await syncUserConnectionCount(connection.requester);
    const userBCount = await syncUserConnectionCount(connection.recipient);

    // Sync followers/following arrays for mutual following
    await User.findByIdAndUpdate(connection.requester, { $addToSet: { following: connection.recipient, followers: connection.recipient } });
    await User.findByIdAndUpdate(connection.recipient, { $addToSet: { following: connection.requester, followers: connection.requester } });

    // Fetch requester for updated notification text
    const requesterUser = await User.findById(connection.requester).select('fullName avatarUrl department role');
    const requesterName = requesterUser?.fullName || 'user';

    // Update recipient's notification status in database
    try {
      await Notification.updateMany(
        {
          recipient: currentUserId,
          $or: [
            { entityId: connection._id.toString() },
            { sender: connection.requester, type: { $in: ['CONNECTION_REQUEST', 'connection_request', 'FOLLOW', 'connection'] } }
          ]
        },
        {
          $set: {
            status: 'accepted',
            isRead: true,
            readAt: new Date(),
            title: '🤝 Connection Accepted',
            content: `You are now connected with ${requesterName}.`
          }
        }
      );

      const updatedNotif = await Notification.findOne({
        recipient: currentUserId,
        $or: [
          { entityId: connection._id.toString() },
          { sender: connection.requester }
        ]
      }).populate('sender', 'fullName role avatarUrl department email');

      if (updatedNotif) {
        emitToUser(currentUserId, 'notification:updated', updatedNotif);
      }
      const unreadB = await Notification.countDocuments({ recipient: currentUserId, isRead: false });
      emitToUser(currentUserId, 'notification:unread-count', { count: unreadB });
    } catch (notifUpdErr) {
      console.warn('Recipient notification update error:', notifUpdErr.message);
    }

    // Send Notification to original requester
    try {
      await createAppNotification({
        recipient: connection.requester,
        sender: currentUserId,
        type: 'CONNECTION_ACCEPTED',
        title: '🤝 Connection Accepted',
        content: `${req.user.fullName} accepted your connection request.`,
        link: `/profile/${currentUserId}`,
        entityType: 'connection',
        entityId: connection._id.toString(),
        status: 'accepted'
      });
    } catch (notifErr) {
      console.warn('Connection acceptance notification error:', notifErr.message);
    }

    // Real-time socket events
    try {
      emitToUser(connection.requester, 'connection:accepted', { connection, responder: req.user });
      emitToUser(connection.recipient, 'connection:accepted', { connection, responder: req.user });
      emitToUser(connection.requester, 'connection:update', { connectionStatus: 'connected', connectionId: connection._id, user: req.user, targetUserId: currentUserId });
      emitToUser(connection.recipient, 'connection:update', { connectionStatus: 'connected', connectionId: connection._id, targetUserId: connection.requester });
    } catch (sockErr) {
      console.warn('Connection accept socket emit error:', sockErr.message);
    }

    return res.status(200).json({
      success: true,
      message: 'Connection request accepted.',
      connection,
      connectionsCount: userBCount
    });
  } catch (error) {
    console.error('Error accepting connection request:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Reject Connection Request
// @route   POST /api/connections/reject/:requestId
const rejectConnectionRequest = async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({ success: false, message: 'Database connecting...' });
    }

    const { requestId } = req.params;
    const currentUserId = req.user._id;

    let connection = await Connection.findById(requestId);
    if (!connection && mongoose.Types.ObjectId.isValid(requestId)) {
      const notif = await Notification.findById(requestId);
      if (notif && notif.entityType === 'connection' && notif.entityId) {
        connection = await Connection.findById(notif.entityId);
      }
      if (!connection) {
        const relKey = getRelationshipKey(currentUserId, requestId);
        connection = await Connection.findOne({ relationshipKey: relKey });
      }
    }

    if (!connection || connection.recipient.toString() !== currentUserId.toString()) {
      return res.status(403).json({ success: false, message: 'Connection request not found or access denied.' });
    }

    connection.status = 'rejected';
    connection.respondedAt = new Date();
    await connection.save();

    // Update recipient's notification status in database
    try {
      await Notification.updateMany(
        {
          recipient: currentUserId,
          $or: [
            { entityId: connection._id.toString() },
            { sender: connection.requester, type: { $in: ['CONNECTION_REQUEST', 'connection_request', 'FOLLOW', 'connection'] } }
          ]
        },
        {
          $set: {
            status: 'rejected',
            isRead: true,
            readAt: new Date(),
            title: 'Connection Request Declined',
            content: 'Connection request declined.'
          }
        }
      );

      const updatedNotif = await Notification.findOne({
        recipient: currentUserId,
        $or: [
          { entityId: connection._id.toString() },
          { sender: connection.requester }
        ]
      }).populate('sender', 'fullName role avatarUrl department email');

      if (updatedNotif) {
        emitToUser(currentUserId, 'notification:updated', updatedNotif);
      }
      const unreadB = await Notification.countDocuments({ recipient: currentUserId, isRead: false });
      emitToUser(currentUserId, 'notification:unread-count', { count: unreadB });
    } catch (notifUpdErr) {
      console.warn('Recipient notification update error:', notifUpdErr.message);
    }

    // Real-time socket events
    try {
      emitToUser(connection.requester, 'connection:rejected', { connection, responder: req.user });
      emitToUser(connection.requester, 'connection:update', { connectionStatus: 'not_connected', connectionId: connection._id, user: req.user, targetUserId: currentUserId });
      emitToUser(connection.recipient, 'connection:update', { connectionStatus: 'not_connected', connectionId: connection._id, targetUserId: connection.requester });
    } catch (sockErr) {
      console.warn('Connection reject socket emit error:', sockErr.message);
    }

    return res.status(200).json({
      success: true,
      message: 'Connection request declined.',
      connection
    });
  } catch (error) {
    console.error('Error rejecting connection request:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Cancel Connection Request (Sender)
// @route   POST /api/connections/cancel/:requestId
const cancelConnectionRequest = async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({ success: false, message: 'Database connecting...' });
    }

    const { requestId } = req.params;
    const currentUserId = req.user._id;

    let connection = await Connection.findById(requestId);
    if (!connection && mongoose.Types.ObjectId.isValid(requestId)) {
      const relKey = getRelationshipKey(currentUserId, requestId);
      connection = await Connection.findOne({ relationshipKey: relKey });
    }

    if (!connection || connection.requester.toString() !== currentUserId.toString()) {
      return res.status(403).json({ success: false, message: 'Connection request not found or access denied.' });
    }

    if (connection.status !== 'pending') {
      return res.status(400).json({ success: false, message: 'Only pending connection requests can be cancelled.' });
    }

    connection.status = 'cancelled';
    await connection.save();

    // Real-time socket events
    try {
      emitToUser(connection.recipient, 'connection:cancelled', { connection, requester: req.user });
      emitToUser(connection.requester, 'connection:update', { connectionStatus: 'not_connected', connectionId: connection._id, targetUserId: connection.recipient });
      emitToUser(connection.recipient, 'connection:update', { connectionStatus: 'not_connected', connectionId: connection._id, targetUserId: connection.requester });
    } catch (sockErr) {
      console.warn('Connection cancel socket emit error:', sockErr.message);
    }

    return res.status(200).json({
      success: true,
      message: 'Connection request cancelled.',
      connection
    });
  } catch (error) {
    console.error('Error cancelling connection request:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Remove Connection
// @route   DELETE /api/connections/:targetUserId
// @route   POST /api/connections/disconnect/:targetUserId
const removeConnection = async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({ success: false, message: 'Database connecting...' });
    }

    const targetIdOrConnectionId = req.params.targetUserId || req.body?.targetUserId || req.body?.connectionId;
    const currentUserId = req.user._id;

    let connection = null;
    let peerUserId = null;

    if (mongoose.Types.ObjectId.isValid(targetIdOrConnectionId)) {
      const relKey = getRelationshipKey(currentUserId, targetIdOrConnectionId);
      connection = await Connection.findOne({ relationshipKey: relKey, status: 'accepted' });
      if (connection) {
        peerUserId = targetIdOrConnectionId;
      } else {
        connection = await Connection.findOne({
          _id: targetIdOrConnectionId,
          status: 'accepted',
          $or: [{ requester: currentUserId }, { recipient: currentUserId }]
        });
        if (connection) {
          peerUserId = connection.requester.toString() === currentUserId.toString()
            ? connection.recipient
            : connection.requester;
        }
      }
    }

    if (!connection) {
      return res.status(404).json({ success: false, message: 'Active connection not found.' });
    }

    connection.status = 'removed';
    await connection.save();

    // Recalculate connection counts
    const countA = await syncUserConnectionCount(currentUserId);
    const countB = await syncUserConnectionCount(peerUserId);

    // Independent manual follow check:
    // If User A was manually following User B before the connection, keep User A following User B.
    // If User B was manually following User A before the connection, keep User B following User A.
    // Connection-created follows are removed.
    const userA = await User.findById(currentUserId);
    const userB = await User.findById(peerUserId);

    if (userA && userB) {
      const aFollowedBManually = (userA.manualFollowing || []).some(id => id.toString() === peerUserId.toString());
      const bFollowedAManually = (userB.manualFollowing || []).some(id => id.toString() === currentUserId.toString());

      // If A did NOT manually follow B, remove B from A's following and A from B's followers
      if (!aFollowedBManually) {
        userA.following = (userA.following || []).filter(id => id.toString() !== peerUserId.toString());
        userB.followers = (userB.followers || []).filter(id => id.toString() !== currentUserId.toString());
      }

      // If B did NOT manually follow A, remove A from B's following and B from A's followers
      if (!bFollowedAManually) {
        userB.following = (userB.following || []).filter(id => id.toString() !== currentUserId.toString());
        userA.followers = (userA.followers || []).filter(id => id.toString() !== peerUserId.toString());
      }

      await userA.save();
      await userB.save();
    }

    // Real-time socket events
    try {
      const followersA = userA ? (userA.followers || []).length : 0;
      const followingA = userA ? (userA.following || []).length : 0;
      const followersB = userB ? (userB.followers || []).length : 0;
      const followingB = userB ? (userB.following || []).length : 0;

      emitToUser(peerUserId, 'connection:removed', {
        by: currentUserId,
        targetUserId: currentUserId,
        peerUserId: currentUserId,
        connectionStatus: 'not_connected',
        followersCount: followersB,
        followingCount: followingB,
        connectionsCount: countB
      });
      emitToUser(peerUserId, 'connection:update', {
        connectionStatus: 'not_connected',
        targetUserId: currentUserId,
        peerUserId: currentUserId,
        followersCount: followersB,
        followingCount: followingB,
        connectionsCount: countB
      });
      emitToUser(currentUserId, 'connection:update', {
        connectionStatus: 'not_connected',
        targetUserId: peerUserId,
        peerUserId: peerUserId,
        followersCount: followersA,
        followingCount: followingA,
        connectionsCount: countA
      });
      emitToUser(peerUserId, 'user:follow-updated', {
        followerId: currentUserId,
        followersCount: followersB,
        followingCount: followingB
      });
      emitToUser(currentUserId, 'user:follow-updated', {
        targetUserId: peerUserId,
        followersCount: followersA,
        followingCount: followingA
      });
    } catch (sockErr) {
      console.warn('Connection remove socket emit error:', sockErr.message);
    }

    return res.status(200).json({
      success: true,
      message: 'Connection removed.',
      connectionsCount: countA
    });
  } catch (error) {
    console.error('Error removing connection:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Incoming Connection Requests
// @route   GET /api/connections/requests/incoming
const getIncomingRequests = async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({ success: false, message: 'Database connecting...' });
    }

    const requests = await Connection.find({
      recipient: req.user._id,
      status: 'pending'
    })
      .populate('requester', 'fullName handle email avatarUrl role department rollNo titleOrDesignation bio')
      .sort({ requestedAt: -1 });

    return res.status(200).json({
      success: true,
      count: requests.length,
      requests
    });
  } catch (error) {
    console.error('Error fetching incoming requests:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Outgoing Sent Requests
// @route   GET /api/connections/requests/outgoing
const getOutgoingRequests = async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({ success: false, message: 'Database connecting...' });
    }

    const requests = await Connection.find({
      requester: req.user._id,
      status: 'pending'
    })
      .populate('recipient', 'fullName handle email avatarUrl role department rollNo titleOrDesignation bio')
      .sort({ requestedAt: -1 });

    return res.status(200).json({
      success: true,
      count: requests.length,
      requests
    });
  } catch (error) {
    console.error('Error fetching outgoing requests:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get My Accepted Connections (Paginated)
// @route   GET /api/connections/my
const getMyConnections = async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({ success: false, message: 'Database connecting...' });
    }

    const { page = 1, limit = 20, search } = req.query;
    const currentUserId = req.user._id;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, Math.min(50, parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * limitNum;

    const connDocs = await Connection.find({
      $or: [{ requester: currentUserId }, { recipient: currentUserId }],
      status: 'accepted'
    })
      .populate('requester', 'fullName handle email avatarUrl role department rollNo titleOrDesignation bio skills')
      .populate('recipient', 'fullName handle email avatarUrl role department rollNo titleOrDesignation bio skills')
      .sort({ updatedAt: -1 });

    let connectedUsers = connDocs.map(c => {
      const isReq = c.requester._id.toString() === currentUserId.toString();
      return isReq ? c.recipient : c.requester;
    }).filter(Boolean);

    if (search && search.trim()) {
      const term = search.trim().toLowerCase();
      connectedUsers = connectedUsers.filter(u =>
        (u.fullName || '').toLowerCase().includes(term) ||
        (u.department || '').toLowerCase().includes(term) ||
        (u.role || '').toLowerCase().includes(term)
      );
    }

    const total = connectedUsers.length;
    const paginated = connectedUsers.slice(skip, skip + limitNum);

    return res.status(200).json({
      success: true,
      count: paginated.length,
      total,
      page: pageNum,
      pages: Math.ceil(total / limitNum),
      connections: paginated
    });
  } catch (error) {
    console.error('Error fetching user connections:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Mutual Connections
// @route   GET /api/connections/mutual/:targetUserId
const getMutualConnections = async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({ success: false, message: 'Database connecting...' });
    }

    const currentUserId = req.user._id;
    const { targetUserId } = req.params;

    // Blocking check
    const blocked = await isBlockedPair(currentUserId, targetUserId);
    if (blocked) {
      return res.status(200).json({ success: true, count: 0, mutualConnections: [] });
    }

    // Get My Connection IDs
    const myConns = await Connection.find({
      $or: [{ requester: currentUserId }, { recipient: currentUserId }],
      status: 'accepted'
    });
    const myUserIds = new Set(
      myConns.map(c => c.requester.toString() === currentUserId.toString() ? c.recipient.toString() : c.requester.toString())
    );

    // Get Target Connection IDs
    const targetConns = await Connection.find({
      $or: [{ requester: targetUserId }, { recipient: targetUserId }],
      status: 'accepted'
    });
    const targetUserIds = new Set(
      targetConns.map(c => c.requester.toString() === targetUserId.toString() ? c.recipient.toString() : c.requester.toString())
    );

    // Compute Intersection
    const mutualIds = Array.from(myUserIds).filter(id => targetUserIds.has(id));

    const mutualUsers = await User.find({ _id: { $in: mutualIds } })
      .select('fullName handle email avatarUrl role department titleOrDesignation');

    return res.status(200).json({
      success: true,
      count: mutualUsers.length,
      mutualConnections: mutualUsers
    });
  } catch (error) {
    console.error('Error fetching mutual connections:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get People Suggestions (Networking Discovery)
// @route   GET /api/connections/suggestions
const getNetworkSuggestions = async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({ success: false, message: 'Database connecting...' });
    }

    const currentUserId = req.user._id;
    const currentUser = await User.findById(currentUserId).select('department blockedUsers skills interests role');

    const myBlocked = (currentUser?.blockedUsers || []).map(id => id.toString());
    const usersWhoBlockedMe = await User.find({ blockedUsers: currentUserId }).select('_id');
    const blockedMe = usersWhoBlockedMe.map(u => u._id.toString());
    const allBlocked = Array.from(new Set([...myBlocked, ...blockedMe, currentUserId.toString()]));

    // Existing Connections & Pending Requests
    const existingConns = await Connection.find({
      $or: [{ requester: currentUserId }, { recipient: currentUserId }],
      status: { $in: ['accepted', 'pending'] }
    });

    const excludedUserIds = new Set(allBlocked);
    existingConns.forEach(c => {
      excludedUserIds.add(c.requester.toString());
      excludedUserIds.add(c.recipient.toString());
    });

    // Query Candidates
    const candidates = await User.find({
      _id: { $nin: Array.from(excludedUserIds) },
      isActive: true,
      'privacySettings.searchVisibility': { $ne: false }
    })
      .select('fullName handle email avatarUrl role department skills interests currentStatus titleOrDesignation')
      .limit(30);

    // Score Candidates by shared department / skills / role
    const scoredCandidates = candidates.map(c => {
      let score = 0;
      let reason = 'Suggested Member';

      if (c.department && currentUser.department && c.department.toLowerCase().trim() === currentUser.department.toLowerCase().trim()) {
        score += 50;
        reason = `Same Department (${c.department})`;
      }

      if (c.role === 'alumni') {
        score += 30;
        reason = 'Alumni Professional';
      }

      const sharedSkills = (c.skills || []).filter(s => (currentUser.skills || []).includes(s));
      if (sharedSkills.length > 0) {
        score += sharedSkills.length * 10;
        reason = `Shared Skill: ${sharedSkills[0]}`;
      }

      return {
        ...c.toObject(),
        score,
        suggestionReason: reason
      };
    }).sort((a, b) => b.score - a.score);

    return res.status(200).json({
      success: true,
      count: scoredCandidates.length,
      suggestions: scoredCandidates
    });
  } catch (error) {
    console.error('Error fetching network suggestions:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Circle / Network Counts
// @route   GET /api/connections/circle/counts
// @route   GET /api/connections/counts
const getCircleCounts = async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({ success: false, message: 'Database connecting...' });
    }

    const currentUserId = req.user._id;
    const user = await User.findById(currentUserId).select('followers following');

    const connectionsCount = await Connection.countDocuments({
      $or: [{ requester: currentUserId }, { recipient: currentUserId }],
      status: 'accepted'
    });

    const requestsCount = await Connection.countDocuments({
      recipient: currentUserId,
      status: 'pending'
    });

    const followersCount = (user?.followers || []).length;
    const followingCount = (user?.following || []).length;

    return res.status(200).json({
      success: true,
      counts: {
        connections: connectionsCount,
        followers: followersCount,
        following: followingCount,
        requests: requestsCount
      }
    });
  } catch (error) {
    console.error('Error fetching circle counts:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Circle Followers List
// @route   GET /api/connections/followers
const getFollowers = async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({ success: false, message: 'Database connecting...' });
    }

    const currentUserId = req.user._id;
    const user = await User.findById(currentUserId).populate({
      path: 'followers',
      select: 'fullName handle email avatarUrl role department rollNo titleOrDesignation bio'
    });

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const followers = user.followers || [];
    const followerIds = followers.map(f => f._id);

    // Fetch active connections and pending requests
    const conns = await Connection.find({
      $or: [
        { requester: currentUserId, recipient: { $in: followerIds } },
        { recipient: currentUserId, requester: { $in: followerIds } }
      ]
    });

    const connMap = new Map();
    conns.forEach(c => {
      const otherId = c.requester.toString() === currentUserId.toString()
        ? c.recipient.toString()
        : c.requester.toString();
      connMap.set(otherId, c);
    });

    const followingSet = new Set((user.following || []).map(id => id.toString()));

    const list = followers.map(f => {
      const fObj = f.toObject ? f.toObject() : f;
      const c = connMap.get(f._id.toString());
      let connectionStatus = 'not_connected';
      let connectionId = null;

      if (c) {
        connectionId = c._id;
        if (c.status === 'accepted') connectionStatus = 'connected';
        else if (c.status === 'pending') {
          connectionStatus = c.requester.toString() === currentUserId.toString()
            ? 'pending_sent'
            : 'pending_received';
        } else if (c.status === 'rejected') {
          connectionStatus = 'rejected';
        }
      }

      return {
        ...fObj,
        isFollowing: followingSet.has(f._id.toString()),
        connectionStatus,
        connectionId,
        isConnected: connectionStatus === 'connected'
      };
    });

    return res.status(200).json({
      success: true,
      count: list.length,
      followers: list
    });
  } catch (error) {
    console.error('Error fetching followers:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Circle Following List
// @route   GET /api/connections/following
const getFollowing = async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({ success: false, message: 'Database connecting...' });
    }

    const currentUserId = req.user._id;
    const user = await User.findById(currentUserId).populate({
      path: 'following',
      select: 'fullName handle email avatarUrl role department rollNo titleOrDesignation bio'
    });

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const following = user.following || [];
    const followingIds = following.map(f => f._id);

    const conns = await Connection.find({
      $or: [
        { requester: currentUserId, recipient: { $in: followingIds } },
        { recipient: currentUserId, requester: { $in: followingIds } }
      ]
    });

    const connMap = new Map();
    conns.forEach(c => {
      const otherId = c.requester.toString() === currentUserId.toString()
        ? c.recipient.toString()
        : c.requester.toString();
      connMap.set(otherId, c);
    });

    const list = following.map(f => {
      const fObj = f.toObject ? f.toObject() : f;
      const c = connMap.get(f._id.toString());
      let connectionStatus = 'not_connected';
      let connectionId = null;

      if (c) {
        connectionId = c._id;
        if (c.status === 'accepted') connectionStatus = 'connected';
        else if (c.status === 'pending') {
          connectionStatus = c.requester.toString() === currentUserId.toString()
            ? 'pending_sent'
            : 'pending_received';
        } else if (c.status === 'rejected') {
          connectionStatus = 'rejected';
        }
      }

      return {
        ...fObj,
        isFollowing: true,
        connectionStatus,
        connectionId,
        isConnected: connectionStatus === 'connected'
      };
    });

    return res.status(200).json({
      success: true,
      count: list.length,
      following: list
    });
  } catch (error) {
    console.error('Error fetching following list:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Detailed Relationship Status between authenticated user and target user
// @route   GET /api/connections/status/:targetUserId
const getConnectionStatus = async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({ success: false, message: 'Database connecting...' });
    }

    const currentUserId = req.user._id;
    const { targetUserId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(targetUserId)) {
      return res.status(400).json({ success: false, message: 'Invalid target user ID' });
    }

    const relKey = getRelationshipKey(currentUserId, targetUserId);
    const conn = await Connection.findOne({ relationshipKey: relKey });

    let connectionStatus = 'not_connected';
    let connectionId = null;

    if (conn) {
      connectionId = conn._id;
      if (conn.status === 'accepted') {
        connectionStatus = 'connected';
      } else if (conn.status === 'pending') {
        connectionStatus = conn.requester.toString() === currentUserId.toString()
          ? 'pending_sent'
          : 'pending_received';
      } else if (conn.status === 'rejected') {
        connectionStatus = 'rejected';
      }
    }

    const targetUser = await User.findById(targetUserId).select('followers following fullName');
    const isFollowing = (targetUser?.followers || []).some(id => id.toString() === currentUserId.toString());
    const isFollower = (targetUser?.following || []).some(id => id.toString() === currentUserId.toString());

    return res.status(200).json({
      success: true,
      connectionStatus,
      connectionId,
      isFollowing,
      isFollower,
      isConnected: connectionStatus === 'connected'
    });
  } catch (error) {
    console.error('Error fetching connection status:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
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
};

