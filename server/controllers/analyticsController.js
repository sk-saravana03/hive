const mongoose = require('mongoose');
const User = require('../models/User');
const Post = require('../models/Post');
const Comment = require('../models/Comment');
const Connection = require('../models/Connection');
const Organization = require('../models/Organization');
const OrganizationMembership = require('../models/OrganizationMembership');
const ChatGroup = require('../models/ChatGroup');
const Event = require('../models/Event');
const EventRegistration = require('../models/EventRegistration');
const Message = require('../models/Message');
const MentorshipRequest = require('../models/MentorshipRequest');
const AlumniOpportunity = require('../models/AlumniOpportunity');
const OpportunityApplication = require('../models/OpportunityApplication');
const Notification = require('../models/Notification');

// Helper to derive date range from query string
const getStartDateFromPeriod = (period) => {
  const now = new Date();
  switch (period) {
    case '7d':
      return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    case '30d':
      return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    case '90d':
      return new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
    case '1y':
      return new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
    case 'all':
      return new Date(0);
    default:
      return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  }
};

// @desc    Get Personal User Analytics & Dashboard Metrics
// @route   GET /api/analytics/me
// @access  Private
const getUserAnalytics = async (req, res) => {
  try {
    const userId = req.user._id;
    const period = req.query.period || '7d';
    const startDate = getStartDateFromPeriod(period);

    // 1. Network Metrics
    const connectionsCount = await Connection.countDocuments({
      $or: [{ requester: userId }, { recipient: userId }],
      status: 'accepted'
    });

    const pendingConnectionRequestsCount = await Connection.countDocuments({
      recipient: userId,
      status: 'pending'
    });

    // 2. Content & Engagement Metrics (authored by user)
    const userPosts = await Post.find({ author: userId });
    const postsCount = userPosts.length;

    let totalLikesReceived = 0;
    let totalCommentsReceived = 0;
    let totalRepostsReceived = 0;

    userPosts.forEach(p => {
      totalLikesReceived += (p.likes ? p.likes.length : 0);
      totalCommentsReceived += (p.repliesCount || 0);
      totalRepostsReceived += (p.reposts ? p.reposts.length : 0);
    });

    const savedPostsCount = await Post.countDocuments({ savedBy: userId });

    // 3. Messaging Metrics
    const unreadMessagesCount = await Message.countDocuments({
      recipient: userId,
      readBy: { $ne: userId }
    });

    const activeConversations = await Message.distinct('conversationKey', {
      $or: [{ sender: userId }, { recipient: userId }]
    });

    // 4. Community & Organization Memberships
    const orgsJoinedCount = await OrganizationMembership.countDocuments({
      user: userId,
      status: 'active'
    });

    const groupsJoinedCount = await ChatGroup.countDocuments({
      members: userId
    });

    // 5. Events Metrics
    const upcomingEventsCount = await EventRegistration.countDocuments({
      user: userId,
      status: 'registered'
    });

    const createdEventsCount = await Event.countDocuments({
      organizer: userId
    });

    // 6. Professional / Mentorship / Opportunities
    const pendingMentorshipRequestsCount = await MentorshipRequest.countDocuments({
      $or: [{ student: userId }, { mentor: userId }],
      status: 'pending'
    });

    const activeMentorshipsCount = await MentorshipRequest.countDocuments({
      $or: [{ student: userId }, { mentor: userId }],
      status: 'accepted'
    });

    const submittedApplicationsCount = await OpportunityApplication.countDocuments({
      applicant: userId
    });

    const publishedOpportunitiesCount = await AlumniOpportunity.countDocuments({
      author: userId
    });

    // 7. Notification Metrics
    const unreadNotificationsCount = await Notification.countDocuments({
      recipient: userId,
      isRead: false
    });

    // 8. Time-series Activity (Posts created over period)
    const postsInPeriodPipeline = [
      {
        $match: {
          author: new mongoose.Types.ObjectId(userId),
          createdAt: { $gte: startDate }
        }
      },
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m-%d', date: '$createdAt' }
          },
          count: { $sum: 1 },
          likes: { $sum: { $size: { $ifNull: ['$likes', []] } } },
          comments: { $sum: '$repliesCount' }
        }
      },
      { $sort: { _id: 1 } }
    ];

    const activityTimeline = await Post.aggregate(postsInPeriodPipeline);

    return res.status(200).json({
      success: true,
      period,
      metrics: {
        network: {
          connectionsCount,
          pendingRequestsCount: pendingConnectionRequestsCount
        },
        content: {
          postsCount,
          totalLikesReceived,
          totalCommentsReceived,
          totalRepostsReceived,
          savedPostsCount
        },
        messaging: {
          unreadMessagesCount,
          activeConversationsCount: activeConversations.length
        },
        communities: {
          orgsJoinedCount,
          groupsJoinedCount
        },
        events: {
          upcomingEventsCount,
          createdEventsCount
        },
        professional: {
          pendingMentorshipRequestsCount,
          activeMentorshipsCount,
          submittedApplicationsCount,
          publishedOpportunitiesCount
        },
        notifications: {
          unreadNotificationsCount
        }
      },
      activityTimeline
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Organization Analytics & Performance Metrics
// @route   GET /api/analytics/organizations/:organizationId
// @access  Private (Organization Admin)
const getOrganizationAnalytics = async (req, res) => {
  try {
    const { organizationId } = req.params;
    const userId = req.user._id;
    const period = req.query.period || '7d';
    const startDate = getStartDateFromPeriod(period);

    if (!mongoose.Types.ObjectId.isValid(organizationId)) {
      return res.status(400).json({ success: false, message: 'Invalid organization ID.' });
    }

    // Authorization Guard: Verify user is an Org Admin of target organization
    const membership = await OrganizationMembership.findOne({
      user: userId,
      organization: organizationId,
      role: 'admin',
      status: 'active'
    });

    // Fallback: System Administrators have platform-wide access
    if (!membership && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You are not authorized to view analytics for this organization.'
      });
    }

    const orgObjId = new mongoose.Types.ObjectId(organizationId);

    // 1. Member Metrics & Role Breakdown
    const memberRolePipeline = [
      { $match: { organization: orgObjId, status: 'active' } },
      {
        $lookup: {
          from: 'users',
          localField: 'user',
          foreignField: '_id',
          as: 'userDetails'
        }
      },
      { $unwind: '$userDetails' },
      {
        $group: {
          _id: '$userDetails.role',
          count: { $sum: 1 }
        }
      }
    ];

    const roleBreakdownRaw = await OrganizationMembership.aggregate(memberRolePipeline);
    const roleBreakdown = {
      student: 0,
      staff: 0,
      faculty: 0,
      alumni: 0
    };

    let totalMembers = 0;
    roleBreakdownRaw.forEach(item => {
      if (roleBreakdown[item._id] !== undefined) {
        roleBreakdown[item._id] = item.count;
      }
      totalMembers += item.count;
    });

    const newMembersInPeriod = await OrganizationMembership.countDocuments({
      organization: organizationId,
      status: 'active',
      createdAt: { $gte: startDate }
    });

    // 2. Content & Engagement Metrics for Organization
    const orgPosts = await Post.find({
      $or: [
        { organization: organizationId },
        { postedAsType: 'organization', createdBy: userId }
      ]
    });

    const totalPosts = orgPosts.length;
    let totalLikes = 0;
    let totalComments = 0;
    let totalReposts = 0;

    orgPosts.forEach(p => {
      totalLikes += (p.likes ? p.likes.length : 0);
      totalComments += (p.repliesCount || 0);
      totalReposts += (p.reposts ? p.reposts.length : 0);
    });

    // 3. Channels & Groups Metrics
    const totalGroups = await ChatGroup.countDocuments({ organization: organizationId });
    const publicGroups = await ChatGroup.countDocuments({ organization: organizationId, isPrivate: false });
    const privateGroups = await ChatGroup.countDocuments({ organization: organizationId, isPrivate: true });

    const groupsInOrg = await ChatGroup.find({ organization: organizationId }).select('channel');
    const uniqueChannels = new Set(groupsInOrg.map(g => g.channel).filter(Boolean));

    // 4. Events Metrics
    const orgEvents = await Event.find({ organization: organizationId });
    const totalEvents = orgEvents.length;

    let totalRegistrations = 0;
    orgEvents.forEach(e => {
      totalRegistrations += (e.attendeesCount || 0);
    });

    const upcomingEvents = await Event.countDocuments({
      organization: organizationId,
      status: 'upcoming'
    });

    // 5. Activity Time Series over requested period
    const postTrendPipeline = [
      {
        $match: {
          organization: orgObjId,
          createdAt: { $gte: startDate }
        }
      },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          postsCount: { $sum: 1 },
          likesCount: { $sum: { $size: { $ifNull: ['$likes', []] } } },
          commentsCount: { $sum: '$repliesCount' }
        }
      },
      { $sort: { _id: 1 } }
    ];

    const activityTimeline = await Post.aggregate(postTrendPipeline);

    return res.status(200).json({
      success: true,
      organizationId,
      period,
      metrics: {
        members: {
          totalMembers,
          newMembersInPeriod,
          breakdown: roleBreakdown
        },
        content: {
          totalPosts,
          totalLikes,
          totalComments,
          totalReposts
        },
        communities: {
          totalChannels: uniqueChannels.size,
          totalGroups,
          publicGroups,
          privateGroups
        },
        events: {
          totalEvents,
          upcomingEvents,
          totalRegistrations
        }
      },
      activityTimeline
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Platform-Wide System Admin Overview Metrics
// @route   GET /api/analytics/admin/overview
// @access  Private (System Admin)
const getSystemAdminAnalytics = async (req, res) => {
  try {
    // Authorization Guard: Require System Admin role
    if (req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Platform system admin authorization required.'
      });
    }

    const period = req.query.period || '7d';
    const startDate = getStartDateFromPeriod(period);

    // 1. User & Account Category Distribution
    const totalUsers = await User.countDocuments();
    const activeUsers = await User.countDocuments({ isActive: true });
    const deactivatedUsers = await User.countDocuments({ isActive: false });

    const roleDistribution = {
      student: await User.countDocuments({ role: 'student' }),
      faculty: await User.countDocuments({ role: 'faculty' }),
      alumni: await User.countDocuments({ role: 'alumni' }),
      staff: await User.countDocuments({ role: 'staff' }),
      admin: await User.countDocuments({ role: 'admin' })
    };

    const organizationTypes = {
      department: await User.countDocuments({ role: 'department' }),
      club: await User.countDocuments({ role: 'club' }),
      placement: await User.countDocuments({ role: 'placement' }),
      management: await User.countDocuments({ role: 'management' })
    };

    // 2. Content & Discussion Activity
    const totalPosts = await Post.countDocuments();
    const totalComments = await Comment.countDocuments();
    const totalReposts = await Post.countDocuments({ isRepost: true });

    // 3. Communication & Networking
    const totalMessages = await Message.countDocuments();
    const totalConnections = await Connection.countDocuments({ status: 'accepted' });

    // 4. Events, Opportunities & Mentorships
    const totalEvents = await Event.countDocuments();
    const totalEventRegistrations = await EventRegistration.countDocuments({ status: 'registered' });
    const totalOpportunities = await AlumniOpportunity.countDocuments();
    const totalApplications = await OpportunityApplication.countDocuments();
    const totalMentorshipRequests = await MentorshipRequest.countDocuments();

    // 5. Growth Time Series (User registrations over period)
    const userGrowthPipeline = [
      {
        $match: {
          createdAt: { $gte: startDate }
        }
      },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          usersCount: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } }
    ];

    const growthTimeline = await User.aggregate(userGrowthPipeline);

    return res.status(200).json({
      success: true,
      period,
      metrics: {
        users: {
          totalUsers,
          activeUsers,
          deactivatedUsers,
          roleDistribution,
          organizationTypes
        },
        content: {
          totalPosts,
          totalComments,
          totalReposts
        },
        communication: {
          totalMessages,
          totalConnections
        },
        ecosystem: {
          totalEvents,
          totalEventRegistrations,
          totalOpportunities,
          totalApplications,
          totalMentorshipRequests
        }
      },
      growthTimeline
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  getUserAnalytics,
  getOrganizationAnalytics,
  getSystemAdminAnalytics
};

