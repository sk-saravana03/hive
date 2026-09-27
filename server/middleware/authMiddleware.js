const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');

const protect = async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer')
  ) {
    try {
      token = req.headers.authorization.split(' ')[1];
      const decoded = jwt.verify(token, process.env.JWT_SECRET || 'hive_college_secret_key_2026');

      if (mongoose.connection.readyState !== 1) {
        return res.status(503).json({ success: false, message: 'Database reconnecting, please retry in a moment.' });
      }

      req.user = await User.findById(decoded.id).select('-password');
      if (!req.user) {
        return res.status(401).json({ success: false, message: 'User account not found' });
      }

      if (req.user.isActive === false) {
        return res.status(403).json({
          success: false,
          message: 'Account is deactivated. Please contact campus administration.'
        });
      }

      // Token Version & Session Revocation Verification
      if (decoded.tokenVersion !== undefined && req.user.tokenVersion !== undefined) {
        if (decoded.tokenVersion !== req.user.tokenVersion) {
          return res.status(401).json({
            success: false,
            message: 'Session revoked or expired. Please log in again.'
          });
        }
      }

      if (decoded.sessionId && Array.isArray(req.user.activeSessions) && req.user.activeSessions.length > 0) {
        const sessionExists = req.user.activeSessions.some(s => s.sessionId === decoded.sessionId);
        if (!sessionExists) {
          return res.status(401).json({
            success: false,
            message: 'Session revoked. Please log in again.'
          });
        }
      }

      req.sessionId = decoded.sessionId || null;
      return next();
    } catch (error) {
      if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
        return res.status(401).json({ success: false, message: 'Not authorized, session expired or invalid' });
      }
      console.error('JWT Auth Middleware Error:', error.message);
      return res.status(500).json({ success: false, message: 'Authentication service temporarily unavailable' });
    }
  }

  if (!token) {
    return res.status(401).json({ success: false, message: 'Not authorized, no authentication token provided' });
  }
};

module.exports = { protect };
