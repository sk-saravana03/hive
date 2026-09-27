const express = require('express');
const router = express.Router();
const {
  register,
  verifyEmail,
  resendVerification,
  forgotPassword,
  resetPassword,
  login,
  googleAuth,
  getMe,
  parseEmail,
  demoLogin
} = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');
const { authLimiter } = require('../middleware/rateLimiter');

router.post('/parse-email', parseEmail);
router.post('/register', authLimiter, register);
router.post('/verify-email', authLimiter, verifyEmail);
router.post('/resend-verification', authLimiter, resendVerification);
router.post('/forgot-password', authLimiter, forgotPassword);
router.post('/reset-password', authLimiter, resetPassword);
router.post('/login', authLimiter, login);
router.post('/demo-login', demoLogin);
router.post('/google', googleAuth);
router.get('/me', protect, getMe);

module.exports = router;
