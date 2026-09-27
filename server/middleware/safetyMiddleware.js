const UserSafetyState = require('../models/UserSafetyState');

/**
 * Retrieves or lazily initializes a user's safety state record
 */
const getOrCreateSafetyState = async (userId) => {
  if (!userId) return null;
  try {
    let state = await UserSafetyState.findOne({ user: userId });
    if (!state) {
      state = await UserSafetyState.create({
        user: userId,
        status: 'active',
        restrictions: {
          canPost: true,
          canComment: true,
          canMessage: true,
          canCreateCommunity: true
        }
      });
    }
    return state;
  } catch (err) {
    console.error('Error fetching UserSafetyState:', err);
    return null;
  }
};

/**
 * Middleware ensuring user is not currently suspended
 */
const assertNotSuspended = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const safetyState = await UserSafetyState.findOne({ user: req.user._id });
    if (safetyState && safetyState.status === 'suspended') {
      // Check if temporary suspension expired
      if (safetyState.suspendedUntil && new Date(safetyState.suspendedUntil) < new Date()) {
        safetyState.status = 'active';
        safetyState.suspendedAt = null;
        safetyState.suspendedUntil = null;
        await safetyState.save();
        return next();
      }

      return res.status(403).json({
        success: false,
        message: 'Account is suspended due to safety policy violations. Access to protected features is restricted.',
        code: 'ACCOUNT_SUSPENDED',
        reason: safetyState.suspensionReason || 'Violation of community trust & safety guidelines'
      });
    }

    return next();
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Middleware asserting user has permission to create posts
 */
const assertCanPost = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const safetyState = await UserSafetyState.findOne({ user: req.user._id });
    if (safetyState) {
      if (safetyState.status === 'suspended') {
        return res.status(403).json({
          success: false,
          message: 'Account is suspended. You cannot create posts.',
          code: 'ACCOUNT_SUSPENDED'
        });
      }

      if (safetyState.restrictions?.canPost === false) {
        // Check if restriction expired
        if (safetyState.restrictedUntil && new Date(safetyState.restrictedUntil) < new Date()) {
          safetyState.restrictions.canPost = true;
          await safetyState.save();
          return next();
        }

        return res.status(403).json({
          success: false,
          message: 'Your account is currently restricted from creating new posts.',
          code: 'RESTRICTED_CANNOT_POST'
        });
      }
    }

    return next();
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Middleware asserting user has permission to add comments
 */
const assertCanComment = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const safetyState = await UserSafetyState.findOne({ user: req.user._id });
    if (safetyState) {
      if (safetyState.status === 'suspended') {
        return res.status(403).json({
          success: false,
          message: 'Account is suspended. You cannot add comments.',
          code: 'ACCOUNT_SUSPENDED'
        });
      }

      if (safetyState.restrictions?.canComment === false) {
        if (safetyState.restrictedUntil && new Date(safetyState.restrictedUntil) < new Date()) {
          safetyState.restrictions.canComment = true;
          await safetyState.save();
          return next();
        }

        return res.status(403).json({
          success: false,
          message: 'Your account is currently restricted from commenting.',
          code: 'RESTRICTED_CANNOT_COMMENT'
        });
      }
    }

    return next();
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Middleware asserting user has permission to send messages
 */
const assertCanMessage = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const safetyState = await UserSafetyState.findOne({ user: req.user._id });
    if (safetyState) {
      if (safetyState.status === 'suspended') {
        return res.status(403).json({
          success: false,
          message: 'Account is suspended. You cannot send messages.',
          code: 'ACCOUNT_SUSPENDED'
        });
      }

      if (safetyState.restrictions?.canMessage === false) {
        if (safetyState.restrictedUntil && new Date(safetyState.restrictedUntil) < new Date()) {
          safetyState.restrictions.canMessage = true;
          await safetyState.save();
          return next();
        }

        return res.status(403).json({
          success: false,
          message: 'Your account is currently restricted from sending messages.',
          code: 'RESTRICTED_CANNOT_MESSAGE'
        });
      }
    }

    return next();
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Middleware asserting user has permission to create communities
 */
const assertCanCreateCommunity = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const safetyState = await UserSafetyState.findOne({ user: req.user._id });
    if (safetyState) {
      if (safetyState.status === 'suspended') {
        return res.status(403).json({
          success: false,
          message: 'Account is suspended. You cannot create communities.',
          code: 'ACCOUNT_SUSPENDED'
        });
      }

      if (safetyState.restrictions?.canCreateCommunity === false) {
        if (safetyState.restrictedUntil && new Date(safetyState.restrictedUntil) < new Date()) {
          safetyState.restrictions.canCreateCommunity = true;
          await safetyState.save();
          return next();
        }

        return res.status(403).json({
          success: false,
          message: 'Your account is currently restricted from creating communities.',
          code: 'RESTRICTED_CANNOT_CREATE_COMMUNITY'
        });
      }
    }

    return next();
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  getOrCreateSafetyState,
  assertNotSuspended,
  assertCanPost,
  assertCanComment,
  assertCanMessage,
  assertCanCreateCommunity
};

