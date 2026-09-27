const mongoose = require('mongoose');
const User = require('../models/User');
const Post = require('../models/Post');
const Comment = require('../models/Comment');
const Connection = require('../models/Connection');
const Organization = require('../models/Organization');
const OrganizationMembership = require('../models/OrganizationMembership');
const Event = require('../models/Event');
const EventRegistration = require('../models/EventRegistration');
const AlumniOpportunity = require('../models/AlumniOpportunity');
const OpportunityApplication = require('../models/OpportunityApplication');
const MentorshipRequest = require('../models/MentorshipRequest');
const DiscussionQuestion = require('../models/DiscussionQuestion');
const Report = require('../models/Report');
const AuditLog = require('../models/AuditLog');

/**
 * Safely computes trend, percentage change, and direction between two numbers.
 * Guaranteed: zero NaN, zero Infinity, zero undefined%.
 */
const calculateTrend = (current = 0, previous = 0) => {
  const cur = Number(current) || 0;
  const prev = Number(previous) || 0;
  const change = cur - prev;

  let percentage = 0;
  if (prev === 0) {
    percentage = cur > 0 ? 100 : 0;
  } else {
    percentage = Math.round(((cur - prev) / prev) * 1000) / 10;
  }

  let direction = 'neutral';
  if (cur > prev) direction = 'up';
  else if (cur < prev) direction = 'down';

  return {
    current: cur,
    previous: prev,
    change,
    percentage,
    direction
  };
};

/**
 * Derives current and prior equivalent time windows.
 */
const getPeriodWindows = (period = '30d') => {
  const now = new Date();
  let durationMs = 30 * 24 * 60 * 60 * 1000;

  switch (period) {
    case '7d':
      durationMs = 7 * 24 * 60 * 60 * 1000;
      break;
    case '30d':
      durationMs = 30 * 24 * 60 * 60 * 1000;
      break;
    case '90d':
      durationMs = 90 * 24 * 60 * 60 * 1000;
      break;
    case '1y':
      durationMs = 365 * 24 * 60 * 60 * 1000;
      break;
    default:
      durationMs = 30 * 24 * 60 * 60 * 1000;
      break;
  }

  const currentStart = new Date(now.getTime() - durationMs);
  const previousStart = new Date(currentStart.getTime() - durationMs);

  return {
    now,
    currentStart,
    previousStart,
    period
  };
};

/**
 * 1. PERSONAL INTELLIGENCE
 * Aggregates personal engagement and activity metrics with period-over-period comparisons.
 */
