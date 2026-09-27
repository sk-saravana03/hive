const mongoose = require('mongoose');
const User = require('../models/User');
const Connection = require('../models/Connection');
const Organization = require('../models/Organization');
const OrganizationMembership = require('../models/OrganizationMembership');
const Community = require('../models/Community');
const ChatGroup = require('../models/ChatGroup');
const Event = require('../models/Event');
const EventRegistration = require('../models/EventRegistration');
const AlumniOpportunity = require('../models/AlumniOpportunity');
const OpportunityApplication = require('../models/OpportunityApplication');
const MentorshipRequest = require('../models/MentorshipRequest');

/**
 * 1. PEOPLE RECOMMENDATIONS
 * Matches peers using mutual connections, shared department, shared organizations, and skills/interests.
 * Excludes: self, existing connections, pending requests, blocked users, deactivated users, private profiles.
 */
const getPeopleRecommendations = async (userId, options = {}) => {
  const limit = Math.min(parseInt(options.limit) || 10, 50);
  const user = await User.findById(userId);
  if (!user) return { recommendations: [], reason: 'insufficient_data' };

  // 1. Gather all excluded User IDs
  const excludedIds = new Set([userId.toString()]);

  // Exclude explicit blocked users
  if (Array.isArray(user.blockedUsers)) {
    user.blockedUsers.forEach(id => excludedIds.add(id.toString()));
  }

  // Find users who have blocked the requesting user
  const blockedByOthers = await User.find({ blockedUsers: userId }).select('_id');
  blockedByOthers.forEach(u => excludedIds.add(u._id.toString()));

  // Find existing connections (accepted or pending)
  const existingConnections = await Connection.find({
    $or: [{ requester: userId }, { recipient: userId }],
    status: { $in: ['accepted', 'pending'] }
  });

  const connectedUserIds = new Set();
  existingConnections.forEach(c => {
    const peerId = c.requester.toString() === userId.toString() ? c.recipient.toString() : c.requester.toString();
    excludedIds.add(peerId);
    if (c.status === 'accepted') {
      connectedUserIds.add(peerId);
    }
  });

  // 2. Find organizations where user is an active member
  const userOrgMemberships = await OrganizationMembership.find({
    user: userId,
    status: 'active'
  }).select('organization');
  const userOrgIds = userOrgMemberships.map(m => m.organization.toString());

  // Pre-fetch mutual connection candidate IDs (friends of friends)
  let mutualCandidateIds = [];
  if (connectedUserIds.size > 0) {
    const mutualConnections = await Connection.find({
      $or: [
        { requester: { $in: Array.from(connectedUserIds).map(id => new mongoose.Types.ObjectId(id)) } },
        { recipient: { $in: Array.from(connectedUserIds).map(id => new mongoose.Types.ObjectId(id)) } }
      ],
      status: 'accepted'
    });
    const mutualSet = new Set();
    mutualConnections.forEach(c => {
      const r1 = c.requester.toString();
      const r2 = c.recipient.toString();
      if (!excludedIds.has(r1)) mutualSet.add(r1);
      if (!excludedIds.has(r2)) mutualSet.add(r2);
    });
    mutualCandidateIds = Array.from(mutualSet).map(id => new mongoose.Types.ObjectId(id));
  }

  // 3. Find candidate users
  const candidates = await User.find({
    _id: { $nin: Array.from(excludedIds).map(id => new mongoose.Types.ObjectId(id)) },
    isActive: true,
    'privacySettings.searchVisibility': { $ne: false },
    'privacySettings.profileVisibility': { $ne: 'connections_only' }
  })
    .sort({ createdAt: -1 })
    .select('fullName username email department role skills interests avatarUrl titleOrDesignation')
    .limit(100);

  // If any mutual candidates were beyond limit, fetch and include them
  if (mutualCandidateIds.length > 0) {
    const existingCandidateIds = new Set(candidates.map(c => c._id.toString()));
    const missingMutualIds = mutualCandidateIds.filter(id => !existingCandidateIds.has(id.toString()));
    if (missingMutualIds.length > 0) {
      const extraCandidates = await User.find({
        _id: { $in: missingMutualIds },
        isActive: true,
        'privacySettings.searchVisibility': { $ne: false },
        'privacySettings.profileVisibility': { $ne: 'connections_only' }
      }).select('fullName username email department role skills interests avatarUrl titleOrDesignation');
      candidates.push(...extraCandidates);
    }
  }

  if (candidates.length === 0) {
    return { recommendations: [], reason: 'insufficient_data' };
  }

  // Pre-fetch candidate connections for mutual connection scoring
  const candidateIds = candidates.map(c => c._id);
  const candidateAcceptedConnections = await Connection.find({
    $or: [
      { requester: { $in: candidateIds } },
      { recipient: { $in: candidateIds } }
    ],
    status: 'accepted'
  });

  // Map candidateId -> Set of friendIds
  const candidateFriendMap = new Map();
  candidateAcceptedConnections.forEach(c => {
    const reqStr = c.requester.toString();
    const recStr = c.recipient.toString();
    if (!candidateFriendMap.has(reqStr)) candidateFriendMap.set(reqStr, new Set());
    if (!candidateFriendMap.has(recStr)) candidateFriendMap.set(recStr, new Set());
    candidateFriendMap.get(reqStr).add(recStr);
    candidateFriendMap.get(recStr).add(reqStr);
  });

  // Pre-fetch candidate organization memberships
  const candidateOrgMemberships = await OrganizationMembership.find({
    user: { $in: candidateIds },
    status: 'active'
  }).populate('organization', 'name');

  const candidateOrgMap = new Map();
  candidateOrgMemberships.forEach(m => {
    const uStr = m.user.toString();
    if (!candidateOrgMap.has(uStr)) candidateOrgMap.set(uStr, []);
    candidateOrgMap.get(uStr).push({
      orgId: m.organization?._id?.toString(),
      name: m.organization?.name || 'Organization'
    });
  });

  const scoredList = candidates.map(candidate => {
    let score = 0;
    let reason = 'Active campus member';
    let reasonType = 'role_relevance';

    // A. Mutual connections
    const friends = candidateFriendMap.get(candidate._id.toString()) || new Set();
    let mutualCount = 0;
    connectedUserIds.forEach(connId => {
      if (friends.has(connId)) mutualCount++;
    });

    if (mutualCount > 0) {
      score += Math.min(mutualCount * 25, 75);
      reason = `${mutualCount} mutual connection${mutualCount > 1 ? 's' : ''}`;
      reasonType = 'mutual_connections';
    }

    // B. Same Department
    const isSameDept = user.department && candidate.department && user.department.toLowerCase() === candidate.department.toLowerCase();
    if (isSameDept) {
      score += 30;
      if (mutualCount === 0) {
        reason = `Same department (${candidate.department})`;
        reasonType = 'department';
      }
    }

    // C. Shared Organization
    const candidateOrgs = candidateOrgMap.get(candidate._id.toString()) || [];
    const sharedOrg = candidateOrgs.find(co => userOrgIds.includes(co.orgId));
    if (sharedOrg) {
      score += 25;
      if (mutualCount === 0 && !isSameDept) {
        reason = `Shared organization (${sharedOrg.name})`;
        reasonType = 'organization';
      }
    }

    // D. Shared Interests & Skills
    const userInterests = Array.isArray(user.interests) ? user.interests.map(i => i.toLowerCase().trim()) : [];
    const candidateInterests = Array.isArray(candidate.interests) ? candidate.interests.map(i => i.toLowerCase().trim()) : [];
    const sharedInterests = candidateInterests.filter(i => userInterests.includes(i));

    const userSkills = Array.isArray(user.skills) ? user.skills.map(s => s.toLowerCase().trim()) : [];
    const candidateSkills = Array.isArray(candidate.skills) ? candidate.skills.map(s => s.toLowerCase().trim()) : [];
    const sharedSkills = candidateSkills.filter(s => userSkills.includes(s));

    if (sharedInterests.length > 0 || sharedSkills.length > 0) {
      score += (sharedInterests.length + sharedSkills.length) * 10;
      if (mutualCount === 0 && !isSameDept && !sharedOrg) {
        const topMatch = sharedInterests[0] || sharedSkills[0];
        reason = `Shared interest in ${topMatch}`;
        reasonType = 'shared_interests';
      }
    }

    return {
      _id: candidate._id,
      fullName: candidate.fullName,
      username: candidate.username,
      department: candidate.department,
      role: candidate.role,
      avatarUrl: candidate.avatarUrl,
      titleOrDesignation: candidate.titleOrDesignation,
      relevanceScore: Math.min(score, 100),
      reason,
      reasonType
    };
  });

  scoredList.sort((a, b) => b.relevanceScore - a.relevanceScore);
  return {
    recommendations: scoredList.slice(0, limit),
    total: scoredList.length
  };
};

