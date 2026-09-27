const mongoose = require('mongoose');

const eventSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true
    },
    description: {
      type: String,
      required: true,
      trim: true
    },
    coverImage: {
      type: String,
      default: ''
    },
    organizer: {
      type: String,
      default: ''
    },
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      default: null,
      index: true
    },
    postedAsType: {
      type: String,
      enum: ['user', 'organization'],
      default: 'user'
    },
    postedAsName: {
      type: String,
      default: ''
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    eventType: {
      type: String,
      enum: ['workshop', 'seminar', 'hackathon', 'cultural', 'sports', 'webinar', 'conference', 'other'],
      default: 'other',
      index: true
    },
    startDate: {
      type: Date,
      default: function() {
        return this.date ? new Date(this.date) : new Date();
      },
      index: true
    },
    endDate: {
      type: Date,
      default: function() {
        const start = this.startDate || (this.date ? new Date(this.date) : new Date());
        return new Date(start.getTime() + 7200000);
      }
    },
    date: {
      type: String,
      default: ''
    },
    time: {
      type: String,
      default: ''
    },
    location: {
      type: String,
      required: true,
      trim: true
    },
    isOnline: {
      type: Boolean,
      default: false
    },
    meetingUrl: {
      type: String,
      default: ''
    },
    visibility: {
      type: String,
      enum: ['institution', 'department', 'organization', 'public', 'restricted'],
      default: 'institution',
      index: true
    },
    department: {
      type: String,
      default: ''
    },
    capacity: {
      type: Number,
      default: 0
    },
    registrationDeadline: {
      type: Date,
      default: null
    },
    status: {
      type: String,
      enum: ['draft', 'published', 'cancelled', 'completed', 'archived'],
      default: 'published',
      index: true
    },
    attendeesCount: {
      type: Number,
      default: 0
    },
    associatedPost: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Post',
      default: null
    }
  },
  {
    timestamps: true
  }
);

eventSchema.index({ title: 'text', description: 'text', location: 'text', organizer: 'text' });

module.exports = mongoose.model('Event', eventSchema);

