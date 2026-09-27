const mongoose = require('mongoose');

const mentorshipRequestSchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    studentName: {
      type: String,
      required: true
    },
    studentDepartment: {
      type: String,
      default: 'Computer Applications'
    },
    studentRollNo: {
      type: String,
      default: ''
    },
    studentAvatar: {
      type: String
    },
    alumni: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    alumniName: {
      type: String,
      required: true
    },
    topic: {
      type: String,
      enum: [
        'Career Guidance',
        'Resume / Portfolio Review',
        'Mock Interview & Prep',
        'Project Architecture',
        'Referral / Opportunity'
      ],
      default: 'Career Guidance'
    },
    message: {
      type: String,
      required: [true, 'Please provide a guidance question or goal for the alumni mentor.'],
      trim: true,
      maxlength: 1500
    },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'rejected', 'declined', 'cancelled', 'active', 'completed', 'ended'],
      default: 'pending'
    },
    responseNote: {
      type: String,
      default: ''
    },
    respondedAt: {
      type: Date
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model('MentorshipRequest', mentorshipRequestSchema);