/**
 * 2. COMMUNITY RECOMMENDATIONS
 * Matches public communities based on department, interest alignment, and engagement.
 * NEVER recommends private groups or leaks their existence.
 */
const getCommunityRecommendations = async (userId, options = {}) => {
  const limit = Math.min(parseInt(options.limit) || 10, 50);
  const user = await User.findById(userId);
  if (!user) return { recommendations: [], reason: 'insufficient_data' };

  // Find communities user is already part of
  const joinedCommunities = await Community.find({
    $or: [{ members: userId }, { lead: userId }, { moderators: userId }]
  }).select('_id');
  const joinedIds = new Set(joinedCommunities.map(c => c._id.toString()));

  // Query ONLY public communities
  const communities = await Community.find({
    _id: { $nin: Array.from(joinedIds).map(id => new mongoose.Types.ObjectId(id)) },
    privacy: 'public'
  })
    .populate('lead', 'fullName role avatarUrl')
    .sort({ createdAt: -1 })
    .limit(100);

  if (communities.length === 0) {
    return { recommendations: [], reason: 'insufficient_data' };
  }

  const userInterests = Array.isArray(user.interests) ? user.interests.map(i => i.toLowerCase()) : [];

  const scored = communities.map(c => {
    let score = 20;
    let reason = 'Popular campus community';
    let reasonType = 'role_relevance';

    if (user.department && c.department && user.department.toLowerCase() === c.department.toLowerCase()) {
      score += 40;
      reason = `Official community for ${c.department}`;
      reasonType = 'department';
    } else if (c.category && userInterests.some(i => c.description?.toLowerCase().includes(i) || c.name.toLowerCase().includes(i))) {
      score += 30;
      reason = `Matches your personal interests`;
      reasonType = 'shared_interests';
    } else if (c.category === 'club') {
      score += 20;
      reason = 'Active collegiate club';
      reasonType = 'organization';
    }

    score += Math.min((c.membersCount || 0) * 2, 20);

    return {
      _id: c._id,
      name: c.name,
      slug: c.slug,
      description: c.description,
      category: c.category,
      isOfficial: c.isOfficial,
      membersCount: c.membersCount || (c.members || []).length,
      leadName: c.leadName || c.lead?.fullName,
      relevanceScore: Math.min(score, 100),
      reason,
      reasonType
    };
  });

  scored.sort((a, b) => b.relevanceScore - a.relevanceScore);
  return {
    recommendations: scored.slice(0, limit),
    total: scored.length
  };
};

