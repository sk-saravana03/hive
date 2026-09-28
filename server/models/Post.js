const mongoose = require('mongoose');

const postSchema = new mongoose.Schema(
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
    authorHandle: {
      type: String,
      required: true
    },
    authorRole: {
      type: String,
      enum: ['student', 'staff', 'faculty', 'alumni', 'department', 'club', 'management', 'admin'],
      default: 'student'
    },
    authorAvatar: {
      type: String
    },
    content: {
      type: String,
      required: [
        function () {
          return !this.isRepost;
        },
        'Post content cannot be empty'
      ],
      trim: true,
      maxlength: 2000
    },
    isRepost: {
      type: Boolean,
      default: false
    },
    originalPost: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Post',
      default: null
    },
    commentary: {
      type: String,
      trim: true,
      default: ''
    },
    tag: {
      type: String,
      default: 'Campus Update'
    },
    postType: {
      type: String,
      enum: ['general', 'announcement', 'placement', 'achievement', 'department', 'event', 'image', 'video', 'document', 'poll'],
      default: 'general'
    },
    isOfficial: {
      type: Boolean,
      default: false
    },
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization'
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
      ref: 'User'
    },
    department: {
      type: String,
      default: ''
    },
    visibility: {
      type: String,
      enum: ['institution', 'department', 'community', 'personal'],
      default: 'institution'
    },
    community: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Community'
    },
    mediaType: {
      type: String,
      enum: ['none', 'image', 'video'],
      default: 'none'
    },
    mediaUrl: {
      type: String,
      default: ''
    },
    mediaUrls: [
      {
        type: String
      }
    ],
    videoUrl: {
      type: String,
      default: ''
    },
    documents: [
      {
        url: { type: String, required: true },
        filename: { type: String, required: true },
        mimeType: { type: String, default: 'application/pdf' },
        size: { type: Number, default: 0 },
        pageCount: { type: Number, default: 0 },
        pages: [
          {
            pageNumber: { type: Number, required: true },
            previewUrl: { type: String, required: true }
          }
        ]
      }
    ],
    poll: {
      question: { type: String },
      options: [
        {
          optionText: { type: String, required: true },
          votes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
        }
      ],
      expiresAt: { type: Date },
      allowMultiple: { type: Boolean, default: false }
    },
    event: {
      title: { type: String },
      description: { type: String },
      date: { type: String },
      startTime: { type: String },
      endTime: { type: String },
      startDate: { type: Date, index: true },
      endDate: { type: Date, index: true },
      status: {
        type: String,
        enum: ['upcoming', 'started', 'ended', 'archived', 'cancelled'],
        default: 'upcoming'
      },
      location: { type: String },
      organizer: { type: String },
      image: { type: String },
      interestedUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
    },
    isArchived: {
      type: Boolean,
      default: false,
      index: true
    },
    archivedAt: {
      type: Date,
      default: null
    },
    isEdited: {
      type: Boolean,
      default: false
    },
    isDeleted: {
      type: Boolean,
      default: false
    },
    deletedAt: {
      type: Date,
      default: null
    },
    mentions: [
      {
        type: String,
        trim: true
      }
    ],
    hashtags: [
      {
        type: String,
        lowercase: true,
        trim: true
      }
    ],
    structuredMentions: [
      {
        type: { type: String, default: 'mention' },
        userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        targetType: { type: String, enum: ['user', 'community', 'organization'], default: 'user' },
        targetId: { type: String },
        displayName: { type: String },
        handle: { type: String }
      }
    ],
    likes: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }
    ],
    reposts: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }
    ],
    savedBy: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }
    ],
    reports: [
      {
        user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        reason: { type: String, required: true },
        date: { type: Date, default: Date.now }
      }
    ],
    repliesCount: {
      type: Number,
      default: 0
    },
    viewsCount: {
      type: Number,
      default: 1
    },
    sharesCount: {
      type: Number,
      default: 0
    }
  },
  {
    timestamps: true
  }
);

postSchema.index({ createdAt: -1 });
postSchema.index({ author: 1, createdAt: -1 });
postSchema.index({ isDeleted: 1, createdAt: -1 });
postSchema.index({ tags: 1 });

module.exports = mongoose.model('Post', postSchema);