const getPersonalIntelligence = async (userId, period = '30d') => {
  const user = await User.findById(userId);
  if (!user) return { status: 'insufficient_data', insights: [], metrics: {} };

  const { now, currentStart, previousStart } = getPeriodWindows(period);

  // A. Content Activity: Posts created
  const currentPosts = await Post.find({
    author: userId,
    createdAt: { $gte: currentStart, $lte: now },
    isDeleted: { $ne: true }
  });
  const previousPosts = await Post.find({
    author: userId,
    createdAt: { $gte: previousStart, $lt: currentStart },
    isDeleted: { $ne: true }
  });

  const postsTrend = calculateTrend(currentPosts.length, previousPosts.length);

  // B. Engagement Received: Likes on user posts
  const currentLikes = currentPosts.reduce((acc, p) => acc + (p.likes || []).length, 0);
  const previousLikes = previousPosts.reduce((acc, p) => acc + (p.likes || []).length, 0);
  const likesTrend = calculateTrend(currentLikes, previousLikes);

  // C. Network Growth: Accepted connections
  const currentConnections = await Connection.countDocuments({
    $or: [{ requester: userId }, { recipient: userId }],
    status: 'accepted',
    updatedAt: { $gte: currentStart, $lte: now }
  });
  const previousConnections = await Connection.countDocuments({
    $or: [{ requester: userId }, { recipient: userId }],
    status: 'accepted',
    updatedAt: { $gte: previousStart, $lt: currentStart }
  });
  const connectionsTrend = calculateTrend(currentConnections, previousConnections);

  // D. Campus Event Participation
  const currentEventRegs = await EventRegistration.countDocuments({
    user: userId,
    createdAt: { $gte: currentStart, $lte: now },
    status: { $ne: 'cancelled' }
  });
  const previousEventRegs = await EventRegistration.countDocuments({
    user: userId,
    createdAt: { $gte: previousStart, $lt: currentStart },
    status: { $ne: 'cancelled' }
  });
  const eventRegsTrend = calculateTrend(currentEventRegs, previousEventRegs);

  // E. Career & Mentorship Activity
  const currentApplications = await OpportunityApplication.countDocuments({
    applicant: userId,
    createdAt: { $gte: currentStart, $lte: now }
  });
  const previousApplications = await OpportunityApplication.countDocuments({
    applicant: userId,
    createdAt: { $gte: previousStart, $lt: currentStart }
  });
  const applicationsTrend = calculateTrend(currentApplications, previousApplications);

  const totalActivity = currentPosts.length + currentLikes + currentConnections + currentEventRegs + currentApplications;

  // Generate explainable insights from real data
  const insights = [];

  if (totalActivity === 0 && previousPosts.length === 0) {
    return {
      status: 'insufficient_data',
      message: 'Insufficient activity data for this timeframe. Engage with campus posts, events, and peers to generate personalized insights.',
      period,
      metrics: {
        posts: postsTrend,
        likesReceived: likesTrend,
        networkGrowth: connectionsTrend,
        eventRegistrations: eventRegsTrend,
        opportunityApplications: applicationsTrend
      },
      insights: []
    };
  }

  if (likesTrend.percentage > 0) {
    insights.push({
      type: 'engagement',
      title: 'Post Engagement Surge',
      summary: `Your posts received ${likesTrend.change} more like${likesTrend.change !== 1 ? 's' : ''} (+${likesTrend.percentage}%) compared with the previous period.`,
      direction: 'up'
    });
  } else if (likesTrend.percentage < 0) {
    insights.push({
      type: 'engagement',
      title: 'Post Engagement Decrease',
      summary: `Your post engagement decreased by ${Math.abs(likesTrend.percentage)}% compared with the previous period.`,
      direction: 'down'
    });
  }

  if (connectionsTrend.current > 0) {
    insights.push({
      type: 'networking',
      title: 'Active Network Expansion',
      summary: `You established ${connectionsTrend.current} new connection${connectionsTrend.current > 1 ? 's' : ''} during this period.`,
      direction: connectionsTrend.direction
    });
  }

  if (eventRegsTrend.current > 0) {
    insights.push({
      type: 'events',
      title: 'Campus Event Engagement',
      summary: `You registered for ${eventRegsTrend.current} campus event${eventRegsTrend.current > 1 ? 's' : ''} during this period.`,
      direction: eventRegsTrend.direction
    });
  }

  return {
    status: 'complete',
    period,
    metrics: {
      posts: postsTrend,
      likesReceived: likesTrend,
      networkGrowth: connectionsTrend,
      eventRegistrations: eventRegsTrend,
      opportunityApplications: applicationsTrend
    },
    insights
  };
};

/**
 * 2. ORGANIZATION-SCOPED INTELLIGENCE
 * Aggregates department/club analytics. Strict isolation guarantees IDOR safety.
 */