/**
 * 3. EVENT RECOMMENDATIONS
 * Matches upcoming published events based on department, event type, and organization.
 * Excludes: cancelled, draft, past events, and events user already registered for.
 */
const getEventRecommendations = async (userId, options = {}) => {
  const limit = Math.min(parseInt(options.limit) || 10, 50);
  const user = await User.findById(userId);
  if (!user) return { recommendations: [], reason: 'insufficient_data' };

  const now = new Date();

  // Find events already registered by this user
  const userRegistrations = await EventRegistration.find({
    user: userId,
    status: { $ne: 'cancelled' }
  }).select('event');
  const registeredEventIds = new Set(userRegistrations.map(r => r.event.toString()));

  // Query upcoming published events
  const events = await Event.find({
    _id: { $nin: Array.from(registeredEventIds).map(id => new mongoose.Types.ObjectId(id)) },
    status: 'published',
    startDate: { $gte: now }
  })
    .populate('organization', 'name code type')
    .sort({ startDate: 1 })
    .limit(100);

  if (events.length === 0) {
    return { recommendations: [], reason: 'insufficient_data' };
  }

  const scored = events.map(evt => {
    let score = 30;
    let reason = 'Upcoming campus event';
    let reasonType = 'role_relevance';

    const isSameDept = user.department && evt.department && user.department.toLowerCase() === evt.department.toLowerCase();
    if (isSameDept) {
      score += 40;
      reason = `Organized by your department (${evt.department})`;
      reasonType = 'department';
    } else if (evt.organization) {
      score += 25;
      reason = `Hosted by ${evt.organization.name}`;
      reasonType = 'organization';
    } else if (evt.eventType === 'workshop' || evt.eventType === 'hackathon') {
      score += 20;
      reason = `Hands-on ${evt.eventType} for students`;
      reasonType = 'shared_interests';
    }

    return {
      _id: evt._id,
      title: evt.title,
      description: evt.description,
      eventType: evt.eventType,
      startDate: evt.startDate,
      endDate: evt.endDate,
      location: evt.location,
      isOnline: evt.isOnline,
      organizer: evt.organizer || evt.postedAsName,
      organization: evt.organization,
      department: evt.department,
      attendeesCount: evt.attendeesCount || 0,
      relevanceScore: Math.min(score, 100),
      reason,
      reasonType
    };
  });

  scored.sort((a, b) => b.relevanceScore - a.relevanceScore);
  return {
    recommendations: scored.slice(0, limit),
    total: scored.length
  };
};

