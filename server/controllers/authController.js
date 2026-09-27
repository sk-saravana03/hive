const User = require('../models/User');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { parseCollegeEmail } = require('../utils/emailParser');
const { detectUserRole } = require('../utils/roleDetector');
const { logSecurityEvent } = require('../utils/auditLogger');
const mongoose = require('mongoose');

// Helper to generate JWT Token
const generateToken = (userId, tokenVersion = 1, sessionId = null) => {
  const payload = { id: userId, tokenVersion };
  if (sessionId) payload.sessionId = sessionId;
  return jwt.sign(
    payload,
    process.env.JWT_SECRET || 'hive_college_secret_key_2026',
    { expiresIn: '30d' }
  );
};

// Helper to track active user session and create JWT token
const createSessionAndToken = async (user, req) => {
  const sessionId = 'sess_' + new mongoose.Types.ObjectId().toString();
  const userAgent = (req && req.headers) ? (req.headers['user-agent'] || '') : '';
  const ip = (req && (req.ip || req.connection?.remoteAddress)) || '127.0.0.1';

  let device = 'Web Browser';
  let browser = 'Chrome';
  if (userAgent.includes('Mobile') || userAgent.includes('Android') || userAgent.includes('iPhone')) {
    device = 'Mobile Device';
  } else if (userAgent.includes('Macintosh')) {
    device = 'Mac Workstation';
  } else if (userAgent.includes('Windows')) {
    device = 'Windows PC';
  }

  if (userAgent.includes('Firefox')) browser = 'Firefox';
  else if (userAgent.includes('Safari') && !userAgent.includes('Chrome')) browser = 'Safari';
  else if (userAgent.includes('Edg')) browser = 'Edge';

  const newSession = {
    sessionId,
    device,
    browser,
    ip,
    userAgent,
    createdAt: new Date(),
    lastActive: new Date(),
    tokenVersion: user.tokenVersion || 1
  };

  if (!Array.isArray(user.activeSessions)) {
    user.activeSessions = [];
  }
  user.activeSessions.push(newSession);
  if (user.activeSessions.length > 10) {
    user.activeSessions = user.activeSessions.slice(-10);
  }
  await user.save();

  const token = generateToken(user._id, user.tokenVersion || 1, sessionId);
  return { token, sessionId };
};

// Check if MongoDB connection is ready
const isDbConnected = () => {
  return mongoose.connection.readyState === 1;
};

// @desc    Parse college email and return academic details
// @route   POST /api/auth/parse-email
// @access  Public
const parseEmail = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ success: false, message: 'Email is required' });
    }

    const parsed = parseCollegeEmail(email);
    const roleInfo = detectUserRole(email);
    return res.status(200).json({
      success: true,
      data: {
        ...parsed,
        role: roleInfo.role,
        roleLabel: roleInfo.label,
        accountTypeLabel: roleInfo.label,
        isInstitutional: roleInfo.isInstitutional
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || 'Server error parsing email'
    });
  }
};