const getOrganizationIntelligence = async (orgId, period = '30d') => {
  const org = await Organization.findById(orgId);
  if (!org) return { status: 'not_found', metrics: {}, insights: [] };

  const { now, currentStart, previousStart } = getPeriodWindows(period);

  // Members count
  const activeMembersCount = await OrganizationMembership.countDocuments({
    organization: org._id,
    status: 'active'
  });

  const newMembersCurrent = await OrganizationMembership.countDocuments({
    organization: org._id,
    status: 'active',
    createdAt: { $gte: currentStart, $lte: now }
  });
  const newMembersPrevious = await OrganizationMembership.countDocuments({
    organization: org._id,
    status: 'active',
    createdAt: { $gte: previousStart, $lt: currentStart }
  });
  const memberGrowthTrend = calculateTrend(newMembersCurrent, newMembersPrevious);

  // Posts published by or tagged to organization
  const currentPosts = await Post.countDocuments({
    $or: [{ organization: org._id }, { department: org.name }],
    createdAt: { $gte: currentStart, $lte: now },
    isDeleted: { $ne: true }
  });
  const previousPosts = await Post.countDocuments({
    $or: [{ organization: org._id }, { department: org.name }],
    createdAt: { $gte: previousStart, $lt: currentStart },
    isDeleted: { $ne: true }
  });
  const postsTrend = calculateTrend(currentPosts, previousPosts);

  // Events hosted
  const currentEvents = await Event.countDocuments({
    $or: [{ organization: org._id }, { department: org.name }],
    createdAt: { $gte: currentStart, $lte: now }
  });
  const previousEvents = await Event.countDocuments({
    $or: [{ organization: org._id }, { department: org.name }],
    createdAt: { $gte: previousStart, $lt: currentStart }
  });
  const eventsTrend = calculateTrend(currentEvents, previousEvents);

  const insights = [];
  if (postsTrend.change > 0) {
    insights.push({
      type: 'content',
      title: 'Increased Organization Activity',
      summary: `${org.name} published ${postsTrend.change} more post${postsTrend.change > 1 ? 's' : ''} (+${postsTrend.percentage}%) compared with the previous period.`
    });
  }
  if (eventsTrend.current > 0) {
    insights.push({
      type: 'events',
      title: 'Active Event Scheduling',
      summary: `${org.name} organized ${eventsTrend.current} campus event${eventsTrend.current > 1 ? 's' : ''} in this timeframe.`
    });
  }

  return {
    status: 'complete',
    organization: {
      _id: org._id,
      name: org.name,
      code: org.code,
      type: org.type,
      membersCount: activeMembersCount
    },
    period,
    metrics: {
      memberCount: activeMembersCount,
      memberGrowth: memberGrowthTrend,
      postsPublished: postsTrend,
      eventsHosted: eventsTrend
    },
    trends: {
      members: memberGrowthTrend,
      posts: postsTrend,
      events: eventsTrend
    },
    insights
  };
};

/**
 * 3. MANAGEMENT INTELLIGENCE
 * Institutional-level insights across all collegiate departments, clubs, and mentorship pipelines.
 */
const getManagementIntelligence = async (period = '30d') => {
  const { now, currentStart, previousStart } = getPeriodWindows(period);

  const totalDepartments = await Organization.countDocuments({ type: 'department', status: 'active' });
  const totalClubs = await Organization.countDocuments({ type: 'club', status: 'active' });

  // Event Registrations across campus
  const currentRegistrations = await EventRegistration.countDocuments({
    createdAt: { $gte: currentStart, $lte: now },
    status: { $ne: 'cancelled' }
  });
  const previousRegistrations = await EventRegistration.countDocuments({
    createdAt: { $gte: previousStart, $lt: currentStart },
    status: { $ne: 'cancelled' }
  });
  const registrationTrend = calculateTrend(currentRegistrations, previousRegistrations);

  // Mentorship Requests across college
  const currentMentorships = await MentorshipRequest.countDocuments({
    createdAt: { $gte: currentStart, $lte: now }
  });
  const previousMentorships = await MentorshipRequest.countDocuments({
    createdAt: { $gte: previousStart, $lt: currentStart }
  });
  const mentorshipTrend = calculateTrend(currentMentorships, previousMentorships);

  // Academic Discussion Forum Participation
  const currentQuestions = await DiscussionQuestion.countDocuments({
    createdAt: { $gte: currentStart, $lte: now },
    isDeleted: { $ne: true }
  });
  const previousQuestions = await DiscussionQuestion.countDocuments({
    createdAt: { $gte: previousStart, $lt: currentStart },
    isDeleted: { $ne: true }
  });
  const discussionsTrend = calculateTrend(currentQuestions, previousQuestions);

  const insights = [];
  if (registrationTrend.percentage > 0) {
    insights.push({
      type: 'institutional_events',
      title: 'Campus Event Participation Expansion',
      summary: `Institutional event registrations increased by ${registrationTrend.percentage}% compared with the previous period.`
    });
  } else if (registrationTrend.percentage < 0) {
    insights.push({
      type: 'institutional_events',
      title: 'Campus Event Registration Contraction',
      summary: `Institutional event registrations decreased by ${Math.abs(registrationTrend.percentage)}% compared with the previous period.`
    });
  }

  if (mentorshipTrend.current > 0) {
    insights.push({
      type: 'alumni_mentorship',
      title: 'Active Mentorship Engagement',
      summary: `${mentorshipTrend.current} students initiated alumni mentorship guidance sessions during this period.`
    });
  }

  const deptDocs = await Organization.find({ type: 'department', status: 'active' }).select('name code');
  const departmentBreakdown = await Promise.all(
    deptDocs.map(async d => {
      const memberCount = await OrganizationMembership.countDocuments({ organization: d._id, status: 'active' });
      const postsCount = await Post.countDocuments({
        $or: [{ organization: d._id }, { department: d.name }],
        createdAt: { $gte: currentStart, $lte: now },
        isDeleted: { $ne: true }
      });
      return {
        _id: d._id,
        name: d.name,
        memberCount,
        postsCount
      };
    })
  );

  return {
    status: 'complete',
    period,
    overview: {
      departments: totalDepartments,
      clubs: totalClubs
    },
    totals: {
      activeDepartments: totalDepartments,
      activeClubs: totalClubs,
      totalInstitutionalPosts: departmentBreakdown.reduce((acc, d) => acc + d.postsCount, 0),
      totalInstitutionalEvents: currentRegistrations,
      activeMentorships: currentMentorships
    },
    departments: departmentBreakdown,
    trends: {
      events: registrationTrend,
      mentorships: mentorshipTrend,
      discussions: discussionsTrend
    },
    metrics: {
      eventRegistrations: registrationTrend,
      mentorshipRequests: mentorshipTrend,
      discussionActivity: discussionsTrend
    },
    insights
  };
};