/**
 * 4. OPPORTUNITY INTELLIGENCE & RECOMMENDATIONS
 * Matches active opportunities with student skills, department, and role eligibility.
 * Excludes closed opportunities and guarantees applicant privacy.
 */
const getOpportunityRecommendations = async (userId, options = {}) => {
  const limit = Math.min(parseInt(options.limit) || 10, 50);
  const user = await User.findById(userId);
  if (!user) return { recommendations: [], reason: 'insufficient_data' };

  const now = new Date();

  const opportunities = await AlumniOpportunity.find({
    status: 'published',
    $or: [{ deadline: { $gte: now } }, { deadline: null }]
  })
    .sort({ createdAt: -1 })
    .limit(100);

  if (opportunities.length === 0) {
    return { recommendations: [], reason: 'insufficient_data' };
  }

  const userSkills = Array.isArray(user.skills) ? user.skills.map(s => s.toLowerCase().trim()) : [];

  const scored = opportunities.map(opp => {
    let score = 25;
    let reason = 'Relevant campus opportunity';
    let reasonType = 'role_relevance';
    let eligibility = 'potentially_relevant';

    const oppReqs = Array.isArray(opp.requirements) ? opp.requirements.map(r => r.toLowerCase().trim()) : [];
    const matchedSkills = userSkills.filter(skill => oppReqs.some(r => r.includes(skill) || skill.includes(r)));

    const isSameDept = opp.departmentTarget === 'All Departments' ||
      (user.department && opp.departmentTarget && user.department.toLowerCase() === opp.departmentTarget.toLowerCase());

    if (matchedSkills.length > 0) {
      score += Math.min(matchedSkills.length * 20, 50);
      reason = `Matches your skills (${matchedSkills.slice(0, 2).join(', ')})`;
      reasonType = 'shared_interests';
      eligibility = 'eligible';
    } else if (isSameDept) {
      score += 25;
      reason = `Targeted for ${opp.departmentTarget}`;
      reasonType = 'department';
      eligibility = 'eligible';
    }

    if (opp.type === 'internship' && user.role === 'student') {
      score += 15;
    }

    return {
      _id: opp._id,
      title: opp.title,
      company: opp.company,
      location: opp.location,
      type: opp.type,
      workMode: opp.workMode,
      departmentTarget: opp.departmentTarget,
      deadline: opp.deadline,
      authorName: opp.authorName,
      authorCompany: opp.authorCompany,
      authorRole: opp.authorRole,
      requirements: opp.requirements,
      matchedSkills,
      eligibility,
      relevanceScore: Math.min(score, 100),
      reason,
      reasonType
    };
  });

  scored.sort((a, b) => b.relevanceScore - a.relevanceScore);
  return {
    recommendations: scored.slice(0, limit),
    total: scored.length
  };
};

