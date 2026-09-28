const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    // Account Type: 'individual' (Student, Faculty, Alumni) or 'organization' (Department, Club, Placement Cell, Management)
    // Account Type: 'individual' (Student, Faculty, Alumni), 'organization' (Department, Club, Placement Cell, Management), or 'admin'
    accountCategory: {
      type: String,
      enum: ['individual', 'organization'],
      enum: ['individual', 'organization', 'admin'],
      default: 'individual',
      lowercase: true,
      required: true
    },
    role: {
      type: String,
      enum: ['student', 'staff', 'faculty', 'alumni', 'admin'],
      default: 'student',
      lowercase: true,
      required: true
    },
    // Individual User Details
    firstName: {
      type: String,
      trim: true
    },
    middleName: {
      type: String,
      trim: true,
      default: ''
    },
    lastName: {
      type: String,
      trim: true
    },
    fullName: {
      type: String,
      required: [true, 'Please provide full name or organization name'],
      trim: true
    },
    // Date of Birth
    dob: {
      type: Date
    },
    // 10-Digit Mobile Number
    phoneNumber: {
      type: String,
      required: [true, 'Please provide a 10-digit mobile number'],
      trim: true
    },
    // Institutional Credentials
    email: {
      type: String,
      required: [true, 'Please provide official email address'],
      unique: true,
      lowercase: true,
      trim: true
    },
    // Organization-Specific Head of Department (HOD) / In-Charge Official Email
    hodEmail: {
      type: String,
      lowercase: true,
      trim: true,
      default: ''
    },
    password: {
      type: String,
      required: [true, 'Please provide a secure password'],
      minlength: 6
    },
    collegeName: {
      type: String,
      default: 'PSG College of Arts and Science'
    },
    department: {
      type: String,
      trim: true
    },
    departmentCode: {
      type: String,
      trim: true
    },
    joinYear: {
      type: Number
    },
    rollNo: {
      type: String,
      trim: true
    },
    username: {
      type: String,
      trim: true,
      lowercase: true,
      unique: true,
      sparse: true
    },
    titleOrDesignation: {
      type: String,
      default: 'Academic Member'
    },
    bio: {
      type: String,
      default: ''
    },
    // Online Presence
    isOnline: {
      type: Boolean,
      default: false
    },
    lastSeen: {
      type: Date,
      default: Date.now
    },
    // User Profile Customization
    currentStatus: {
      type: String,
      default: 'Exploring Campus Opportunities'
    },
    skills: [
      {
        type: String,
        trim: true
      }
    ],
    interests: [
      {
        type: String,
        trim: true
      }
    ],
    achievements: [
      {
        title: { type: String, trim: true },
        date: { type: String, trim: true },
        description: { type: String, trim: true }
      }
    ],
    education: [
      {
        institution: { type: String, trim: true },
        degree: { type: String, trim: true },
        year: { type: String, trim: true }
      }
    ],
    professional: {
      role: { type: String, trim: true, default: '' },
      company: { type: String, trim: true, default: '' },
      linkedinUrl: { type: String, trim: true, default: '' },
      githubUrl: { type: String, trim: true, default: '' },
      portfolioUrl: { type: String, trim: true, default: '' }
    },
    followers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }
    ],
    following: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }
    ],
    // Independent manual follow tracking to preserve follows across connection lifecycles
    manualFollowers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }
    ],
    manualFollowing: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }
    ],
    profileVisibility: {
      type: String,
      enum: ['public', 'college_only', 'connections_only'],
      default: 'college_only'
    },
    savedPosts: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Post'
      }
    ],
    isVerifiedDomain: {
      type: Boolean,
      default: false
    },
    // Account Status & Activation
    isActive: {
      type: Boolean,
      default: true
    },
    // Email Verification
    isEmailVerified: {
      type: Boolean,
      default: false
    },
    verificationCode: {
      type: String
    },
    verificationCodeExpires: {
      type: Date
    },
    // Password Reset
    resetPasswordCode: {
      type: String
    },
    resetPasswordExpires: {
      type: Date
    },
    avatarUrl: {
      type: String
    },
    coverUrl: {
      type: String,
      default: ''
    },
    connectionsCount: {
      type: Number,
      default: 0
    },
    blockedUsers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }
    ],
    alumniMuteGeneralChats: {
      type: Boolean,
      default: true
    },
    isMentorAvailable: {
      type: Boolean,
      default: true
    },
    privacySettings: {
      profileVisibility: {
        type: String,
        enum: ['public', 'college_only', 'connections_only'],
        default: 'college_only'
      },
      messagePermissions: {
        type: String,
        enum: ['everyone', 'anyone', 'connections_only', 'only_connected', 'department_only', 'none'],
        default: 'everyone'
      },
      whoCanMessage: {
        type: String,
        enum: ['everyone', 'anyone', 'connections_only', 'only_connected', 'department_only', 'none'],
        default: 'everyone'
      },
      connectionPermissions: {
        type: String,
        enum: ['everyone', 'department_only', 'none'],
        default: 'everyone'
      },
      searchVisibility: {
        type: Boolean,
        default: true
      }
    },
    notificationSettings: {
      messageNotifications: {
        type: Boolean,
        default: true
      },
      communityNotifications: {
        type: Boolean,
        default: true
      },
      socialNotifications: {
        type: Boolean,
        default: true
      },
      likes: {
        type: Boolean,
        default: true
      },
      comments: {
        type: Boolean,
        default: true
      },
      mentions: {
        type: Boolean,
        default: true
      },
      connections: {
        type: Boolean,
        default: true
      },
      messages: {
        type: Boolean,
        default: true
      },
      groups: {
        type: Boolean,
        default: true
      },
      discussions: {
        type: Boolean,
        default: true
      },
      calls: {
        type: Boolean,
        default: true
      },
      events: {
        type: Boolean,
        default: true
      }
    },
    tokenVersion: {
      type: Number,
      default: 1
    },
    recentSearches: [
      {
        query: { type: String, trim: true },
        searchedAt: { type: Date, default: Date.now }
      }
    ],
    activeSessions: [
      {
        sessionId: { type: String, trim: true },
        device: { type: String, default: 'Web Browser' },
        browser: { type: String, default: 'Chrome' },
        ip: { type: String, default: '127.0.0.1' },
        userAgent: { type: String, default: '' },
        createdAt: { type: Date, default: Date.now },
        lastActive: { type: Date, default: Date.now },
        tokenVersion: { type: Number, default: 1 }
      }
    ]
  },
  {
    timestamps: true
  }
);

