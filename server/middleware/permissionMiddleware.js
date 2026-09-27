const { hasPermission } = require('../config/permissions');

/**
 * Express middleware to enforce permission-based authorization
 * @param {string} permission - The permission token required (e.g. 'community:create_department')
 */
const requirePermission = (permission) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    const role = req.user.role;
    if (!hasPermission(role, permission)) {
      return res.status(403).json({
        success: false,
        message: `Forbidden: Your account role (${role}) lacks the required permission [${permission}] to perform this action.`
      });
    }

    next();
  };
};

/**
 * Express middleware to enforce role-based access control
 * @param {...string} allowedRoles - List of allowed roles (e.g. 'admin', 'faculty', 'department')
 */
const requireRole = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    const userRole = (req.user.role || '').toLowerCase();
    if (userRole === 'admin' || allowedRoles.includes(userRole)) {
      return next();
    }

    return res.status(403).json({
      success: false,
      message: `Access denied. Action requires one of the following roles: [${allowedRoles.join(', ')}].`
    });
  };
};

/**
 * Express middleware to restrict route handlers strictly to Admin accounts
 */
const requireAdmin = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ success: false, message: 'Authentication required.' });
  }

  if ((req.user.role || '').toLowerCase() !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'Access denied: Administrator privileges required.'
    });
  }

  next();
};

module.exports = {
  requirePermission,
  requireRole,
  requireAdmin
};