/**
 * 5. MENTORSHIP RECOMMENDATIONS
 * Matches students with verified alumni / faculty mentors based on skills, department, and industry.
 * Excludes: blocked users, unavailable mentors, and users with active mentorship engagements.
 */
const getMentorRecommendations = async (userId, options = {}) => {
  const limit = Math.min(parseInt(options.limit) || 10, 50);
  const user = await User.findById(userId);
  if (!user) return { recommendations: [], reason: 'insufficient_data' };

  // Find existing mentorship engagements
  const activeRequests = await MentorshipRequest.find({
    student: userId,
    status: { $in: ['pending', 'accepted', 'active'] }
  }).select('alumni');
  const engagedAlumniIds = new Set(activeRequests.map(r => r.alumni.toString()));

  const excludedIds = new Set([userId.toString(), ...Array.from(engagedAlumniIds)]);
  if (Array.isArray(user.blockedUsers)) {
    user.blockedUsers.forEach(id => excludedIds.add(id.toString()));
  }

  const mentors = await User.find({
    _id: { $nin: Array.from(excludedIds).map(id => new mongoose.Types.ObjectId(id)) },
    role: { $in: ['alumni', 'faculty'] },
    isMentorAvailable: { $ne: false },
    isActive: true
  })
    .sort({ createdAt: -1 })
    .select('fullName username email department role skills interests avatarUrl professional titleOrDesignation joinYear')
    .limit(100);

  if (mentors.length === 0) {
    return { recommendations: [], reason: 'insufficient_data' };
  }

  const userSkills = Array.isArray(user.skills) ? user.skills.map(s => s.toLowerCase().trim()) : [];
  const userInterests = Array.isArray(user.interests) ? user.interests.map(i => i.toLowerCase().trim()) : [];

  const scored = mentors.map(m => {
    let score = 30;
    let reason = 'Experienced alumni mentor';
    let reasonType = 'role_relevance';

    const mentorSkills = Array.isArray(m.skills) ? m.skills.map(s => s.toLowerCase().trim()) : [];
    const matchedSkills = userSkills.filter(s => mentorSkills.includes(s));

    const isSameDept = user.department && m.department && user.department.toLowerCase() === m.department.toLowerCase();

    if (matchedSkills.length > 0) {
      score += Math.min(matchedSkills.length * 25, 50);
      reason = `Experienced in ${matchedSkills.slice(0, 2).join(', ')}`;
      reasonType = 'shared_interests';
    }
    if (isSameDept) {
      score += 30;
      if (matchedSkills.length === 0) {
        reason = m.role === 'faculty' ? `Faculty from ${m.department}` : `Alumnus from ${m.department}`;
        reasonType = 'department';
      }
    } else if (m.professional?.company) {
      score += 20;
      if (matchedSkills.length === 0) {
        reason = `Works at ${m.professional.company}`;
        reasonType = 'organization';
      }
    }

    return {
      _id: m._id,
      fullName: m.fullName,
      username: m.username,
      department: m.department,
      role: m.role,
      avatarUrl: m.avatarUrl,
      company: m.professional?.company || m.titleOrDesignation || 'Industry Professional',
      position: m.professional?.role || 'Mentor',
      skills: m.skills || [],
      relevanceScore: Math.min(score, 100),
      reason,
      reasonType
    };
  });

  scored.sort((a, b) => b.relevanceScore - a.relevanceScore);
  return {
    recommendations: scored.slice(0, limit),
    total: scored.length
  };
};

module.exports = {
  getPeopleRecommendations,
  getCommunityRecommendations,
  getEventRecommendations,
  getOpportunityRecommendations,
  getMentorRecommendations
};
