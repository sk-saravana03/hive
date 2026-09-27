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

// Helper to escape CSV field values safely
const escapeCSVField = (val) => {
  if (val === null || val === undefined) return '""';
  const str = String(val).replace(/"/g, '""');
  if (str.includes(',') || str.includes('\n') || str.includes('"') || str.includes('\r')) {
    return `"${str}"`;
  }
  return `"${str}"`;
};

// Formats headers and array of objects/arrays into CSV string
const formatCSV = (headers, rows) => {
  const headerLine = headers.map(h => escapeCSVField(h)).join(',');
  const rowLines = rows.map(row => {
    if (Array.isArray(row)) {
      return row.map(cell => escapeCSVField(cell)).join(',');
    } else if (typeof row === 'object') {
      return headers.map(h => escapeCSVField(row[h] !== undefined ? row[h] : '')).join(',');
    }
    return '';
  });
  return [headerLine, ...rowLines].join('\n');
};

// Parse start and end date boundaries safely
const parseDateRange = (period, customStart, customEnd) => {
  const now = new Date();
  let startDate, endDate = now;

  if (period === 'custom' && customStart) {
    startDate = new Date(customStart);
    if (isNaN(startDate.getTime())) startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    if (customEnd) {
      endDate = new Date(customEnd);
      if (isNaN(endDate.getTime())) endDate = now;
    }
    // Handle reversed date range where endDate < startDate
    if (endDate < startDate) {
      const temp = startDate;
      startDate = endDate;
      endDate = temp;
    }
  } else {
    switch (period) {
      case '7d':
        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case '30d':
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        break;
      case '90d':
        startDate = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
        break;
      case '1y':
        startDate = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
        break;
      case 'all':
        startDate = new Date(0);
        break;
      default:
        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
    }
  }

  return { startDate, endDate };
};

// 1. User Activity Report
const generateUserReport = async (userId, period, customStart, customEnd) => {
  const { startDate, endDate } = parseDateRange(period, customStart, customEnd);
  const user = await User.findById(userId).select('-password');
  if (!user) throw new Error('User account not found.');

  const connectionsCount = await Connection.countDocuments({
    $or: [{ requester: userId }, { recipient: userId }],
    status: 'accepted'
  });

  const posts = await Post.find({
    author: userId,
    createdAt: { $gte: startDate, $lte: endDate }
  });

  let totalLikes = 0;
  let totalComments = 0;
  let totalReposts = 0;

  posts.forEach(p => {
    totalLikes += (p.likes ? p.likes.length : 0);
    totalComments += (p.repliesCount || 0);
    totalReposts += (p.reposts ? p.reposts.length : 0);
  });

  const unreadMessagesCount = await Message.countDocuments({
    recipient: userId,
    readBy: { $ne: userId }
  });

  const registeredEventsCount = await EventRegistration.countDocuments({
    user: userId,
    status: 'registered'
  });

  const applicationsCount = await OpportunityApplication.countDocuments({
    applicant: userId
  });

  const mentorshipsCount = await MentorshipRequest.countDocuments({
    $or: [{ student: userId }, { alumni: userId }],
    status: 'accepted'
  });

  const summary = {
    userName: user.fullName,
    email: user.email,
    role: user.role,
    department: user.department || 'N/A',
    connectionsCount,
    postsCreated: posts.length,
    totalLikesReceived: totalLikes,
    totalCommentsReceived: totalComments,
    totalRepostsReceived: totalReposts,
    unreadMessagesCount,
    registeredEventsCount,
    applicationsCount,
    mentorshipsCount,
    startDate: startDate.toISOString(),
    endDate: endDate.toISOString()
  };

  const tableRows = posts.map(p => ({
    PostID: p._id.toString(),
    Date: p.createdAt.toISOString().split('T')[0],
    Type: p.postType || 'general',
    Likes: p.likes ? p.likes.length : 0,
    Comments: p.repliesCount || 0,
    Reposts: p.reposts ? p.reposts.length : 0,
    Snippet: p.content ? p.content.slice(0, 60) : ''
  }));

  return { type: 'user', summary, tableRows };
};

// 2. Organization Performance Report
const generateOrganizationReport = async (organizationId, period, customStart, customEnd) => {
  const { startDate, endDate } = parseDateRange(period, customStart, customEnd);
  const org = await Organization.findById(organizationId);
  if (!org) throw new Error('Organization not found.');

  const members = await OrganizationMembership.find({
    organization: organizationId,
    status: 'active'
  }).populate('user', 'role fullName email department');

  const roleBreakdown = { student: 0, staff: 0, faculty: 0, alumni: 0 };
  members.forEach(m => {
    if (m.user && roleBreakdown[m.user.role] !== undefined) {
      roleBreakdown[m.user.role]++;
    }
  });

  const orgPosts = await Post.find({
    organization: organizationId,
    createdAt: { $gte: startDate, $lte: endDate }
  });

  let totalLikes = 0;
  let totalComments = 0;
  let totalReposts = 0;

  orgPosts.forEach(p => {
    totalLikes += (p.likes ? p.likes.length : 0);
    totalComments += (p.repliesCount || 0);
    totalReposts += (p.reposts ? p.reposts.length : 0);
  });

  const groupsCount = await ChatGroup.countDocuments({ organization: organizationId });
  const eventsCount = await Event.countDocuments({
    organization: organizationId,
    createdAt: { $gte: startDate, $lte: endDate }
  });

  const orgEvents = await Event.find({ organization: organizationId });
  let totalEventRegistrations = 0;
  orgEvents.forEach(e => {
    totalEventRegistrations += (e.attendeesCount || 0);
  });

  const summary = {
    organizationName: org.name,
    code: org.code,
    type: org.type,
    totalMembers: members.length,
    studentMembers: roleBreakdown.student,
    staffMembers: roleBreakdown.staff,
    facultyMembers: roleBreakdown.faculty,
    alumniMembers: roleBreakdown.alumni,
    postsCount: orgPosts.length,
    totalLikes,
    totalComments,
    totalReposts,
    groupsCount,
    eventsCount,
    totalEventRegistrations,
    startDate: startDate.toISOString(),
    endDate: endDate.toISOString()
  };

  const tableRows = members.map(m => ({
    MemberID: m.user?._id?.toString() || 'N/A',
    Name: m.user?.fullName || 'Member',
    Role: m.user?.role || 'student',
    Department: m.user?.department || 'N/A',
    JoinedDate: m.createdAt ? m.createdAt.toISOString().split('T')[0] : 'N/A',
    OrgRole: m.role || 'member'
  }));

  return { type: 'organization', summary, tableRows };
};

// 3. Event Analytics Report (with attendee privacy redaction)
const generateEventReport = async (eventId) => {
  const event = await Event.findById(eventId)
    .populate('createdBy', 'fullName role department')
    .populate('organization', 'name code');
  if (!event) throw new Error('Event not found.');

  const registrations = await EventRegistration.find({ event: eventId })
    .populate('user', 'fullName role department');

  const totalRegistered = registrations.filter(r => r.status === 'registered').length;
  const totalCancelled = registrations.filter(r => r.status === 'cancelled').length;
  const capacity = event.capacity || 0;
  const utilizationPercentage = capacity > 0 ? Math.min(100, Math.round((totalRegistered / capacity) * 100)) : 100;

  const summary = {
    eventId: event._id.toString(),
    title: event.title,
    eventType: event.eventType,
    organizer: event.createdBy?.fullName || event.organizer || 'N/A',
    organization: event.organization?.name || 'N/A',
    location: event.location,
    isOnline: event.isOnline,
    capacity,
    totalRegistered,
    totalCancelled,
    utilizationPercentage: `${utilizationPercentage}%`,
    status: event.status,
    startDate: event.startDate ? new Date(event.startDate).toISOString() : 'N/A',
    endDate: event.endDate ? new Date(event.endDate).toISOString() : 'N/A'
  };

  // Privacy protection: Redact sensitive contact fields (no email/phone exported in attendee list)
  const tableRows = registrations.map(r => ({
    RegistrationID: r._id.toString(),
    AttendeeName: r.user?.fullName || 'Attendee',
    Role: r.user?.role || 'student',
    Department: r.user?.department || 'N/A',
    Status: r.status,
    RegisteredDate: r.createdAt ? r.createdAt.toISOString().split('T')[0] : 'N/A'
  }));

  return { type: 'event', summary, tableRows };
};

// 4. Career Opportunities Report
const generateOpportunityReport = async (userId, period, customStart, customEnd) => {
  const { startDate, endDate } = parseDateRange(period, customStart, customEnd);

  const opportunities = await AlumniOpportunity.find({
    createdAt: { $gte: startDate, $lte: endDate }
  }).populate('author', 'fullName role company');

  const statusBreakdown = { pending: 0, shortlisted: 0, accepted: 0, rejected: 0 };
  const allApplications = await OpportunityApplication.find({
    createdAt: { $gte: startDate, $lte: endDate }
  });

  allApplications.forEach(app => {
    if (statusBreakdown[app.status] !== undefined) {
      statusBreakdown[app.status]++;
    }
  });

  const summary = {
    totalOpportunities: opportunities.length,
    totalApplications: allApplications.length,
    pendingApplications: statusBreakdown.pending,
    shortlistedApplications: statusBreakdown.shortlisted,
    acceptedApplications: statusBreakdown.accepted,
    rejectedApplications: statusBreakdown.rejected,
    startDate: startDate.toISOString(),
    endDate: endDate.toISOString()
  };

  const tableRows = opportunities.map(o => ({
    OpportunityID: o._id.toString(),
    Title: o.title,
    Company: o.company,
    Type: o.type,
    WorkMode: o.workMode || 'onsite',
    Location: o.location || 'N/A',
    Author: o.author?.fullName || 'Alumni/Faculty',
    ApplicationsCount: o.applicationsCount || 0,
    Status: o.status,
    PostedDate: o.createdAt ? o.createdAt.toISOString().split('T')[0] : 'N/A'
  }));

  return { type: 'opportunity', summary, tableRows };
};

// 5. Mentorship Ecosystem Report
const generateMentorshipReport = async (userId, period, customStart, customEnd) => {
  const { startDate, endDate } = parseDateRange(period, customStart, customEnd);

  const requests = await MentorshipRequest.find({
    createdAt: { $gte: startDate, $lte: endDate }
  }).populate('student', 'fullName department').populate('alumni', 'fullName company');

  const statusBreakdown = { pending: 0, accepted: 0, rejected: 0, completed: 0, cancelled: 0 };
  requests.forEach(r => {
    if (statusBreakdown[r.status] !== undefined) {
      statusBreakdown[r.status]++;
    }
  });

  const summary = {
    totalRequests: requests.length,
    pendingRequests: statusBreakdown.pending,
    acceptedMentorships: statusBreakdown.accepted,
    rejectedRequests: statusBreakdown.rejected,
    completedMentorships: statusBreakdown.completed,
    cancelledRequests: statusBreakdown.cancelled,
    startDate: startDate.toISOString(),
    endDate: endDate.toISOString()
  };

  const tableRows = requests.map(r => ({
    RequestID: r._id.toString(),
    StudentName: r.student?.fullName || r.studentName || 'Student',
    StudentDept: r.student?.department || r.studentDepartment || 'N/A',
    MentorName: r.alumni?.fullName || r.alumniName || 'Mentor',
    MentorCompany: r.alumni?.company || 'N/A',
    Status: r.status,
    RequestedDate: r.createdAt ? r.createdAt.toISOString().split('T')[0] : 'N/A'
  }));

  return { type: 'mentorship', summary, tableRows };
};

// 6. System Admin Institutional Report
const generateSystemAdminReport = async (period, customStart, customEnd) => {
  const { startDate, endDate } = parseDateRange(period, customStart, customEnd);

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

  const totalPosts = await Post.countDocuments();
  const totalComments = await Comment.countDocuments();
  const totalEvents = await Event.countDocuments();
  const totalEventRegistrations = await EventRegistration.countDocuments({ status: 'registered' });
  const totalOpportunities = await AlumniOpportunity.countDocuments();
  const totalApplications = await OpportunityApplication.countDocuments();
  const totalMentorshipRequests = await MentorshipRequest.countDocuments();
  const totalConnections = await Connection.countDocuments({ status: 'accepted' });

  const summary = {
    totalUsers,
    activeUsers,
    deactivatedUsers,
    students: roleDistribution.student,
    faculty: roleDistribution.faculty,
    alumni: roleDistribution.alumni,
    staff: roleDistribution.staff,
    admins: roleDistribution.admin,
    totalPosts,
    totalComments,
    totalEvents,
    totalEventRegistrations,
    totalOpportunities,
    totalApplications,
    totalMentorshipRequests,
    totalConnections,
    startDate: startDate.toISOString(),
    endDate: endDate.toISOString()
  };

  const newUsers = await User.find({
    createdAt: { $gte: startDate, $lte: endDate }
  }).select('fullName email role department createdAt').limit(100);

  const tableRows = newUsers.map(u => ({
    UserID: u._id.toString(),
    FullName: u.fullName,
    Role: u.role,
    Department: u.department || 'N/A',
    JoinedDate: u.createdAt ? u.createdAt.toISOString().split('T')[0] : 'N/A'
  }));

  return { type: 'admin', summary, tableRows };
};

module.exports = {
  formatCSV,
  parseDateRange,
  generateUserReport,
  generateOrganizationReport,
  generateEventReport,
  generateOpportunityReport,
  generateMentorshipReport,
  generateSystemAdminReport
};