userSchema.index({ role: 1, department: 1, isActive: 1 });
userSchema.index({ 'privacySettings.searchVisibility': 1, isActive: 1 });


// Method to return safe public user payload without sensitive fields
userSchema.methods.toAuthJSON = function () {
  return {
    _id: this._id,
    accountCategory: this.accountCategory,
    role: this.role,
    firstName: this.firstName,
    middleName: this.middleName,
    lastName: this.lastName,
    fullName: this.fullName,
    dob: this.dob,
    phoneNumber: this.phoneNumber,
    email: this.email,
    hodEmail: this.hodEmail,
    collegeName: this.collegeName,
    department: this.department,
    departmentCode: this.departmentCode,
    joinYear: this.joinYear,
    rollNo: this.rollNo,
    username: this.username || (this.rollNo ? this.rollNo.toLowerCase() : (this.email ? this.email.split('@')[0].toLowerCase() : 'user')),
    titleOrDesignation: this.titleOrDesignation,
    bio: this.bio,
    currentStatus: this.currentStatus,
    skills: this.skills || [],
    interests: this.interests || [],
    achievements: this.achievements || [],
    education: this.education || [],
    professional: this.professional || {},
    followersCount: this.followers ? this.followers.length : 0,
    followingCount: this.following ? this.following.length : 0,
    profileVisibility: this.privacySettings?.profileVisibility || this.profileVisibility || 'college_only',
    privacySettings: this.privacySettings || {
      profileVisibility: 'college_only',
      messagePermissions: 'everyone',
      connectionPermissions: 'everyone',
      searchVisibility: true
    },
    notificationSettings: this.notificationSettings || {
      messageNotifications: true,
      communityNotifications: true,
      socialNotifications: true,
      likes: true,
      comments: true,
      mentions: true,
      connections: true,
      messages: true,
      groups: true,
      discussions: true,
      calls: true,
      events: true
    },
    isVerifiedDomain: this.isVerifiedDomain,
    isMentorAvailable: this.isMentorAvailable !== false,
    isActive: this.isActive !== false,
    isEmailVerified: this.isEmailVerified,
    avatarUrl: this.avatarUrl,
    coverUrl: this.coverUrl || '',
    connectionsCount: this.connectionsCount || 0,
    createdAt: this.createdAt
  };
};

module.exports = mongoose.model('User', userSchema);
