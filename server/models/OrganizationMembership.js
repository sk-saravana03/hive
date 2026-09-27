const mongoose = require('mongoose');

const organizationMembershipSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true
    },
    role: {
      type: String,
      enum: ['admin', 'faculty', 'student', 'lead', 'member', 'management'],
      required: true,
      default: 'member'
    },
    permissions: [
      {
        type: String,
        enum: [
          'manage_department',
          'create_department_group',
          'manage_department_group',
          'create_department_post',
          'post_as_organization',
          'manage_department_members',
          'create_event',
          'view_department',
          'join_allowed_groups',
          'participate_in_groups',
          'management:create_department',
          'management:create_club',
          'management:manage_institution',
          'manage_organization',
          'create_community'
        ]
      }
    ],
    status: {
      type: String,
      enum: ['active', 'invited', 'pending'],
      default: 'active'
    }
  },
  {
    timestamps: true
  }
);

// Compound index to ensure unique membership per user and organization
organizationMembershipSchema.index({ user: 1, organization: 1 }, { unique: true });

module.exports = mongoose.model('OrganizationMembership', organizationMembershipSchema);
