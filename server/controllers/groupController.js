const ChatGroup = require('../models/ChatGroup');
const User = require('../models/User');
const Notification = require('../models/Notification');
const { sendNotificationToUser, emitToUser, evictUserFromRoom } = require('../socket');
const { sendWebPushNotification } = require('../utils/webPush');

// @desc    Create a new Chat Group under Channel / Organization (HOD, Management, Faculty, Org Admin)
// @route   POST /api/groups
const createGroup = async (req, res) => {
  try {
    const {
      name,
      description,
      type = 'batch',
      department,
      memberAccess = 'department_only',
      organization,
      categoryName = 'DISCUSSION',
      channelType = 'text',
      joinMethod = 'open',
      memberIds = [],
      privacy = 'private'
    } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, message: 'Group name is required' });
    }

    const user = req.user;
    const userRole = (user.role || '').toLowerCase();

    const OrganizationMembership = require('../models/OrganizationMembership');
    const Organization = require('../models/Organization');

    // Permission check for Group Creation
    let hasGroupPermission = ['admin', 'management'].includes(userRole);

    let targetOrgId = organization || null;

    if (!hasGroupPermission && userRole === 'hod') {
      const targetDept = (department || user.department || '').trim();
      if (user.department && targetDept.toLowerCase() !== user.department.toLowerCase()) {
        return res.status(403).json({
          success: false,
          message: `Forbidden: HOD can only create batch groups inside assigned department "${user.department}".`
        });
      }
      hasGroupPermission = true;
    }

    if (!hasGroupPermission) {
      const targetDept = (department || user.department || '').trim();
      let org = null;
      if (organization) {
        org = await Organization.findById(organization);
      } else if (targetDept) {
        org = await Organization.findOne({
          $or: [
            { name: new RegExp(`^${targetDept}$`, 'i') },
            { department: new RegExp(`^${targetDept}$`, 'i') }
          ]
        });
      }

      if (org) {
        targetOrgId = org._id;
        const membership = await OrganizationMembership.findOne({
          user: user._id,
          organization: org._id,
          status: 'active'
        });

        const isOfficialDeptGroup = type === 'department_group';
        const hasOrgAdminPerm = membership && (
          membership.permissions.includes('create_department_group') ||
          membership.role === 'admin' ||
          membership.role === 'management' ||
          membership.role === 'hod'
        );

        if (!isOfficialDeptGroup || hasOrgAdminPerm) {
          hasGroupPermission = true;
        }
      } else {
        // Any student/faculty can create custom private groups
        hasGroupPermission = true;
      }
    }

    if (!hasGroupPermission) {
      return res.status(403).json({
        success: false,
        message: 'You do not have permission to create groups in this organization.'
      });
    }

    const targetDept = (department || user.department || '').trim();
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const membersList = Array.from(new Set([user._id.toString(), ...memberIds]));

    const group = await ChatGroup.create({
      name: name.trim(),
      slug,
      description: (description || '').trim(),
      type: ['batch', 'department_group', 'club_channel', 'custom_group'].includes(type) ? type : 'custom_group',
      department: targetDept,
      memberAccess: ['department_only', 'external_allowed'].includes(memberAccess) ? memberAccess : 'department_only',
      organization: targetOrgId,
      categoryName: (categoryName || 'DISCUSSION').trim(),
      channelType: ['text', 'voice', 'announcement'].includes(channelType) ? channelType : 'text',
      joinMethod: ['open', 'approval', 'staff_only'].includes(joinMethod) ? joinMethod : 'open',
      createdBy: user._id,
      members: membersList,
      admins: [user._id],
      privacy: ['public', 'private'].includes(privacy) ? privacy : 'private'
    });

    const populatedGroup = await ChatGroup.findById(group._id)
      .populate('createdBy', 'fullName email role avatarUrl')
      .populate('members', 'fullName email role department avatarUrl')
      .populate('organization', 'name code type avatarUrl');

    return res.status(201).json({
      success: true,
      message: `Group "${name}" created successfully.`,
      group: populatedGroup
    });
  } catch (error) {
    console.error('Error creating group:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get All Authorized Groups for Current User (Privacy Filtered)
// @route   GET /api/groups
const getUserGroups = async (req, res) => {
  try {
    const userId = req.user._id;
    const userDept = req.user.department || '';

    // Backend privacy filter: user must be member, admin, creator, OR public group
    let query = {
      $or: [
        { members: userId },
        { createdBy: userId },
        { admins: userId }
      ]
    };

    if (userDept && userDept.trim()) {
      query.$or.push({ department: new RegExp(`^${userDept.trim()}$`, 'i'), privacy: 'public' });
    }

    let groups = await ChatGroup.find(query)
      .populate('createdBy', 'fullName email role avatarUrl')
      .populate('members', 'fullName email role department avatarUrl')
      .populate('organization', 'name code type avatarUrl')
      .sort({ updatedAt: -1 });

    return res.status(200).json({
      success: true,
      count: groups.length,
      groups
    });
  } catch (error) {
    console.error('Error fetching user groups:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Group Details By ID (Strict Privacy Enforcement)
// @route   GET /api/groups/:id
const getGroupById = async (req, res) => {
  try {
    const group = await ChatGroup.findById(req.params.id)
      .populate('createdBy', 'fullName email role avatarUrl')
      .populate('members', 'fullName email role department avatarUrl titleOrDesignation')
      .populate('organization', 'name code type avatarUrl');

    if (!group) {
      return res.status(404).json({ success: false, message: 'Group not found' });
    }

    const userIdStr = req.user._id.toString();
    const isMember = (group.members || []).some(m => (m._id ? m._id.toString() : m.toString()) === userIdStr);
    const isCreator = group.createdBy && (group.createdBy._id ? group.createdBy._id.toString() : group.createdBy.toString()) === userIdStr;
    const isPublic = group.privacy === 'public';

    if (!isPublic && !isMember && !isCreator && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Private group details are restricted to members.'
      });
    }

    return res.status(200).json({
      success: true,
      group
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update Group Settings
// @route   PUT /api/groups/:id
const updateGroup = async (req, res) => {
  try {
    const group = await ChatGroup.findById(req.params.id);
    if (!group) {
      return res.status(404).json({ success: false, message: 'Group not found' });
    }

    const user = req.user;
    const userIdStr = user._id.toString();
    const isGroupAdmin = (group.admins || []).some(a => a.toString() === userIdStr);
    const isCreator = group.createdBy && group.createdBy.toString() === userIdStr;

    let isOrgAdminUser = false;
    if (group.organization) {
      const { isOrgAdmin } = require('../middleware/roleMiddleware');
      isOrgAdminUser = await isOrgAdmin(user._id, group.organization);
    }

    if (!isGroupAdmin && !isCreator && !isOrgAdminUser && user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Forbidden: You do not have permission to edit this group.' });
    }

    const { name, description, categoryName, channelType, privacy, joinMethod } = req.body;

    if (name) group.name = name.trim();
    if (description !== undefined) group.description = description.trim();
    if (categoryName) group.categoryName = categoryName.trim();
    if (channelType && ['text', 'voice', 'announcement'].includes(channelType)) group.channelType = channelType;
    if (privacy && ['public', 'private'].includes(privacy)) group.privacy = privacy;
    if (joinMethod && ['open', 'approval', 'staff_only'].includes(joinMethod)) group.joinMethod = joinMethod;

    await group.save();

    const updatedGroup = await ChatGroup.findById(group._id)
      .populate('createdBy', 'fullName email role avatarUrl')
      .populate('members', 'fullName email role department avatarUrl');

    return res.status(200).json({
      success: true,
      message: 'Group updated successfully.',
      group: updatedGroup
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Delete / Archive Group
// @route   DELETE /api/groups/:id
const deleteGroup = async (req, res) => {
  try {
    const group = await ChatGroup.findById(req.params.id);
    if (!group) {
      return res.status(404).json({ success: false, message: 'Group not found' });
    }

    const user = req.user;
    const userIdStr = user._id.toString();
    const isGroupAdmin = (group.admins || []).some(a => a.toString() === userIdStr);
    const isCreator = group.createdBy && group.createdBy.toString() === userIdStr;

    let isOrgAdminUser = false;
    if (group.organization) {
      const { isOrgAdmin } = require('../middleware/roleMiddleware');
      isOrgAdminUser = await isOrgAdmin(user._id, group.organization);
    }

    if (!isGroupAdmin && !isCreator && !isOrgAdminUser && user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Forbidden: You do not have permission to delete this group.' });
    }

    const Message = require('../models/Message');
    const CallRoom = require('../models/CallRoom');

    await ChatGroup.findByIdAndDelete(group._id);
    await Message.deleteMany({ groupId: group._id });
    await CallRoom.deleteMany({ groupId: group._id });

    return res.status(200).json({
      success: true,
      message: `Group "${group.name}" deleted successfully.`
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Search and retrieve eligible users to add based on group memberAccess rule
// @route   GET /api/groups/:id/eligible-members
const getEligibleMembers = async (req, res) => {
  try {
    const groupId = req.params.id;
    const { q = '', page = 1, limit = 20 } = req.query;

    const group = await ChatGroup.findById(groupId);
    if (!group) {
      return res.status(404).json({ success: false, message: 'Group not found' });
    }

    const user = req.user;
    const { isManagementUser, isOrgAdmin } = require('../middleware/roleMiddleware');
    const isMgmt = await isManagementUser(user._id);
    const isGroupAdmin = (group.admins || []).some((a) => a.toString() === user._id.toString());
    const isCreator = group.createdBy && group.createdBy.toString() === user._id.toString();
    let isOrgAdminUser = false;
    if (group.organization) {
      isOrgAdminUser = await isOrgAdmin(user._id, group.organization);
    }

    if (!isGroupAdmin && !isCreator && !isMgmt && !isOrgAdminUser && user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Forbidden: You do not have permission to manage members of this group' });
    }

    const existingMemberIds = (group.members || []).map((m) => m.toString());

    let query = {
      _id: { $nin: existingMemberIds },
      isActive: { $ne: false }
    };

    // Rule 1: Department-only rule
    const isDeptOnly = group.memberAccess === 'department_only' && group.department;
    if (isDeptOnly) {
      query.department = new RegExp(`^${group.department.trim()}$`, 'i');
    }

    // Rule 2: Search term query
    if (q && q.trim()) {
      const term = q.trim();
      query.$or = [
        { fullName: new RegExp(term, 'i') },
        { email: new RegExp(term, 'i') },
        { username: new RegExp(term, 'i') },
        { rollNo: new RegExp(term, 'i') }
      ];
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, Math.min(50, parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * limitNum;

    const total = await User.countDocuments(query);
    const eligibleUsers = await User.find(query)
      .select('fullName email username avatarUrl role department rollNo titleOrDesignation')
      .sort({ fullName: 1 })
      .skip(skip)
      .limit(limitNum);

    return res.status(200).json({
      success: true,
      eligibleUsers,
      total,
      page: pageNum,
      pages: Math.ceil(total / limitNum),
      groupRule: group.memberAccess || 'department_only',
      groupDepartment: group.department || ''
    });
  } catch (error) {
    console.error('Error fetching eligible members:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Add member(s) to a Chat Group
// @route   POST /api/groups/:id/members
const addMembersToGroup = async (req, res) => {
  try {
    const groupId = req.params.id;
    const { memberIds = [], userIds = [], userId } = req.body;
    const targets = Array.from(new Set([...(Array.isArray(memberIds) ? memberIds : []), ...(Array.isArray(userIds) ? userIds : []), userId].filter(Boolean)));

    if (targets.length === 0) {
      return res.status(400).json({ success: false, message: 'At least one user ID is required' });
    }

    const group = await ChatGroup.findById(groupId);
    if (!group) {
      return res.status(404).json({ success: false, message: 'Group not found' });
    }

    const user = req.user;
    const { isManagementUser, isOrgAdmin } = require('../middleware/roleMiddleware');
    const isMgmt = await isManagementUser(user._id);
    const isGroupAdmin = (group.admins || []).some(a => a.toString() === user._id.toString());
    const isCreator = group.createdBy && group.createdBy.toString() === user._id.toString();
    let isOrgAdminUser = false;
    if (group.organization) {
      isOrgAdminUser = await isOrgAdmin(user._id, group.organization);
    }

    if (!isGroupAdmin && !isCreator && !isMgmt && !isOrgAdminUser && user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Forbidden: You do not have permission to add members to this group' });
    }

    const existingMembers = new Set((group.members || []).map(m => m.toString()));
    const isDeptOnly = group.memberAccess === 'department_only' && group.department;
    const targetUsers = await User.find({ _id: { $in: targets }, isActive: { $ne: false } });

    const newMembers = [];
    const ineligibleUsers = [];

    for (const targetUser of targetUsers) {
      const tIdStr = targetUser._id.toString();

      // Check if already a member
      if (existingMembers.has(tIdStr)) {
        continue;
      }

      // Enforce Department-Only Rule
      if (isDeptOnly) {
        const userDept = (targetUser.department || '').trim().toLowerCase();
        const groupDept = group.department.trim().toLowerCase();
        if (userDept !== groupDept) {
          ineligibleUsers.push({
            userId: targetUser._id,
            name: targetUser.fullName,
            department: targetUser.department
          });
          continue;
        }
      }

      existingMembers.add(tIdStr);
      group.members.push(targetUser._id);
      newMembers.push(targetUser);
    }

    if (newMembers.length === 0) {
      if (ineligibleUsers.length > 0) {
        return res.status(403).json({
          success: false,
          message: `Forbidden: Group "${group.name}" is restricted to ${group.department} department members only. Selected user(s) belong to different departments.`,
          ineligibleUsers
        });
      }
      return res.status(400).json({
        success: false,
        message: 'No new eligible members to add (selected users may already be members).'
      });
    }

    await group.save();

    const populatedGroup = await ChatGroup.findById(groupId)
      .populate('createdBy', 'fullName email role avatarUrl')
      .populate('members', 'fullName email role department avatarUrl titleOrDesignation');

    // Notify newly added members via Socket.IO & DB Notification
    newMembers.forEach(async (targetMember) => {
      const nMId = targetMember._id;
      emitToUser(nMId, 'group:member-added', { group: populatedGroup });
      try {
        const notif = await Notification.create({
          recipient: nMId,
          sender: user._id,
          senderName: user.fullName || 'Campus Admin',
          senderAvatar: user.avatarUrl,
          type: 'COMMUNITY_INVITE',
          title: 'Added to Group',
          content: `You were added to group "${group.name}".`,
          link: `/messages?group=${group._id}`
        });
        sendNotificationToUser(nMId, notif);
        sendWebPushNotification(nMId, notif);
      } catch (err) {}
    });

    return res.status(200).json({
      success: true,
      message: `Added ${newMembers.length} member(s) to group "${group.name}".`,
      group: populatedGroup
    });
  } catch (error) {
    console.error('Error adding members to group:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Remove a member from a Chat Group (Admin, Creator, Org Admin, or Self)
// @route   DELETE /api/groups/:id/members/:userId
const removeMemberFromGroup = async (req, res) => {
  try {
    const { id: groupId, userId: targetUserId } = req.params;

    const group = await ChatGroup.findById(groupId);
    if (!group) {
      return res.status(404).json({ success: false, message: 'Group not found' });
    }

    const user = req.user;
    const { isManagementUser, isOrgAdmin } = require('../middleware/roleMiddleware');
    const isMgmt = await isManagementUser(user._id);
    const isGroupAdmin = (group.admins || []).some(a => a.toString() === user._id.toString());
    const isCreator = group.createdBy && group.createdBy.toString() === user._id.toString();
    const isSelfRemove = targetUserId.toString() === user._id.toString();
    let isOrgAdminUser = false;
    if (group.organization) {
      isOrgAdminUser = await isOrgAdmin(user._id, group.organization);
    }

    if (!isGroupAdmin && !isCreator && !isMgmt && !isOrgAdminUser && !isSelfRemove && user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Forbidden: You do not have permission to remove members from this group' });
    }

    group.members = (group.members || []).filter(m => m.toString() !== targetUserId.toString());
    group.admins = (group.admins || []).filter(a => a.toString() !== targetUserId.toString());

    await group.save();

    const populatedGroup = await ChatGroup.findById(groupId)
      .populate('createdBy', 'fullName email role avatarUrl')
      .populate('members', 'fullName email role department avatarUrl titleOrDesignation');

    // Notify & Evict removed member from realtime Socket.IO rooms
    emitToUser(targetUserId, 'group:member-removed', { groupId: group._id });
    if (evictUserFromRoom) {
      evictUserFromRoom(targetUserId, `group:${group._id}`);
      evictUserFromRoom(targetUserId, `call:${group._id}`);
    }

    return res.status(200).json({
      success: true,
      message: `Removed member from group "${group.name}".`,
      group: populatedGroup
    });
  } catch (error) {
    console.error('Error removing member from group:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Join Group (Public direct join or Private join request)
// @route   POST /api/groups/:id/join
const joinGroup = async (req, res) => {
  try {
    const group = await ChatGroup.findById(req.params.id);
    if (!group) {
      return res.status(404).json({ success: false, message: 'Group not found' });
    }

    const userId = req.user._id;
    const isAlreadyMember = (group.members || []).some(m => m.toString() === userId.toString());

    if (isAlreadyMember) {
      return res.status(400).json({ success: false, message: 'You are already a member of this group.' });
    }

    if (group.privacy === 'public' || group.joinMethod === 'open') {
      group.members.push(userId);
      await group.save();

      return res.status(200).json({
        success: true,
        message: `Joined group "${group.name}" successfully.`,
        isMember: true
      });
    }

    // Private or Approval-Required Group
    if (!group.joinRequests) group.joinRequests = [];
    const existingReq = group.joinRequests.find(r => r.user && r.user.toString() === userId.toString());
    if (existingReq) {
      return res.status(400).json({ success: false, message: 'Join request is already pending approval.' });
    }

    group.joinRequests.push({
      user: userId,
      userName: req.user.fullName,
      userRole: req.user.role,
      userAvatar: req.user.avatarUrl,
      userEmail: req.user.email,
      requestedAt: new Date()
    });

    await group.save();

    return res.status(200).json({
      success: true,
      message: 'Join request submitted for admin approval.',
      isPending: true
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Leave Group
// @route   POST /api/groups/:id/leave
const leaveGroup = async (req, res) => {
  try {
    const group = await ChatGroup.findById(req.params.id);
    if (!group) {
      return res.status(404).json({ success: false, message: 'Group not found' });
    }

    const userId = req.user._id;
    group.members = (group.members || []).filter(m => m.toString() !== userId.toString());
    group.admins = (group.admins || []).filter(a => a.toString() !== userId.toString());

    await group.save();

    if (evictUserFromRoom) {
      evictUserFromRoom(userId, `group:${group._id}`);
    }

    return res.status(200).json({
      success: true,
      message: `Left group "${group.name}".`
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Pending Join Requests for Group
// @route   GET /api/groups/:id/join-requests
const getJoinRequests = async (req, res) => {
  try {
    const group = await ChatGroup.findById(req.params.id);
    if (!group) {
      return res.status(404).json({ success: false, message: 'Group not found' });
    }

    const userId = req.user._id;
    const isGroupAdmin = (group.admins || []).some(a => a.toString() === userId.toString());
    const isCreator = group.createdBy && group.createdBy.toString() === userId.toString();

    if (!isGroupAdmin && !isCreator && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Forbidden: Only group admins can view join requests.' });
    }

    return res.status(200).json({
      success: true,
      requests: group.joinRequests || []
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Approve Group Join Request
// @route   POST /api/groups/:id/join-requests/:userId/approve
const approveJoinRequest = async (req, res) => {
  try {
    const { id: groupId, userId: targetUserId } = req.params;
    const group = await ChatGroup.findById(groupId);
    if (!group) {
      return res.status(404).json({ success: false, message: 'Group not found' });
    }

    const user = req.user;
    const isGroupAdmin = (group.admins || []).some(a => a.toString() === user._id.toString());
    const isCreator = group.createdBy && group.createdBy.toString() === user._id.toString();

    if (!isGroupAdmin && !isCreator && user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Forbidden: Only group admins can approve join requests.' });
    }

    group.joinRequests = (group.joinRequests || []).filter(r => r.user && r.user.toString() !== targetUserId.toString());
    if (!group.members.some(m => m.toString() === targetUserId.toString())) {
      group.members.push(targetUserId);
    }

    await group.save();

    // Send Notification
    try {
      const notif = await Notification.create({
        recipient: targetUserId,
        sender: user._id,
        senderName: user.fullName,
        senderAvatar: user.avatarUrl,
        type: 'COMMUNITY_INVITE',
        title: 'Join Request Approved',
        content: `Your request to join "${group.name}" was approved!`,
        link: `/messages?group=${group._id}`
      });
      sendNotificationToUser(targetUserId, notif);
    } catch (nErr) {}

    return res.status(200).json({
      success: true,
      message: 'Join request approved.'
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Reject Group Join Request
// @route   POST /api/groups/:id/join-requests/:userId/reject
const rejectJoinRequest = async (req, res) => {
  try {
    const { id: groupId, userId: targetUserId } = req.params;
    const group = await ChatGroup.findById(groupId);
    if (!group) {
      return res.status(404).json({ success: false, message: 'Group not found' });
    }

    const user = req.user;
    const isGroupAdmin = (group.admins || []).some(a => a.toString() === user._id.toString());
    const isCreator = group.createdBy && group.createdBy.toString() === user._id.toString();

    if (!isGroupAdmin && !isCreator && user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Forbidden: Only group admins can reject join requests.' });
    }

    group.joinRequests = (group.joinRequests || []).filter(r => r.user && r.user.toString() !== targetUserId.toString());
    await group.save();

    return res.status(200).json({
      success: true,
      message: 'Join request rejected.'
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update Music / Media Sync State for Group
// @route   PUT /api/groups/:id/music
const updateMusicState = async (req, res) => {
  try {
    const { title, artist, url, duration, isPlaying, playbackTime } = req.body;
    const group = await ChatGroup.findById(req.params.id);

    if (!group) {
      return res.status(404).json({ success: false, message: 'Group not found' });
    }

    group.musicState = {
      currentTrack: {
        title: title || group.musicState?.currentTrack?.title || 'Campus Beats',
        artist: artist || group.musicState?.currentTrack?.artist || 'Hive Media',
        url: url || group.musicState?.currentTrack?.url || '',
        duration: duration !== undefined ? duration : (group.musicState?.currentTrack?.duration || 0),
        sharedBy: req.user._id
      },
      isPlaying: isPlaying !== undefined ? isPlaying : group.musicState?.isPlaying,
      playbackTime: playbackTime !== undefined ? playbackTime : group.musicState?.playbackTime
    };

    await group.save();

    return res.status(200).json({
      success: true,
      musicState: group.musicState
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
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
};