// @desc    Register a new user or department/club organization
// @route   POST /api/auth/register
// @access  Public
const register = async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({
        success: false,
        message: 'Database is connecting... Please ensure your IP is added to MongoDB Atlas Network Access (0.0.0.0/0) or local MongoDB is running.'
      });
    }

    const {
      accountCategory,
      role,
      firstName,
      middleName,
      lastName,
      fullName,
      dob,
      phoneNumber,
      email,
      hodEmail,
      password,
      department,
      titleOrDesignation,
      bio,
      avatarUrl
    } = req.body;

    const isOrg = accountCategory === 'organization';

    if (!email || !email.trim()) {
      return res.status(400).json({ success: false, message: 'Email address is required.' });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const userAvatarUrl = avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${encodeURIComponent(normalizedEmail)}`;
    const parsedEmail = parseCollegeEmail(normalizedEmail);
    const roleDetection = detectUserRole(normalizedEmail);

    if (!roleDetection.isValid) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid email address.'
      });
    }

    // Role Security: Reject attempts to supply non-canonical roles (e.g. 'hod', 'dean')
    if (role) {
      const lowerRole = role.toString().toLowerCase().trim();
      const forbiddenExplicitRoles = ['hod', 'dean', 'principal', 'management', 'head'];
      if (forbiddenExplicitRoles.includes(lowerRole)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid role requested. HOD and organizational leadership responsibilities are managed within community spaces, not through registration.'
        });
      }
    }

    // 1. Validate Phone Number (Strict 10 digits starting with 6,7,8,9)
    const phoneRegex = /^[6-9]\d{9}$/;
    if (!phoneNumber || !phoneRegex.test(phoneNumber.trim())) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid 10-digit mobile number starting with 6, 7, 8, or 9.'
      });
    }

    // 2. Validate Password Length
    if (!password || password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters long.'
      });
    }

    // 3. Compute and Validate Names
    let computedFullName = '';
    if (isOrg) {
      computedFullName = fullName ? fullName.trim() : (department ? department.trim() : 'Organization Node');
      if (!computedFullName) {
        return res.status(400).json({
          success: false,
          message: 'Please enter the official Department or Organization name.'
        });
      }

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!hodEmail || !emailRegex.test(hodEmail.trim())) {
        return res.status(400).json({
          success: false,
          message: "Please provide a valid Head of Department (HOD) or In-Charge's official email address."
        });
      }

      // Organizations must be registered under institutional domains
      if (!roleDetection.isInstitutional) {
        return res.status(400).json({
          success: false,
          message: 'Organization registration requires an authorized institution email address (*.psgcas.ac.in or .ac.in / .edu).'
        });
      }
    } else {
      if (!firstName || !firstName.trim() || !lastName || !lastName.trim()) {
        return res.status(400).json({
          success: false,
          message: 'Please provide both First Name and Last Name.'
        });
      }
      computedFullName = `${firstName.trim()} ${middleName ? middleName.trim() + ' ' : ''}${lastName.trim()}`.trim();
    }

    // 4. Duplicate Email Verification
    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'An account with this email address already exists.'
      });
    }

    // Hash Password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const finalDepartment = department || parsedEmail.departmentName || '';
    const finalDepartmentCode = parsedEmail.departmentCode || '';
    const finalJoinYear = parsedEmail.joinYear || null;
    const finalRollNo = parsedEmail.rollNo || '';
    const isVerifiedDomain = parsedEmail.isCollegeDomain || false;

    // Generate 6-digit Email Verification Code
    const verificationCode = Math.floor(100000 + Math.random() * 900000).toString();
    const verificationCodeExpires = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours
    let baseUsername = (normalizedEmail.split('@')[0]).toLowerCase().replace(/[^a-z0-9_.]/g, '') || 'user';
    let finalUsername = baseUsername;
    let usernameSuffix = 1;
    while (await User.exists({ username: finalUsername })) {
      finalUsername = `${baseUsername}_${usernameSuffix++}`;
    }

    // Automatic role assignment based on email:
    // - Institutional domain with roll number -> student
    // - Institutional domain with named email -> staff (representing staff and faculty)
    // - Non-institutional / personal domain -> alumni
    // Client-supplied role (such as 'admin') is strictly ignored and overridden.
    const assignedRole = isOrg ? 'staff' : roleDetection.role;

    const defaultDesignation = assignedRole === 'student'
      ? 'Student'
      : assignedRole === 'staff'
      ? 'Staff Member'
      : 'Alumni Member';
    const finalTitle = titleOrDesignation || defaultDesignation;

    const user = await User.create({
      accountCategory: isOrg ? 'organization' : 'individual',
      role: assignedRole,
      firstName: firstName ? firstName.trim() : '',
      middleName: middleName ? middleName.trim() : '',
      lastName: lastName ? lastName.trim() : '',
      fullName: computedFullName,
      dob: dob ? new Date(dob) : undefined,
      phoneNumber: phoneNumber.trim(),
      email: normalizedEmail,
      username: finalUsername,
      hodEmail: hodEmail ? hodEmail.toLowerCase().trim() : '',
      password: hashedPassword,
      collegeName: 'PSG College of Arts and Science',
      department: finalDepartment,
      departmentCode: finalDepartmentCode,
      joinYear: finalJoinYear,
      rollNo: finalRollNo,
      titleOrDesignation: finalTitle,
      bio: bio || '',
      isVerifiedDomain,
      isActive: true,
      isEmailVerified: false,
      verificationCode,
      verificationCodeExpires,
      avatarUrl: userAvatarUrl
    });

    // Auto-link Student/Staff to their Department Organization
    if (finalDepartment) {
      try {
        const Organization = require('../models/Organization');
        const OrganizationMembership = require('../models/OrganizationMembership');
        let deptOrg = await Organization.findOne({
          $or: [
            { name: new RegExp(`^${finalDepartment.trim()}$`, 'i') },
            { department: new RegExp(`^${finalDepartment.trim()}$`, 'i') }
          ]
        });

        if (!deptOrg) {
          deptOrg = await Organization.create({
            name: `${finalDepartment.trim()} Department`,
            code: (finalDepartmentCode || finalDepartment.slice(0, 4)).toUpperCase(),
            type: 'department',
            department: finalDepartment.trim(),
            isOfficial: true
          });
        }

        if (deptOrg) {
          await OrganizationMembership.create({
            user: user._id,
            organization: deptOrg._id,
            role: 'member',
            status: 'active'
          }).catch(() => {});
        }
      } catch (orgErr) {
        console.warn('Auto-linking department organization warning:', orgErr.message);
      }
    }

    const { token } = await createSessionAndToken(user, req);

    return res.status(201).json({
      success: true,
      message: 'Account registered successfully! Please verify your email with the 6-digit verification code.',
      token,
      user: user.toAuthJSON(),
      verificationCode, // Provided for instant verification in institutional environment
      parsedEmail
    });
  } catch (error) {
    console.error('Registration Error:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Server error during registration'
    });
  }
};

// @desc    Verify user email with 6-digit OTP code
// @route   POST /api/auth/verify-email
// @access  Public / Private
const verifyEmail = async (req, res) => {
  try {
    const { email, code } = req.body;

    let targetEmail = email;
    if (!targetEmail && req.user) {
      targetEmail = req.user.email;
    }

    if (!targetEmail || !code) {
      return res.status(400).json({
        success: false,
        message: 'Please provide both email address and 6-digit verification code.'
      });
    }

    const user = await User.findOne({ email: targetEmail.toLowerCase().trim() });
    if (!user) {
      return res.status(404).json({ success: false, message: 'User account not found.' });
    }

    if (user.isEmailVerified) {
      return res.status(200).json({
        success: true,
        message: 'Email is already verified.',
        user: user.toAuthJSON()
      });
    }

    if (!user.verificationCode || user.verificationCode !== code.toString().trim()) {
      return res.status(400).json({
        success: false,
        message: 'Invalid verification code. Please check and try again.'
      });
    }

    if (user.verificationCodeExpires && user.verificationCodeExpires < Date.now()) {
      return res.status(400).json({
        success: false,
        message: 'Verification code has expired. Please request a new code.'
      });
    }

    user.isEmailVerified = true;
    user.verificationCode = undefined;
    user.verificationCodeExpires = undefined;
    await user.save();

    return res.status(200).json({
      success: true,
      message: 'Email address verified successfully!',
      user: user.toAuthJSON()
    });
  } catch (error) {
    console.error('Verify Email Error:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Resend Email Verification Code
// @route   POST /api/auth/resend-verification
// @access  Public / Private
const resendVerification = async (req, res) => {
  try {
    const { email } = req.body;
    let targetEmail = email || (req.user && req.user.email);

    if (!targetEmail) {
      return res.status(400).json({ success: false, message: 'Email address is required.' });
    }

    const user = await User.findOne({ email: targetEmail.toLowerCase().trim() });
    if (!user) {
      return res.status(404).json({ success: false, message: 'User account not found.' });
    }

    if (user.isEmailVerified) {
      return res.status(400).json({ success: false, message: 'Account email is already verified.' });
    }

    const newCode = Math.floor(100000 + Math.random() * 900000).toString();
    user.verificationCode = newCode;
    user.verificationCodeExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await user.save();

    return res.status(200).json({
      success: true,
      message: 'New 6-digit verification code sent to your email.',
      verificationCode: newCode
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Request Password Reset OTP Code
// @route   POST /api/auth/forgot-password
// @access  Public
const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ success: false, message: 'Email address is required.' });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'No registered Hive account found with this institutional email.'
      });
    }

    const resetCode = Math.floor(100000 + Math.random() * 900000).toString();
    user.resetPasswordCode = resetCode;
    user.resetPasswordExpires = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes
    await user.save();

    return res.status(200).json({
      success: true,
      message: 'A 6-digit password reset verification code has been generated.',
      resetCode // Included for local campus network access
    });
  } catch (error) {
    console.error('Forgot Password Error:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Reset Password with 6-digit OTP Code
// @route   POST /api/auth/reset-password
// @access  Public
const resetPassword = async (req, res) => {
  try {
    const { email, code, newPassword } = req.body;

    if (!email || !code || !newPassword) {
      return res.status(400).json({
        success: false,
        message: 'Please provide email, 6-digit verification code, and your new password.'
      });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'New password must be at least 6 characters long.'
      });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user) {
      return res.status(404).json({ success: false, message: 'Account not found.' });
    }

    if (!user.resetPasswordCode || user.resetPasswordCode !== code.toString().trim()) {
      return res.status(400).json({
        success: false,
        message: 'Invalid or incorrect reset verification code.'
      });
    }

    if (user.resetPasswordExpires && user.resetPasswordExpires < Date.now()) {
      return res.status(400).json({
        success: false,
        message: 'Reset verification code has expired. Please request a new code.'
      });
    }

    // Hash new password
    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(newPassword, salt);
    user.resetPasswordCode = undefined;
    user.resetPasswordExpires = undefined;
    await user.save();

    return res.status(200).json({
      success: true,
      message: 'Password reset successfully! You can now log in with your new password.'
    });
  } catch (error) {
    console.error('Reset Password Error:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Login user or organization
// @route   POST /api/auth/login
// @access  Public
const login = async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({
        success: false,
        message: 'Database is connecting... Please ensure your IP is added to MongoDB Atlas Network Access (0.0.0.0/0) or local MongoDB is running.'
      });
    }

    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide both email address and password.'
      });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user) {
      await logSecurityEvent({
        eventType: 'LOGIN_FAILED',
        email: email.toLowerCase().trim(),
        req,
        severity: 'warning',
        details: 'Failed login attempt: Email not registered.'
      });

      return res.status(401).json({
        success: false,
        message: 'Invalid email or password. Please check your credentials or register.'
      });
    }

    // Check Account Deactivation
    if (user.isActive === false) {
      return res.status(403).json({
        success: false,
        message: 'Your account is deactivated. Please contact college administration or reactivate your account.'
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      await logSecurityEvent({
        eventType: 'LOGIN_FAILED',
        userId: user._id,
        email: user.email,
        req,
        severity: 'warning',
        details: 'Failed login attempt: Incorrect password.'
      });

      return res.status(401).json({
        success: false,
        message: 'Invalid email or password. Please check your credentials.'
      });
    }

    const { token } = await createSessionAndToken(user, req);

    await logSecurityEvent({
      eventType: 'LOGIN_SUCCESS',
      userId: user._id,
      email: user.email,
      req,
      severity: 'info',
      details: 'User authenticated successfully.'
    });

    return res.status(200).json({
      success: true,
      message: 'Logged in successfully!',
      token,
      user: user.toAuthJSON()
    });
  } catch (error) {
    console.error('Login Error:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Server error during authentication'
    });
  }
};

// @desc    Google OAuth Sign In & Auto-Registration
// @route   POST /api/auth/google
// @access  Public
const googleAuth = async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({
        success: false,
        message: 'Database is connecting... Please ensure your IP is added to MongoDB Atlas Network Access (0.0.0.0/0) or local MongoDB is running.'
      });
    }

    const { credential, email: mockEmail, name: mockName, picture: mockPicture, role: requestedRole, accountCategory: requestedCategory } = req.body;

    let email = mockEmail;
    let name = mockName;
    let picture = mockPicture;

    if (!email) {
      return res.status(400).json({
        success: false,
        message: 'Google authentication failed: Email address is required.'
      });
    }

    let user = await User.findOne({ email: email.toLowerCase().trim() });

    if (!user) {
      const parsedEmail = parseCollegeEmail(email);
      const randomPassword = await bcrypt.hash(Math.random().toString(36).slice(-8), 10);

      user = await User.create({
        accountCategory: 'individual',
        role: 'student',
        accountCategory: requestedCategory || 'individual',
        role: requestedRole || 'student',
        fullName: name || 'Academic Student',
        phoneNumber: '9876543210',
        email: email.toLowerCase().trim(),
        password: randomPassword,
        collegeName: 'PSG College of Arts and Science',
        department: parsedEmail.departmentName || 'Computer Applications',
        departmentCode: parsedEmail.departmentCode || 'MCA',
        joinYear: parsedEmail.joinYear || new Date().getFullYear(),
        rollNo: parsedEmail.rollNo || '001',
        titleOrDesignation: 'Student',
        isVerifiedDomain: parsedEmail.isCollegeDomain || false,
        isActive: true,
        isEmailVerified: true,
        avatarUrl: picture || `https://api.dicebear.com/7.x/identicon/svg?seed=${encodeURIComponent(email)}`
      });
    } else if (requestedRole) {
      user.role = requestedRole;
      if (requestedCategory) user.accountCategory = requestedCategory;
      await user.save();
    }

    if (user.isActive === false) {
      return res.status(403).json({
        success: false,
        message: 'Your account is deactivated. Please contact college administration to reactivate.'
      });
    }

    const { token } = await createSessionAndToken(user, req);

    return res.status(200).json({
      success: true,
      message: 'Authenticated successfully via Google Workspace!',
      token,
      user: user.toAuthJSON()
    });
  } catch (error) {
    console.error('Google Auth Error:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Server error during Google Authentication'
    });
  }
};

// @desc    Get current user profile
// @route   GET /api/auth/me
// @access  Private
const getMe = async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({
        success: false,
        message: 'Database is connecting...'
      });
    }

    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'User account not found in database'
      });
    }

    return res.status(200).json({
      success: true,
      user: req.user.toAuthJSON()
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Demo Quick Login for Development Testing
// @route   POST /api/auth/demo-login
// @access  Public
const demoLogin = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ success: false, message: 'Email address is required.' });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user) {
      return res.status(404).json({ success: false, message: `Demo user ${email} not found in database. Run seed script.` });
    }

    const { token } = await createSessionAndToken(user, req);

    return res.status(200).json({
      success: true,
      message: `Logged in as demo user ${user.fullName}`,
      token,
      user: user.toAuthJSON()
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  parseEmail,
  register,
  verifyEmail,
  resendVerification,
  forgotPassword,
  resetPassword,
  login,
  googleAuth,
  getMe,
  demoLogin
};
