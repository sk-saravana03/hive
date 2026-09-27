const Department = require('../models/Department');
const Community = require('../models/Community');
const User = require('../models/User');
const Post = require('../models/Post');
const ChatGroup = require('../models/ChatGroup');
const Organization = require('../models/Organization');
const OrganizationMembership = require('../models/OrganizationMembership');
const Report = require('../models/Report');
const AuditLog = require('../models/AuditLog');
const Notification = require('../models/Notification');
const { logAuditEvent } = require('../utils/auditLogger');
const mongoose = require('mongoose');

// @desc    Get Management Dashboard Overview Data
// @route   GET /api/management/overview
// @access  Private (Management / Admin)
const getOverview = async (req, res) => {
  try {
    const totalUsers = await User.countDocuments({});
    const totalOrganizations = await Organization.countDocuments({});
    const totalDepartments = await Organization.countDocuments({ type: 'department' });
    const totalClubs = await Organization.countDocuments({ type: 'club' });
    const totalCommunities = await Community.countDocuments({});
    const totalPosts = await Post.countDocuments({ isDeleted: { $ne: true } });
    const totalGroups = await ChatGroup.countDocuments({});
    const totalReports = await Report.countDocuments({});
    const pendingReports = await Report.countDocuments({ status: 'pending' });

    const recentOrganizations = await Organization.find({})
      .populate('headOfOrganization', 'fullName email department role avatarUrl')
      .sort({ createdAt: -1 })
      .limit(10);

    const recentUsers = await User.find({})
      .select('fullName email role department createdAt avatarUrl isActive')
      .sort({ createdAt: -1 })
      .limit(10);

    const recentAuditLogs = await AuditLog.find({})
      .populate('actor', 'fullName email role')
      .populate('organization', 'name code type')
      .sort({ createdAt: -1 })
      .limit(10);

    return res.status(200).json({
      success: true,
      stats: {
        totalUsers,
        totalOrganizations,
        totalDepartments,
        totalClubs,
        totalCommunities,
        totalPosts,
        totalGroups,
        totalReports,
        pendingReports
      },
      recentOrganizations,
      recentUsers,
      recentAuditLogs
    });
  } catch (error) {
    console.error('Management overview error:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get All Institutional Organizations
// @route   GET /api/management/organizations
// @access  Private (Management / Admin)
const getManagementOrganizations = async (req, res) => {
  try {
    const { type, status } = req.query;
    const filter = {};
    if (type && type !== 'all') filter.type = type;
    if (status && status !== 'all') filter.status = status;

    const organizations = await Organization.find(filter)
      .populate('headOfOrganization', 'fullName email role department avatarUrl')
      .sort({ name: 1 });

    return res.status(200).json({
      success: true,
      count: organizations.length,
      organizations
    });
  } catch (error) {
    console.error('Error fetching management organizations:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Create New Department (Management only)
// @route   POST /api/management/departments
// @access  Private (Management / Admin)
const createDepartment = async (req, res) => {
  try {
    const { name, code, description, hodId, facultyIds } = req.body;
    if (!name || !code) {
      return res.status(400).json({ success: false, message: 'Department name and code are required.' });
    }

    const cleanName = name.trim();
    const cleanCode = code.trim().toUpperCase();

    const existingName = await Organization.findOne({ name: new RegExp(`^${cleanName}$`, 'i') });
    if (existingName) {
      return res.status(400).json({ success: false, message: `Department "${cleanName}" already exists.` });
    }

    const existingCode = await Organization.findOne({ code: cleanCode });
    if (existingCode) {
      return res.status(400).json({ success: false, message: `Department code "${cleanCode}" is already in use.` });
    }

    // 1. Create Organization record
    const organization = await Organization.create({
      name: cleanName,
      code: cleanCode,
      type: 'department',
      department: cleanName,
      description: (description || '').trim(),
      headOfOrganization: hodId || null,
      status: 'active',
      isOfficial: true,
      createdBy: req.user._id
    });

    // 2. Synchronize legacy Department model for backward compatibility
    let legacyDept = await Department.findOne({ code: cleanCode });
    if (!legacyDept) {
      legacyDept = await Department.create({
        name: cleanName,
        code: cleanCode,
        description: (description || '').trim(),
        hod: hodId || null,
        faculty: Array.isArray(facultyIds) ? facultyIds : [],
        createdBy: req.user._id
      });
    }

    // 3. Assign HOD / Department Admin via OrganizationMembership (without altering global User.role to 'hod')
    if (hodId) {
      const staffUser = await User.findById(hodId);
      if (staffUser) {
        staffUser.department = cleanName;
        await staffUser.save();

        await OrganizationMembership.findOneAndUpdate(
          { user: staffUser._id, organization: organization._id },
          {
            user: staffUser._id,
            organization: organization._id,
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
          },
          { upsert: true, new: true }
        );

        organization.membersCount = await OrganizationMembership.countDocuments({ organization: organization._id, status: 'active' });
        await organization.save();

        // Dispatch notification to assigned staff
        await Notification.create({
          recipient: staffUser._id,
          sender: req.user._id,
          type: 'system',
          title: 'Organization Admin Assignment',
          message: `You have been appointed as Organization Administrator for ${cleanName}.`,
          relatedModel: 'Organization',
          relatedId: organization._id
        }).catch(() => {});

        // Log audit event for admin assignment
        await logAuditEvent({
          actorId: req.user._id,
          action: 'ORG_ADMIN_ASSIGNED',
          targetType: 'User',
          targetId: staffUser._id,
          organizationId: organization._id,
          metadata: { organizationName: cleanName, role: 'admin' },
          req
        });
      }
    }

    // 4. Automatically create corresponding Department Community hub if not existing
    const slug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    let deptCommunity = await Community.findOne({ slug });
    if (!deptCommunity) {
      deptCommunity = await Community.create({
        name: cleanName,
        slug,
        description: description || `Official Department Hub for ${cleanName}`,
        category: 'department',
        isOfficial: true,
        privacy: 'public',
        lead: hodId || req.user._id,
        leadName: req.user.fullName,
        leadRole: req.user.role,
        department: cleanName
      });
    }

    // 5. Log audit event for organization creation
    await logAuditEvent({
      actorId: req.user._id,
      action: 'ORGANIZATION_CREATED',
      targetType: 'Organization',
      targetId: organization._id,
      organizationId: organization._id,
      metadata: { name: cleanName, code: cleanCode, type: 'department' },
      req
    });

    const populatedOrg = await Organization.findById(organization._id).populate('headOfOrganization', 'fullName email role department');

    return res.status(201).json({
      success: true,
      message: `Department "${cleanName}" created successfully.`,
      department: populatedOrg,
      organization: populatedOrg
    });
  } catch (error) {
    console.error('Error creating department:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get List of All Departments
// @route   GET /api/management/departments
// @access  Private (Management / Admin)
const getDepartments = async (req, res) => {
  try {
    const departments = await Organization.find({ type: 'department' })
      .populate('headOfOrganization', 'fullName email role department avatarUrl')
      .sort({ name: 1 });

    return res.status(200).json({
      success: true,
      count: departments.length,
      departments
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Create New Institutional Club (Management only)
// @route   POST /api/management/clubs
// @access  Private (Management / Admin)
const createClub = async (req, res) => {
  try {
    const { name, code, description, leadId, privacy } = req.body;
    if (!name) {
      return res.status(400).json({ success: false, message: 'Club name is required.' });
    }

    const cleanName = name.trim();
    const cleanCode = code ? code.trim().toUpperCase() : `CLUB_${cleanName.replace(/[^a-zA-Z0-9]/g, '_').toUpperCase().slice(0, 10)}`;

    const existing = await Organization.findOne({
      $or: [{ name: new RegExp(`^${cleanName}$`, 'i') }, { code: cleanCode }]
    });

    if (existing) {
      return res.status(400).json({ success: false, message: `Club "${cleanName}" or code "${cleanCode}" already exists.` });
    }

    let leadUser = req.user;
    if (leadId) {
      const found = await User.findById(leadId);
      if (found) leadUser = found;
    }

    // 1. Create Organization record
    const clubOrg = await Organization.create({
      name: cleanName,
      code: cleanCode,
      type: 'club',
      description: (description || '').trim(),
      category: 'club',
      headOfOrganization: leadUser._id,
      status: 'active',
      isOfficial: true,
      privacy: privacy === 'private' ? 'private' : 'public',
      lead: leadUser._id,
      leadName: leadUser.fullName,
      leadRole: leadUser.role,
      members: [leadUser._id],
      membersCount: 1,
      createdBy: req.user._id
    });

    // 2. Assign lead OrganizationMembership as admin
    await OrganizationMembership.create({
      user: leadUser._id,
      organization: clubOrg._id,
      role: 'admin',
      status: 'active',
      permissions: ['manage_organization', 'post_as_organization', 'create_event']
    });

    clubOrg.membersCount = 1;
    await clubOrg.save();

    // 3. Create Community record
    const slug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    let clubCommunity = await Community.findOne({ slug });
    if (!clubCommunity) {
      clubCommunity = await Community.create({
        name: cleanName,
        slug,
        description: (description || '').trim(),
        category: 'club',
        isOfficial: true,
        privacy: privacy === 'private' ? 'private' : 'public',
        lead: leadUser._id,
        leadName: leadUser.fullName,
        leadRole: leadUser.role,
        members: [leadUser._id],
        membersCount: 1
      });
    }

    // 4. Log audit event
    await logAuditEvent({
      actorId: req.user._id,
      action: 'ORGANIZATION_CREATED',
      targetType: 'Organization',
      targetId: clubOrg._id,
      organizationId: clubOrg._id,
      metadata: { name: cleanName, code: cleanCode, type: 'club' },
      req
    });

    return res.status(201).json({
      success: true,
      message: `Institutional Club "${cleanName}" created successfully.`,
      club: clubOrg,
      organization: clubOrg
    });
  } catch (error) {
    console.error('Error creating club:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update Institutional Organization Metadata
// @route   PUT /api/management/organizations/:id
// @access  Private (Management / Admin)
const updateManagementOrganization = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, code, description, avatarUrl, bannerUrl, department } = req.body;

    const org = await Organization.findById(id);
    if (!org) {
      return res.status(404).json({ success: false, message: 'Organization not found.' });
    }

    if (name !== undefined && name.trim()) org.name = name.trim();
    if (code !== undefined && code.trim()) org.code = code.trim().toUpperCase();
    if (description !== undefined) org.description = description.trim();
    if (avatarUrl !== undefined) org.avatarUrl = avatarUrl;
    if (bannerUrl !== undefined) org.bannerUrl = bannerUrl;
    if (department !== undefined) org.department = department.trim();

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
      message: 'Organization updated successfully.',
      organization: org
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Archive or Reactivate Organization
// @route   PUT /api/management/organizations/:id/status
// @access  Private (Management / Admin)
const toggleOrganizationStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const org = await Organization.findById(id);
    if (!org) {
      return res.status(404).json({ success: false, message: 'Organization not found.' });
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
      message: `Organization status updated to ${newStatus}.`,
      organization: org
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Assign Staff member as Organization Admin
// @route   POST /api/management/organizations/:id/admins
// @access  Private (Management / Admin)
const assignOrgAdmin = async (req, res) => {
  try {
    const { id } = req.params;
    const { userId } = req.body;

    if (!userId) {
      return res.status(400).json({ success: false, message: 'Staff user ID is required.' });
    }

    const org = await Organization.findById(id);
    if (!org) {
      return res.status(404).json({ success: false, message: 'Organization not found.' });
    }

    const targetUser = await User.findById(userId);
    if (!targetUser) {
      return res.status(404).json({ success: false, message: 'Staff user not found.' });
    }

    if (!['staff', 'faculty', 'admin'].includes(targetUser.role)) {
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
      if (!membership.permissions.includes('manage_organization')) {
        membership.permissions.push('manage_organization', 'post_as_organization', 'manage_department_members');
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

    org.membersCount = await OrganizationMembership.countDocuments({ organization: org._id, status: 'active' });
    await org.save();

    await Notification.create({
      recipient: targetUser._id,
      sender: req.user._id,
      type: 'system',
      title: 'Organization Administrator Assignment',
      message: `You have been assigned as an administrator for ${org.name}.`,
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
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Remove Staff member's Organization Admin role
// @route   DELETE /api/management/organizations/:id/admins/:userId
// @access  Private (Management / Admin)
const removeOrgAdmin = async (req, res) => {
  try {
    const { id, userId } = req.params;

    const org = await Organization.findById(id);
    if (!org) {
      return res.status(404).json({ success: false, message: 'Organization not found.' });
    }

    const membership = await OrganizationMembership.findOne({
      user: userId,
      organization: id
    });

    if (!membership || membership.role !== 'admin') {
      return res.status(404).json({ success: false, message: 'User is not an administrator of this organization.' });
    }

    membership.role = 'member';
    membership.permissions = membership.permissions.filter(p => !['manage_organization', 'post_as_organization', 'manage_department_members'].includes(p));
    await membership.save();

    await Notification.create({
      recipient: userId,
      sender: req.user._id,
      type: 'system',
      title: 'Organization Admin Role Revoked',
      message: `Your administrator permissions for ${org.name} have been revoked.`,
      relatedModel: 'Organization',
      relatedId: org._id
    }).catch(() => {});

    await logAuditEvent({
      actorId: req.user._id,
      action: 'ORG_ADMIN_REMOVED',
      targetType: 'User',
      targetId: new mongoose.Types.ObjectId(userId),
      organizationId: org._id,
      metadata: { organizationName: org.name },
      req
    });

    return res.status(200).json({
      success: true,
      message: `Organization Administrator role removed successfully.`,
      membership
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Eligible Staff Members for Org Admin Assignment
// @route   GET /api/management/staff
// @access  Private (Management / Admin)
const getEligibleStaff = async (req, res) => {
  try {
    const staff = await User.find({
      role: { $in: ['staff', 'faculty'] },
      isActive: true
    })
      .select('fullName email role department titleOrDesignation avatarUrl')
      .sort({ fullName: 1 });

    return res.status(200).json({
      success: true,
      count: staff.length,
      staff
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Institutional Audit Logs
// @route   GET /api/management/audit-logs
// @access  Private (Management / Admin)
const getManagementAuditLogs = async (req, res) => {
  try {
    const { action, targetType, page = 1, limit = 25 } = req.query;
    const filter = {};

    if (action && action !== 'all') filter.action = action;
    if (targetType && targetType !== 'all') filter.targetType = targetType;

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const total = await AuditLog.countDocuments(filter);

    const logs = await AuditLog.find(filter)
      .populate('actor', 'fullName email role avatarUrl')
      .populate('organization', 'name code type')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    return res.status(200).json({
      success: true,
      total,
      page: parseInt(page),
      pages: Math.ceil(total / parseInt(limit)),
      logs
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  getOverview,
  getManagementOrganizations,
  createDepartment,
  getDepartments,
  createClub,
  updateManagementOrganization,
  toggleOrganizationStatus,
  assignOrgAdmin,
  removeOrgAdmin,
  getEligibleStaff,
  getManagementAuditLogs
};
