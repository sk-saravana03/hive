const mongoose = require('mongoose');

const answerSchema = new mongoose.Schema(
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
    authorAvatar: {
      type: String
    },
    authorRole: {
      type: String,
      default: 'student'
    },
    content: {
      type: String,
      required: [true, 'Answer content is required'],
      trim: true
    },
    upvotes: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }
    ]
  },
  { timestamps: true }
);

const discussionQuestionSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Question title is required'],
      trim: true,
      maxlength: 300
    },
    description: {
      type: String,
      required: [true, 'Question description is required'],
      trim: true
    },
    tags: [
      {
        type: String,
        trim: true,
        lowercase: true
      }
    ],
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    authorName: {
      type: String,
      required: true
    },
    authorAvatar: {
      type: String
    },
    authorRole: {
      type: String,
      default: 'student'
    },
    viewsCount: {
      type: Number,
      default: 0
    },
    upvotes: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }
    ],
    answersCount: {
      type: Number,
      default: 0
    },
    answers: [answerSchema],
    isDeleted: {
      type: Boolean,
      default: false
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model('DiscussionQuestion', discussionQuestionSchema);