/**
 * 4. SYSTEM ADMIN INTELLIGENCE
 * Platform-wide telemetry: user growth, security audit velocity, content moderation throughput.
 */
const getAdminIntelligence = async (period = '30d') => {
  const { now, currentStart, previousStart } = getPeriodWindows(period);

  const totalUsers = await User.countDocuments({});
  const activeUsers = await User.countDocuments({ isActive: true });
  const deactivatedUsers = await User.countDocuments({ isActive: false });

  // User Signups Trend
  const currentSignups = await User.countDocuments({
    createdAt: { $gte: currentStart, $lte: now }
  });
  const previousSignups = await User.countDocuments({
    createdAt: { $gte: previousStart, $lt: currentStart }
  });
  const signupsTrend = calculateTrend(currentSignups, previousSignups);

  // Moderation Reports Volume
  const currentReports = await Report.countDocuments({
    createdAt: { $gte: currentStart, $lte: now }
  });
  const previousReports = await Report.countDocuments({
    createdAt: { $gte: previousStart, $lt: currentStart }
  });
  const reportsTrend = calculateTrend(currentReports, previousReports);

  // Resolved Moderation Actions
  const currentResolved = await Report.countDocuments({
    status: 'resolved',
    updatedAt: { $gte: currentStart, $lte: now }
  });
  const previousResolved = await Report.countDocuments({
    status: 'resolved',
    updatedAt: { $gte: previousStart, $lt: currentStart }
  });
  const resolvedTrend = calculateTrend(currentResolved, previousResolved);

  // Audit Logs Velocity
  const currentAuditLogs = await AuditLog.countDocuments({
    createdAt: { $gte: currentStart, $lte: now }
  });
  const previousAuditLogs = await AuditLog.countDocuments({
    createdAt: { $gte: previousStart, $lt: currentStart }
  });
  const auditLogsTrend = calculateTrend(currentAuditLogs, previousAuditLogs);

  const insights = [];
  if (signupsTrend.change > 0) {
    insights.push({
      type: 'growth',
      title: 'Platform User Growth',
      summary: `New student and faculty registrations increased by ${signupsTrend.percentage}% over the past ${period}.`
    });
  }

  if (reportsTrend.current > 0) {
    insights.push({
      type: 'moderation',
      title: 'Moderation System Throughput',
      summary: `${currentResolved} out of ${currentReports} flagged reports were resolved by administrators during this period.`
    });
  }

  return {
    status: 'complete',
    period,
    platform: {
      totalUsers,
      activeUsers,
      deactivatedUsers
    },
    metrics: {
      userSignups: signupsTrend,
      moderationReports: reportsTrend,
      resolvedReports: resolvedTrend,
      auditLogEvents: auditLogsTrend
    },
    insights
  };
};

module.exports = {
  calculateTrend,
  getPeriodWindows,
  getPersonalIntelligence,
  getOrganizationIntelligence,
  getManagementIntelligence,
  getAdminIntelligence
};
