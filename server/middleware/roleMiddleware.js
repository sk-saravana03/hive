const ChatGroup = require('../models/ChatGroup');

/**
 * Middleware enforcing specific user roles
 * @param  {...string} allowedRoles - List of allowed roles (e.g. 'management', 'hod')
 */
const requireRole = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const userRole = (req.user.role || '').toLowerCase();
    
    // System admin override
    if (userRole === 'admin') {
      return next();
    }

    if (!allowedRoles.map(r => r.toLowerCase()).includes(userRole)) {
      return res.status(403).json({
        success: false,
        message: `Forbidden: Access restricted to ${allowedRoles.join(', ')} roles.`
      });
    }

    return next();
  };
};

/**
 * Middleware scoping HOD operations strictly to their assigned department
 */
const requireDepartmentAccess = () => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const userRole = (req.user.role || '').toLowerCase();
    if (userRole === 'admin' || userRole === 'management') {
      return next();
    }

    if (userRole === 'hod') {
      const targetDepartment = (req.body.department || req.query.department || req.params.department || '').trim();
      const userDepartment = (req.user.department || '').trim();

      if (targetDepartment && userDepartment && targetDepartment.toLowerCase() !== userDepartment.toLowerCase()) {
        return res.status(403).json({
          success: false,
          message: `Forbidden: HOD access is strictly scoped to ${userDepartment}. You cannot perform operations in ${targetDepartment}.`
        });
      }
    }

    return next();
  };
};

/**
 * Middleware checking group membership before allowing group resource/call access
 */
const requireGroupMembership = () => {
  return async (req, res, next) => {
    try {
      if (!req.user) {
        return res.status(401).json({ success: false, message: 'Authentication required' });
      }

      const groupId = req.params.groupId || req.params.id || req.body.groupId;
      if (!groupId) {
        return next();
      }

      const userRole = (req.user.role || '').toLowerCase();
      if (userRole === 'admin' || userRole === 'management') {
        return next();
      }

      const group = await ChatGroup.findById(groupId);
      if (!group) {
        return res.status(404).json({ success: false, message: 'Group not found' });
      }

      const userIdStr = req.user._id.toString();
      const isMember = (group.members || []).some(m => m.toString() === userIdStr);
      const isCreator = group.createdBy && group.createdBy.toString() === userIdStr;

      if (!isMember && !isCreator) {
        return res.status(403).json({
          success: false,
          message: "You don't have permission to access this group or join its call room."
        });
      }

      req.group = group;
      return next();
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  };
};

/**
 * Middleware checking Organization membership & specific permission
 */
const OrganizationMembership = require('../models/OrganizationMembership');
const Organization = require('../models/Organization');

const requireOrganizationPermission = (requiredPermission) => {
  return async (req, res, next) => {
    try {
      if (!req.user) {
        return res.status(401).json({ success: false, message: 'Authentication required' });
      }

      const userRole = (req.user.role || '').toLowerCase();
      if (userRole === 'admin' || userRole === 'management') {
        return next();
      }

      const orgId = req.body.organizationId || req.params.organizationId || req.query.organizationId;
      const deptName = req.body.department || req.params.department || req.query.department;

      // HOD system role override for their assigned department
      if (userRole === 'hod') {
        if (!deptName || !req.user.department || deptName.toLowerCase() === req.user.department.toLowerCase()) {
          return next();
        }
      }

      let organization = null;
      if (orgId) {
        organization = await Organization.findById(orgId);
      } else if (deptName) {
        organization = await Organization.findOne({
          $or: [
            { name: new RegExp(`^${deptName.trim()}$`, 'i') },
            { department: new RegExp(`^${deptName.trim()}$`, 'i') }
          ]
        });
      }

      if (organization) {
        const membership = await OrganizationMembership.findOne({
          user: req.user._id,
          organization: organization._id,
          status: 'active'
        });

        if (membership && (membership.permissions.includes(requiredPermission) || membership.role === 'hod')) {
          req.organization = organization;
          req.organizationMembership = membership;
          return next();
        }
      }

      return res.status(403).json({
        success: false,
        message: 'You do not have permission to create groups in this department.'
      });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  };
};

/**
 * Helper checking if user has Management Organization Membership (role: 'admin' or 'management')
 */
const isManagementUser = async (userId) => {
  if (!userId) return false;
  try {
    const User = require('../models/User');
    const u = await User.findById(userId);
    if (u && (u.role === 'admin' || u.role === 'management')) return true;

    const mgmtOrgs = await Organization.find({
      $or: [
        { type: 'management' },
        { type: 'institutional' },
        { name: new RegExp('management', 'i') },
        { code: 'MGMT' }
      ]
    });

    if (mgmtOrgs.length === 0) return false;

    const mgmtOrgIds = mgmtOrgs.map(o => o._id);
    const membership = await OrganizationMembership.findOne({
      user: userId,
      organization: { $in: mgmtOrgIds },
      status: 'active',
      role: { $in: ['admin', 'management', 'lead'] }
    });

    return !!membership;
  } catch (err) {
    console.error('Error checking isManagementUser:', err);
    return false;
  }
};

/**
 * Helper checking if user is an Organization Admin for a specific organization
 */
const isOrgAdmin = async (userId, orgId) => {
  if (!userId || !orgId) return false;
  try {
    const User = require('../models/User');
    const u = await User.findById(userId);
    if (u && u.role === 'admin') return true;

    const isMgmt = await isManagementUser(userId);
    if (isMgmt) return true;

    const membership = await OrganizationMembership.findOne({
      user: userId,
      organization: orgId,
      status: 'active',
      role: { $in: ['admin', 'management', 'lead'] }
    });

    return !!membership;
  } catch (err) {
    console.error('Error checking isOrgAdmin:', err);
    return false;
  }
};

/**
 * Middleware ensuring user is a System Admin or has Management Organization Admin privileges
 */
const requireManagementAccess = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const userRole = (req.user.role || '').toLowerCase();
    if (userRole === 'admin') {
      return next();
    }

    const isMgmt = await isManagementUser(req.user._id);
    if (isMgmt) {
      return next();
    }

    return res.status(403).json({
      success: false,
      message: 'Forbidden: Management organization administrator privileges required.'
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Middleware ensuring user is authorized to administer a specific Organization
 */
const requireOrgAdminAccess = (paramKey = 'id') => {
  return async (req, res, next) => {
    try {
      if (!req.user) {
        return res.status(401).json({ success: false, message: 'Authentication required' });
      }

      const orgId = req.params[paramKey] || req.body[paramKey] || req.query[paramKey];
      if (!orgId) {
        return res.status(400).json({ success: false, message: 'Organization ID is required' });
      }

      const userRole = (req.user.role || '').toLowerCase();
      if (userRole === 'admin') {
        return next();
      }

      const hasAccess = await isOrgAdmin(req.user._id, orgId);
      if (hasAccess) {
        return next();
      }

      return res.status(403).json({
        success: false,
        message: 'Forbidden: You do not have administrator permissions for this organization.'
      });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  };
};

module.exports = {
  requireRole,
  requireDepartmentAccess,
  requireGroupMembership,
  requireOrganizationPermission,
  isManagementUser,
  isOrgAdmin,
  requireManagementAccess,
  requireOrgAdminAccess
};



