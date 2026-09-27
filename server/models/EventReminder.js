const mongoose = require('mongoose');

const eventReminderSchema = new mongoose.Schema(
  {
    post: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Post',
      required: true,
      index: true
    },
    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      default: null,
      index: true
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    reminderType: {
      type: String,
      enum: ['one_day_before', 'event_day_morning', 'two_hours_before', 'thirty_minutes_before'],
      required: true
    },
    sentAt: {
      type: Date,
      default: Date.now
    }
  },
  {
    timestamps: true
  }
);

// Compound unique index ensuring idempotency — no duplicate reminder per post, user, and stage
eventReminderSchema.index({ post: 1, user: 1, reminderType: 1 }, { unique: true });

module.exports = mongoose.model('EventReminder', eventReminderSchema);
