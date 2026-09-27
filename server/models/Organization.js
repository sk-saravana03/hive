const mongoose = require('mongoose');

const organizationSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Organization name is required'],
      unique: true,
      trim: true
    },
    code: {
      type: String,
      required: [true, 'Organization code is required'],
      unique: true,
      trim: true,
      uppercase: true
    },
    type: {
      type: String,
      enum: ['department', 'club', 'placement', 'institutional', 'management'],
      required: true,
      default: 'department'
    },
    description: {
      type: String,
      trim: true,
      default: ''
    },
    headOfOrganization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    isOfficial: {
      type: Boolean,
      default: true
    },
    avatarUrl: {
      type: String,
      default: 'https://api.dicebear.com/7.x/identicon/svg?seed=org_default'
    },
    bannerUrl: {
      type: String,
      default: ''
    },
    department: {
      type: String,
      default: ''
    },
    membersCount: {
      type: Number,
      default: 0
    },
    status: {
      type: String,
      enum: ['active', 'archived'],
      default: 'active'
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model('Organization', organizationSchema);

