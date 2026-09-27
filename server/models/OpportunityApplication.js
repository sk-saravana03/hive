const mongoose = require('mongoose');

const opportunityApplicationSchema = new mongoose.Schema(
  {
    opportunity: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AlumniOpportunity',
      required: true
    },
    applicant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    applicantName: {
      type: String,
      required: true
    },
    applicantEmail: {
      type: String,
      required: true
    },
    applicantDepartment: {
      type: String,
      default: ''
    },
    resumeUrl: {
      type: String,
      trim: true,
      default: ''
    },
    coverLetter: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: ''
    },
    status: {
      type: String,
      enum: ['pending', 'reviewing', 'shortlisted', 'rejected', 'accepted', 'withdrawn'],
      default: 'pending'
    },
    notes: {
      type: String,
      trim: true,
      default: ''
    }
  },
  {
    timestamps: true
  }
);

// Compound unique index to prevent duplicate applications by the same user to the same opportunity
opportunityApplicationSchema.index({ opportunity: 1, applicant: 1 }, { unique: true });

module.exports = mongoose.model('OpportunityApplication', opportunityApplicationSchema);

