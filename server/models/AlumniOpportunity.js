const mongoose = require('mongoose');

const alumniOpportunitySchema = new mongoose.Schema(
  {
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    authorName: {
      type: String,
      required: true
    },
    authorCompany: {
      type: String,
      default: 'Tech Industry'
    },
    authorRole: {
      type: String,
      default: 'Senior Engineer'
    },
    authorAvatar: {
      type: String
    },
    title: {
      type: String,
      required: [true, 'Opportunity title is required'],
      trim: true,
      maxlength: 120
    },
    company: {
      type: String,
      required: true,
      trim: true
    },
    location: {
      type: String,
      default: 'Coimbatore / Hybrid'
    },
    type: {
      type: String,
      enum: ['referral', 'internship', 'full_time', 'mentorship_cohort'],
      default: 'referral'
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000
    },
    requirements: [
      {
        type: String,
        trim: true
      }
    ],
    applyLinkOrEmail: {
      type: String,
      trim: true
    },
    departmentTarget: {
      type: String,
      default: 'All Departments'
    },
    status: {
      type: String,
      enum: ['published', 'closed', 'archived'],
      default: 'published'
    },
    workMode: {
      type: String,
      enum: ['on_site', 'remote', 'hybrid'],
      default: 'hybrid'
    },
    deadline: {
      type: Date
    },
    applicationsCount: {
      type: Number,
      default: 0
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model('AlumniOpportunity', alumniOpportunitySchema);
