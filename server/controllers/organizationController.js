const { isManagementUser, isOrgAdmin } = require('../middleware/roleMiddleware');
const Organization = require('../models/Organization');
const OrganizationMembership = require('../models/OrganizationMembership');
const User = require('../models/User');
const ChatGroup = require('../models/ChatGroup');
const Post = require('../models/Post');
const Notification = require('../models/Notification');
const AuditLog = require('../models/AuditLog');
const { logAuditEvent } = require('../utils/auditLogger');
const { evictUserFromRoom } = require('../socket');
const mongoose = require('mongoose');

// @desc    Get all organizations where user is a member or manager
// @route   GET /api/organizations/my
const getUserOrganizations = async (req, res) => {
  try {
    const userId = req.user._id;

    const memberships = await OrganizationMembership.find({
      user: userId,
      status: 'active'
    }).populate('organization');

    let userOrgs = memberships
      .filter(m => m.organization && m.organization.status === 'active')
      .map(m => ({
        organization: m.organization,
        role: m.role,
        permissions: m.permissions
      }));

    return res.status(200).json({ success: true, count: userOrgs.length, organizations: userOrgs });
  } catch (error) {
    console.error('Error fetching user organizations:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get organizations where user is an Organization Admin (for org posting/management)
// @route   GET /api/organizations/my-admin-orgs
const getAdminOrganizations = async (req, res) => {
  try {
    const userId = req.user._id;
    const isMgmt = await isManagementUser(userId);

    if (isMgmt) {
      const allOrgs = await Organization.find({ status: 'active' });
      return res.status(200).json({
        success: true,
        organizations: allOrgs.map(o => ({ organization: o, role: 'admin', permissions: ['post_as_organization', 'manage_department'] }))
      });
    }

    const adminMemberships = await OrganizationMembership.find({
      user: userId,
      role: 'admin',
      status: 'active'
    }).populate('organization');

    const adminOrgs = adminMemberships
      .filter(m => m.organization && m.organization.status === 'active')
      .map(m => ({
        organization: m.organization,
        role: m.role,
        permissions: m.permissions
      }));

    return res.status(200).json({ success: true, count: adminOrgs.length, organizations: adminOrgs });
  } catch (error) {
    console.error('Error fetching admin organizations:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get all visible organizations (public listing)
// @route   GET /api/organizations
const getOrganizations = async (req, res) => {
  try {
    const { type, search } = req.query;
    let query = { status: 'active' };

    if (type && type !== 'all') {
      query.type = type;
    }

    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { code: { $regex: search, $options: 'i' } },
        { department: { $regex: search, $options: 'i' } }
      ];
    }

    const organizations = await Organization.find(query)
      .populate('headOfOrganization', 'fullName email role avatarUrl')
      .sort({ name: 1 });

    return res.status(200).json({ success: true, count: organizations.length, organizations });
  } catch (error) {
    console.error('Error fetching organizations:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get organization details by ID or Slug
// @route   GET /api/organizations/:id
const getOrganizationById = async (req, res) => {
  try {
    const { id } = req.params;
    const org = await Organization.findById(id).populate('headOfOrganization', 'fullName email role avatarUrl');

    if (!org) {
      return res.status(404).json({ success: false, message: 'Organization not found' });
    }

    const groups = await ChatGroup.find({ department: org.name });
    const posts = await Post.find({ organization: org._id, isDeleted: { $ne: true } }).sort({ createdAt: -1 }).limit(20);
    const memberships = await OrganizationMembership.find({ organization: org._id, status: 'active' })
      .populate('user', 'fullName email role avatarUrl department');

    return res.status(200).json({
      success: true,
      organization: org,
      groups,
      posts,
      members: memberships
    });
  } catch (error) {
    console.error('Error fetching organization details:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Create new Organization (Management only)
// @route   POST /api/organizations
const createOrganization = async (req, res) => {
  try {
    const isMgmt = await isManagementUser(req.user._id);
    if (!isMgmt) {
      return res.status(403).json({
        success: false,
        message: 'Only Management users can create institutional organizations.'
      });
    }

    const { name, code, type = 'department', description, headOfUserId, adminUserIds = [] } = req.body;
    if (!name || !code) {
      return res.status(400).json({ success: false, message: 'Name and code are required' });
    }

    const existing = await Organization.findOne({
      $or: [{ name: name.trim() }, { code: code.trim().toUpperCase() }]
    });

    if (existing) {
      return res.status(400).json({ success: false, message: 'Organization with this name or code already exists.' });
    }

    const organization = await Organization.create({
      name: name.trim(),
      code: code.trim().toUpperCase(),
      type,
      description: (description || '').trim(),
      headOfOrganization: headOfUserId || null,
      createdBy: req.user._id
    });

    const adminsToAssign = Array.from(new Set([headOfUserId, ...(Array.isArray(adminUserIds) ? adminUserIds : [])].filter(Boolean)));

    for (const aUserId of adminsToAssign) {
      await OrganizationMembership.create({
        user: aUserId,
        organization: organization._id,
        role: 'admin',
        permissions: [
          'manage_department',
          'create_department_group',
          'manage_department_group',
          'create_department_post',
          'post_as_organization',
          'manage_department_members',
          'manage_organization'
        ]
      }).catch(() => {});
    }

    await logAuditEvent({
      actorId: req.user._id,
      action: 'ORGANIZATION_CREATED',
      targetType: 'Organization',
      targetId: organization._id,
      organizationId: organization._id,
      metadata: { name: organization.name, code: organization.code, type: organization.type },
      req
    });

    return res.status(201).json({ success: true, organization });
  } catch (error) {
    console.error('Error creating organization:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update organization profile details (Org Admin or Management Admin)
// @route   PUT /api/organizations/:id
const updateOrganization = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user._id;

    const org = await Organization.findById(id);
    if (!org) {
      return res.status(404).json({ success: false, message: 'Organization not found' });
    }

    const hasOrgAdminAccess = await isOrgAdmin(userId, org._id);
    if (!hasOrgAdminAccess) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You do not have administrative permission to edit this organization.'
      });
    }

    const { name, code, description, avatarUrl, bannerUrl, department, isOfficial } = req.body;

    if (name !== undefined && name.trim()) org.name = name.trim();
    if (code !== undefined && code.trim()) org.code = code.trim().toUpperCase();
    if (description !== undefined) org.description = description.trim();
    if (avatarUrl !== undefined) org.avatarUrl = avatarUrl;
    if (bannerUrl !== undefined) org.bannerUrl = bannerUrl;
    if (department !== undefined) org.department = department.trim();
    if (isOfficial !== undefined && req.user.role === 'admin') org.isOfficial = Boolean(isOfficial);

    await org.save();

    await logAuditEvent({
      actorId: req.user._id,
      action: 'ORGANIZATION_UPDATED',
      targetType: 'Organization',
      targetId: org._id,
      organizationId: org._id,
      metadata: { name: org.name, code: org.code },
      req
    });

    return res.status(200).json({
      success: true,
      message: 'Organization updated successfully',
      organization: org
    });
  } catch (error) {
    console.error('Error updating organization:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Assign a Staff member as an Organization Admin (Management Admin only)
// @route   POST /api/organizations/:id/admins
const assignStaffOrgAdmin = async (req, res) => {
  try {
    const { id } = req.params;
    const { userId } = req.body;

    const isMgmt = await isManagementUser(req.user._id);
    if (!isMgmt) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Only Management users can assign Organization Administrators.'
      });
    }

    if (!userId) {
      return res.status(400).json({ success: false, message: 'Staff user ID is required.' });
    }

    const org = await Organization.findById(id);
    if (!org) {
      return res.status(404).json({ success: false, message: 'Organization not found' });
    }

    const targetUser = await User.findById(userId);
    if (!targetUser) {
      return res.status(404).json({ success: false, message: 'Target user not found' });
    }

    // Target user role check: Must be Staff or Faculty/Admin
    if (!['staff', 'admin', 'faculty'].includes(targetUser.role)) {
      return res.status(400).json({
        success: false,
        message: 'Only Staff or Faculty members can be assigned as Organization Administrators.'
      });
    }

    let membership = await OrganizationMembership.findOne({
      user: targetUser._id,
      organization: org._id
    });

    if (membership) {
      membership.role = 'admin';
      membership.status = 'active';
      if (!membership.permissions.includes('post_as_organization')) {
        membership.permissions.push(
          'manage_department',
          'create_department_group',
          'manage_department_group',
          'create_department_post',
          'post_as_organization',
          'manage_department_members',
          'manage_organization'
        );
      }
      await membership.save();
    } else {
      membership = await OrganizationMembership.create({
        user: targetUser._id,
        organization: org._id,
        role: 'admin',
        status: 'active',
        permissions: [
          'manage_department',
          'create_department_group',
          'manage_department_group',
          'create_department_post',
          'post_as_organization',
          'manage_department_members',
          'manage_organization'
        ]
      });
    }

    await Notification.create({
      recipient: targetUser._id,
      sender: req.user._id,
      type: 'system',
      title: 'Organization Administrator Assignment',
      message: `You have been appointed as administrator for ${org.name}.`,
      relatedModel: 'Organization',
      relatedId: org._id
    }).catch(() => {});

    await logAuditEvent({
      actorId: req.user._id,
      action: 'ORG_ADMIN_ASSIGNED',
      targetType: 'User',
      targetId: targetUser._id,
      organizationId: org._id,
      metadata: { organizationName: org.name },
      req
    });

    return res.status(200).json({
      success: true,
      message: `${targetUser.fullName} assigned as Organization Admin for ${org.name}.`,
      membership
    });
  } catch (error) {
    console.error('Error assigning organization admin:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Add member to Organization (Org Admin or Management Admin)
// @route   POST /api/organizations/:id/members
const addOrganizationMember = async (req, res) => {
  try {
    const { id } = req.params;
    const { userId, role = 'member' } = req.body;

    const org = await Organization.findById(id);
    if (!org) {
      return res.status(404).json({ success: false, message: 'Organization not found' });
    }

    const hasOrgAdminAccess = await isOrgAdmin(req.user._id, org._id);
    if (!hasOrgAdminAccess) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You do not have permission to manage members of this organization.'
      });
    }

    const targetUser = await User.findById(userId);
    if (!targetUser) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    let membership = await OrganizationMembership.findOne({ user: userId, organization: id });
    if (membership) {
      membership.status = 'active';
      membership.role = role;
      await membership.save();
    } else {
      membership = await OrganizationMembership.create({
        user: userId,
        organization: id,
        role,
        status: 'active'
      });
    }

    const activeCount = await OrganizationMembership.countDocuments({ organization: id, status: 'active' });
    org.membersCount = activeCount;
    await org.save();

    await Notification.create({
      recipient: targetUser._id,
      sender: req.user._id,
      type: 'system',
      title: 'Added to Organization',
      message: `You have been added to ${org.name}.`,
      relatedModel: 'Organization',
      relatedId: org._id
    }).catch(() => {});

    await logAuditEvent({
      actorId: req.user._id,
      action: 'MEMBER_ADDED',
      targetType: 'User',
      targetId: targetUser._id,
      organizationId: org._id,
      metadata: { organizationName: org.name, role },
      req
    });

    return res.status(200).json({
      success: true,
      message: 'Member added to organization',
      membership
    });
  } catch (error) {
    console.error('Error adding organization member:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Approve Membership Request (Org Admin or Management Admin)
// @route   PUT /api/organizations/:id/members/:userId/approve
const approveMembershipRequest = async (req, res) => {
  try {
    const { id, userId } = req.params;

    const org = await Organization.findById(id);
    if (!org) {
      return res.status(404).json({ success: false, message: 'Organization not found' });
    }

    const hasOrgAdminAccess = await isOrgAdmin(req.user._id, org._id);
    if (!hasOrgAdminAccess) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You do not have permission to approve members for this organization.'
      });
    }

    let membership = await OrganizationMembership.findOne({ user: userId, organization: id });
    if (!membership) {
      return res.status(404).json({ success: false, message: 'Membership request not found.' });
    }

    membership.status = 'active';
    await membership.save();

    const activeCount = await OrganizationMembership.countDocuments({ organization: id, status: 'active' });
    org.membersCount = activeCount;
    await org.save();

    await Notification.create({
      recipient: userId,
      sender: req.user._id,
      type: 'system',
      title: 'Membership Request Approved',
      message: `Your membership request to join ${org.name} has been approved.`,
      relatedModel: 'Organization',
      relatedId: org._id
    }).catch(() => {});

    await logAuditEvent({
      actorId: req.user._id,
      action: 'MEMBERSHIP_APPROVED',
      targetType: 'User',
      targetId: new mongoose.Types.ObjectId(userId),
      organizationId: org._id,
      metadata: { organizationName: org.name },
      req
    });

    return res.status(200).json({
      success: true,
      message: 'Membership request approved successfully.',
      membership
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Reject Membership Request (Org Admin or Management Admin)
// @route   PUT /api/organizations/:id/members/:userId/reject
const rejectMembershipRequest = async (req, res) => {
  try {
    const { id, userId } = req.params;

    const org = await Organization.findById(id);
    if (!org) {
      return res.status(404).json({ success: false, message: 'Organization not found' });
    }

    const hasOrgAdminAccess = await isOrgAdmin(req.user._id, org._id);
    if (!hasOrgAdminAccess) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You do not have permission to reject members for this organization.'
      });
    }

    await OrganizationMembership.findOneAndDelete({ user: userId, organization: id });

    await Notification.create({
      recipient: userId,
      sender: req.user._id,
      type: 'system',
      title: 'Membership Request Declined',
      message: `Your request to join ${org.name} could not be approved at this time.`,
      relatedModel: 'Organization',
      relatedId: org._id
    }).catch(() => {});

    await logAuditEvent({
      actorId: req.user._id,
      action: 'MEMBERSHIP_REJECTED',
      targetType: 'User',
      targetId: new mongoose.Types.ObjectId(userId),
      organizationId: org._id,
      metadata: { organizationName: org.name },
      req
    });

    return res.status(200).json({
      success: true,
      message: 'Membership request rejected.'
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Remove member from Organization (Org Admin or Management Admin)
// @route   DELETE /api/organizations/:id/members/:userId
const removeOrganizationMember = async (req, res) => {
  try {
    const { id, userId } = req.params;

    const org = await Organization.findById(id);
    if (!org) {
      return res.status(404).json({ success: false, message: 'Organization not found' });
    }

    const hasOrgAdminAccess = await isOrgAdmin(req.user._id, org._id);
    if (!hasOrgAdminAccess) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You do not have permission to remove members from this organization.'
      });
    }

    await OrganizationMembership.findOneAndDelete({ user: userId, organization: id });

    const activeCount = await OrganizationMembership.countDocuments({ organization: id, status: 'active' });
    org.membersCount = activeCount;
    await org.save();

    // Evict user from all private chat groups associated with this organization
    const orgGroups = await ChatGroup.find({
      $or: [{ organization: org._id }, { department: org.name }]
    });

    for (const g of orgGroups) {
      g.members = g.members.filter(m => m.toString() !== userId.toString());
      await g.save();
      evictUserFromRoom(userId, `group:${g._id.toString()}`);
    }

    await Notification.create({
      recipient: userId,
      sender: req.user._id,
      type: 'system',
      title: 'Organization Membership Removed',
      message: `You are no longer a member of ${org.name}.`,
      relatedModel: 'Organization',
      relatedId: org._id
    }).catch(() => {});

    await logAuditEvent({
      actorId: req.user._id,
      action: 'MEMBER_REMOVED',
      targetType: 'User',
      targetId: new mongoose.Types.ObjectId(userId),
      organizationId: org._id,
      metadata: { organizationName: org.name },
      req
    });

    return res.status(200).json({
      success: true,
      message: 'Member removed from organization successfully'
    });
  } catch (error) {
    console.error('Error removing organization member:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Organization-Scoped Audit Logs (Org Admin only)
// @route   GET /api/organizations/:id/audit-logs
const getOrganizationAuditLogs = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid organization ID.' });
    }

    const hasOrgAdminAccess = await isOrgAdmin(req.user._id, id);
    if (!hasOrgAdminAccess) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You do not have permission to view audit logs for this organization.'
      });
    }

    const logs = await AuditLog.find({ organization: id })
      .populate('actor', 'fullName email role avatarUrl')
      .sort({ createdAt: -1 })
      .limit(100);

    return res.status(200).json({
      success: true,
      count: logs.length,
      logs
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Archive or toggle active status of an Organization (Management Admin only)
// @route   PUT /api/organizations/:id/status
const archiveOrganization = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const isMgmt = await isManagementUser(req.user._id);
    if (!isMgmt) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Only Management users can archive organizations.'
      });
    }

    const org = await Organization.findById(id);
    if (!org) {
      return res.status(404).json({ success: false, message: 'Organization not found' });
    }

    const newStatus = status || (org.status === 'active' ? 'archived' : 'active');
    org.status = newStatus;
    await org.save();

    const auditAction = newStatus === 'archived' ? 'ORGANIZATION_ARCHIVED' : 'ORGANIZATION_REACTIVATED';
    await logAuditEvent({
      actorId: req.user._id,
      action: auditAction,
      targetType: 'Organization',
      targetId: org._id,
      organizationId: org._id,
      metadata: { status: newStatus },
      req
    });

    return res.status(200).json({
      success: true,
      message: `Organization status updated to ${org.status}`,
      organization: org
    });
  } catch (error) {
    console.error('Error archiving organization:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  getUserOrganizations,
  getAdminOrganizations,
  getOrganizations,
  getOrganizationById,
  createOrganization,
  updateOrganization,
  assignStaffOrgAdmin,
  addOrganizationMember,
  approveMembershipRequest,
  rejectMembershipRequest,
  removeOrganizationMember,
  getOrganizationAuditLogs,
  archiveOrganization
};
