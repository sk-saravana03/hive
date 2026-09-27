const User = require('../models/User');
const MentorshipRequest = require('../models/MentorshipRequest');
const AlumniOpportunity = require('../models/AlumniOpportunity');
const OpportunityApplication = require('../models/OpportunityApplication');
const Message = require('../models/Message');
const Notification = require('../models/Notification');
const { sendNotificationToUser } = require('../socket');
const { sendWebPushNotification } = require('../utils/webPush');
const { hasPermission } = require('../config/permissions');
const mongoose = require('mongoose');

const isDbConnected = () => mongoose.connection.readyState === 1;

// @desc    Get Alumni Mentors Directory with filters
// @route   GET /api/alumni
const getAlumniDirectory = async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({ success: false, message: 'Database connecting...' });
    }

    const { search, company, department, skill, industry, available } = req.query;
    const user = req.user;

    let query = {
      role: 'alumni',
      isActive: true,
      'privacySettings.searchVisibility': { $ne: false }
    };

    if (available === 'true') {
      query.isMentorAvailable = { $ne: false };
    }

    if (search && search.trim()) {
      query.$or = [
        { fullName: { $regex: search.trim(), $options: 'i' } },
        { department: { $regex: search.trim(), $options: 'i' } },
        { 'professional.company': { $regex: search.trim(), $options: 'i' } },
        { 'professional.role': { $regex: search.trim(), $options: 'i' } },
        { skills: { $regex: search.trim(), $options: 'i' } },
        { bio: { $regex: search.trim(), $options: 'i' } }
      ];
    }

    if (company && company !== 'all') {
      query['professional.company'] = { $regex: company, $options: 'i' };
    }

    if (department && department !== 'all') {
      query.department = { $regex: department, $options: 'i' };
    }

    if (skill && skill.trim()) {
      query.skills = { $regex: skill.trim(), $options: 'i' };
    }

    if (industry && industry !== 'all') {
      query['professional.industry'] = { $regex: industry, $options: 'i' };
    }

    let alumniList = await User.find(query).sort({ joinYear: -1 });

    const formatted = alumniList.map(a => {
      const isFollowing = user && a.followers ? a.followers.some(f => f.toString() === user._id.toString()) : false;
      return {
        _id: a._id,
        fullName: a.fullName,
        email: a.email,
        role: a.role,
        department: a.department,
        departmentCode: a.departmentCode,
        joinYear: a.joinYear,
        avatarUrl: a.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${a.email}`,
        bio: a.bio,
        skills: a.skills || [],
        titleOrDesignation: a.titleOrDesignation || a.professional?.role || 'Alumni Mentor',
        professional: a.professional || {},
        isMentorAvailable: a.isMentorAvailable !== false,
        isFollowing
      };
    });

    return res.status(200).json({
      success: true,
      count: formatted.length,
      alumni: formatted
    });
  } catch (error) {
    console.error('Error fetching alumni directory:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Toggle Alumni Mentor Availability
// @route   PUT /api/alumni/availability
const toggleMentorAvailability = async (req, res) => {
  try {
    const user = req.user;
    if (user.role !== 'alumni' && user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Only alumni or admin can toggle mentor availability.' });
    }

    const { isMentorAvailable } = req.body;
    const uDoc = await User.findById(user._id);
    if (!uDoc) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    uDoc.isMentorAvailable = typeof isMentorAvailable === 'boolean' ? isMentorAvailable : !uDoc.isMentorAvailable;
    await uDoc.save();

    return res.status(200).json({
      success: true,
      message: `Mentorship availability updated to ${uDoc.isMentorAvailable ? 'Available' : 'Unavailable'}.`,
      isMentorAvailable: uDoc.isMentorAvailable
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Submit a structured mentorship request (with Anti-Spam Constraints)
// @route   POST /api/alumni/requests
const submitMentorshipRequest = async (req, res) => {
  try {
    const student = req.user;
    const { alumniId, topic, message } = req.body;

    if (!alumniId || !message || !message.trim()) {
      return res.status(400).json({ success: false, message: 'Alumni mentor ID and guidance question are required.' });
    }

    if (student._id.toString() === alumniId.toString()) {
      return res.status(400).json({ success: false, message: 'You cannot request mentorship from yourself.' });
    }

    const alumni = await User.findById(alumniId);
    if (!alumni || (alumni.role !== 'alumni' && alumni.role !== 'admin')) {
      return res.status(404).json({ success: false, message: 'Verified alumni mentor not found.' });
    }

    if (alumni.isMentorAvailable === false) {
      return res.status(400).json({ success: false, message: 'This alumni mentor is currently not accepting new mentorship requests.' });
    }

    // ANTI-SPAM CONSTRAINT 1: Check active pending request limit (Max 3 pending requests per student)
    const activePendingCount = await MentorshipRequest.countDocuments({
      student: student._id,
      status: 'pending'
    });

    if (activePendingCount >= 3) {
      return res.status(400).json({
        success: false,
        message: 'Anti-Spam Limit: You have 3 active pending mentorship requests. Please wait for alumni responses before sending more.'
      });
    }

    // ANTI-SPAM CONSTRAINT 2: Prevent duplicate pending inquiries to the same alumni
    const existingRequest = await MentorshipRequest.findOne({
      student: student._id,
      alumni: alumni._id,
      status: 'pending'
    });

    if (existingRequest) {
      return res.status(400).json({
        success: false,
        message: 'You already have a pending guidance inquiry with this alumni mentor.'
      });
    }

    const newRequest = await MentorshipRequest.create({
      student: student._id,
      studentName: student.fullName || 'Student',
      studentDepartment: student.department || 'Computer Applications',
      studentRollNo: student.rollNo || '',
      studentAvatar: student.avatarUrl || '',
      alumni: alumni._id,
      alumniName: alumni.fullName || 'Alumni Mentor',
      topic: topic || 'Career Guidance',
      message: message.trim(),
      status: 'pending'
    });

    try {
      const notif = await Notification.create({
        recipient: alumni._id,
        sender: student._id,
        senderName: student.fullName || 'Campus Member',
        senderAvatar: student.avatarUrl,
        type: 'MENTORSHIP_REQUEST',
        priority: 'high',
        title: 'Mentorship Request',
        content: `${student.fullName} sent you a mentorship request.`,
        link: '/alumni?tab=requests'
      });
      if (notif) {
        sendNotificationToUser(alumni._id, notif);
        sendWebPushNotification(alumni._id, notif);
      }
    } catch (err) {
      console.warn('Mentorship request notification error:', err.message);
    }

    return res.status(201).json({
      success: true,
      message: `Mentorship inquiry submitted to ${alumni.fullName}!`,
      request: newRequest
    });
  } catch (error) {
    console.error('Error submitting mentorship request:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get user's mentorship inquiries (Student sent or Alumni incoming)
// @route   GET /api/alumni/my-requests
const getMentorshipRequests = async (req, res) => {
  try {
    const user = req.user;
    let query = {};

    if (user.role === 'alumni') {
      query.alumni = user._id;
    } else if (user.role === 'student') {
      query.student = user._id;
    } else {
      query = { $or: [{ student: user._id }, { alumni: user._id }] };
    }

    const requests = await MentorshipRequest.find(query)
      .sort({ createdAt: -1 })
      .populate('student', 'fullName email role avatarUrl department rollNo')
      .populate('alumni', 'fullName email role avatarUrl department professional');

    return res.status(200).json({
      success: true,
      count: requests.length,
      requests
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Alumni responds to a mentorship request (Accept / Reject + Feedback note)
// @route   POST /api/alumni/requests/:id/respond
const respondMentorshipRequest = async (req, res) => {
  try {
    const { id } = req.params;
    const { action, responseNote } = req.body; // action: 'accepted' | 'declined' | 'rejected'
    const alumni = req.user;

    const request = await MentorshipRequest.findById(id);
    if (!request) {
      return res.status(404).json({ success: false, message: 'Mentorship request not found.' });
    }

    if (request.alumni.toString() !== alumni._id.toString() && alumni.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Only the assigned alumni mentor can respond to this inquiry.' });
    }

    const isAccepted = action === 'accepted';
    request.status = isAccepted ? 'accepted' : 'rejected';
    request.responseNote = (responseNote || '').trim();
    request.respondedAt = new Date();
    await request.save();

    // If accepted: Automatically open 1-on-1 Direct Message conversation thread using Phase 5 architecture
    if (isAccepted) {
      const convId = [alumni._id.toString(), request.student.toString()].sort().join('_');
      await Message.create({
        type: 'direct',
        conversationId: convId,
        server: 'direct',
        channel: 'direct',
        sender: alumni._id,
        recipient: request.student,
        authorName: alumni.fullName || 'Alumni Mentor',
        authorRole: alumni.role || 'alumni',
        badge: 'ALUMNI MENTOR',
        authorAvatar: alumni.avatarUrl,
        text: `🎓 Mentorship Request Accepted (${request.topic}): ${responseNote ? `"${responseNote}"` : 'Happy to connect and guide you! Let me know your questions.'}`,
        status: 'delivered'
      });
    }

    // Trigger notification to student
    try {
      const notif = await Notification.create({
        recipient: request.student,
        sender: alumni._id,
        senderName: alumni.fullName || 'Alumni Mentor',
        senderAvatar: alumni.avatarUrl,
        type: isAccepted ? 'MENTORSHIP_ACCEPTED' : 'MENTORSHIP_REJECTED',
        priority: 'high',
        title: isAccepted ? 'Mentorship Request Accepted' : 'Mentorship Request Declined',
        content: isAccepted ? `${alumni.fullName} accepted your mentorship request.` : `${alumni.fullName} declined your mentorship request.`,
        link: isAccepted ? `/messages?dm=${alumni._id}` : '/alumni'
      });
      if (notif) {
        sendNotificationToUser(request.student, notif);
        sendWebPushNotification(request.student, notif);
      }
    } catch (err) {
      console.warn('Mentorship response notification notice:', err.message);
    }

    return res.status(200).json({
      success: true,
      message: isAccepted ? 'Mentorship request accepted and chat thread initiated.' : 'Mentorship request declined.',
      request
    });
  } catch (error) {
    console.error('Error responding to mentorship request:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Cancel or End a mentorship request
// @route   POST /api/alumni/requests/:id/cancel
const cancelMentorshipRequest = async (req, res) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;
    const user = req.user;

    const request = await MentorshipRequest.findById(id);
    if (!request) {
      return res.status(404).json({ success: false, message: 'Mentorship request not found.' });
    }

    const isStudent = request.student.toString() === user._id.toString();
    const isAlumni = request.alumni.toString() === user._id.toString();
    const isAdmin = user.role === 'admin';

    if (!isStudent && !isAlumni && !isAdmin) {
      return res.status(403).json({ success: false, message: 'Forbidden: You are not a party to this mentorship request.' });
    }

    const newStatus = request.status === 'accepted' || request.status === 'active' ? 'ended' : 'cancelled';
    request.status = newStatus;
    if (reason) request.responseNote = reason.trim();
    await request.save();

    const otherPartyId = isStudent ? request.alumni : request.student;
    try {
      const notif = await Notification.create({
        recipient: otherPartyId,
        sender: user._id,
        senderName: user.fullName || 'Campus Member',
        senderAvatar: user.avatarUrl,
        type: 'MENTORSHIP_CANCELLED',
        priority: 'normal',
        title: `Mentorship ${newStatus === 'ended' ? 'Ended' : 'Cancelled'}`,
        content: `${user.fullName} ${newStatus === 'ended' ? 'ended' : 'cancelled'} the mentorship request.`,
        link: '/alumni?tab=requests'
      }).catch(() => null);

      if (notif) {
        sendNotificationToUser(otherPartyId, notif);
      }
    } catch (err) {}

    return res.status(200).json({
      success: true,
      message: `Mentorship request ${newStatus}.`,
      request
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get alumni career & referral opportunities
// @route   GET /api/alumni/opportunities
const getAlumniOpportunities = async (req, res) => {
  try {
    const { type, workMode, department, status, search } = req.query;
    const user = req.user;

    let query = {};

    // Default to published unless requested by author or admin
    if (status) {
      query.status = status;
    } else {
      query.status = { $ne: 'archived' };
    }

    if (type && type !== 'all') {
      query.type = type;
    }

    if (workMode && workMode !== 'all') {
      query.workMode = workMode;
    }

    if (department && department !== 'all') {
      query.$or = [
        { departmentTarget: 'All Departments' },
        { departmentTarget: { $regex: department, $options: 'i' } }
      ];
    }

    if (search && search.trim()) {
      const sRegex = { $regex: search.trim(), $options: 'i' };
      const searchOr = [
        { title: sRegex },
        { company: sRegex },
        { location: sRegex },
        { description: sRegex },
        { requirements: sRegex },
        { departmentTarget: sRegex }
      ];

      if (query.$or) {
        query = { $and: [query, { $or: searchOr }] };
      } else {
        query.$or = searchOr;
      }
    }

    let opportunities = await AlumniOpportunity.find(query).sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: opportunities.length,
      opportunities
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get single opportunity by ID
// @route   GET /api/alumni/opportunities/:id
const getOpportunityById = async (req, res) => {
  try {
    const opp = await AlumniOpportunity.findById(req.params.id);
    if (!opp) {
      return res.status(404).json({ success: false, message: 'Opportunity not found' });
    }
    return res.status(200).json({ success: true, opportunity: opp });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Alumni / Faculty / Staff / Admin posts a career opportunity or referral
// @route   POST /api/alumni/opportunities
const createAlumniOpportunity = async (req, res) => {
  try {
    const user = req.user;
    if (!hasPermission(user.role, 'alumni:post_opportunity')) {
      return res.status(403).json({ success: false, message: 'Forbidden: Only verified alumni, faculty, staff, or admins can post referral opportunities.' });
    }

    const { title, company, location, type, workMode, deadline, description, requirements, applyLinkOrEmail, departmentTarget } = req.body;

    if (!title || !company || !description) {
      return res.status(400).json({ success: false, message: 'Title, company, and description are required.' });
    }

    const opportunity = await AlumniOpportunity.create({
      author: user._id,
      authorName: user.fullName || 'Alumni Member',
      authorCompany: company || user.professional?.company || 'Industry Partner',
      authorRole: user.titleOrDesignation || user.professional?.role || 'Senior Professional',
      authorAvatar: user.avatarUrl || '',
      title: title.trim(),
      company: company.trim(),
      location: location || 'Coimbatore / Hybrid',
      type: type || 'referral',
      workMode: workMode || 'hybrid',
      status: 'published',
      deadline: deadline ? new Date(deadline) : undefined,
      description: description.trim(),
      requirements: Array.isArray(requirements) ? requirements : (requirements ? [requirements] : []),
      applyLinkOrEmail: applyLinkOrEmail || user.email || '',
      departmentTarget: departmentTarget || 'All Departments'
    });

    // Send targeted opportunity notification to relevant students
    try {
      const targetQuery = { role: 'student', isActive: true };
      if (departmentTarget && departmentTarget !== 'All Departments') {
        const depts = departmentTarget.split(/&|,|\/|\bor\b/i).map(d => d.trim()).filter(Boolean);
        if (depts.length > 0) {
          targetQuery.$or = depts.map(d => ({ department: new RegExp(d, 'i') }));
        }
      }
      const eligibleStudents = await User.find(targetQuery).sort({ createdAt: -1 }).limit(100).select('_id');
      for (const s of eligibleStudents) {
        if (s._id.toString() !== user._id.toString()) {
          const notif = await Notification.create({
            recipient: s._id,
            sender: user._id,
            senderName: user.fullName || 'Alumni Member',
            senderAvatar: user.avatarUrl,
            type: 'OPPORTUNITY',
            priority: 'high',
            title: `New Opportunity: ${title}`,
            content: `New ${type || 'career'} opportunity at ${company} posted by ${user.fullName}.`,
            link: '/alumni?tab=opportunities'
          }).catch(() => null);

          if (notif) {
            sendNotificationToUser(s._id, notif);
            sendWebPushNotification(s._id, notif);
          }
        }
      }
    } catch (err) {
      console.error('Opportunity notification notice error:', err);
    }

    return res.status(201).json({
      success: true,
      message: 'Career opportunity published to campus alumni portal!',
      opportunity
    });
  } catch (error) {
    console.error('Error creating opportunity:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update an existing opportunity
// @route   PUT /api/alumni/opportunities/:id
const updateAlumniOpportunity = async (req, res) => {
  try {
    const { id } = req.params;
    const user = req.user;

    const opp = await AlumniOpportunity.findById(id);
    if (!opp) {
      return res.status(404).json({ success: false, message: 'Opportunity not found' });
    }

    if (opp.author.toString() !== user._id.toString() && user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Forbidden: You can only edit your own posted opportunities.' });
    }

    const allowedUpdates = ['title', 'company', 'location', 'type', 'workMode', 'status', 'deadline', 'description', 'requirements', 'applyLinkOrEmail', 'departmentTarget'];
    allowedUpdates.forEach(field => {
      if (req.body[field] !== undefined) {
        opp[field] = req.body[field];
      }
    });

    await opp.save();

    return res.status(200).json({
      success: true,
      message: 'Opportunity updated successfully.',
      opportunity: opp
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update opportunity status (published / closed / archived)
// @route   PATCH /api/alumni/opportunities/:id/status
const updateOpportunityStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const user = req.user;

    if (!['published', 'closed', 'archived'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status. Allowed: published, closed, archived.' });
    }

    const opp = await AlumniOpportunity.findById(id);
    if (!opp) {
      return res.status(404).json({ success: false, message: 'Opportunity not found' });
    }

    if (opp.author.toString() !== user._id.toString() && user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Forbidden: Only creator or admin can update status.' });
    }

    opp.status = status;
    await opp.save();

    return res.status(200).json({
      success: true,
      message: `Opportunity status updated to ${status}.`,
      opportunity: opp
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Delete opportunity
// @route   DELETE /api/alumni/opportunities/:id
const deleteAlumniOpportunity = async (req, res) => {
  try {
    const { id } = req.params;
    const user = req.user;

    const opp = await AlumniOpportunity.findById(id);
    if (!opp) {
      return res.status(404).json({ success: false, message: 'Opportunity not found' });
    }

    if (opp.author.toString() !== user._id.toString() && user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Forbidden: Only creator or admin can delete opportunity.' });
    }

    await opp.deleteOne();

    return res.status(200).json({
      success: true,
      message: 'Opportunity deleted successfully.'
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Apply for an opportunity (with DB unique index enforcement)
// @route   POST /api/alumni/opportunities/:id/apply
const applyForOpportunity = async (req, res) => {
  try {
    const { id } = req.params;
    const { resumeUrl, coverLetter } = req.body;
    const applicant = req.user;

    const opp = await AlumniOpportunity.findById(id);
    if (!opp) {
      return res.status(404).json({ success: false, message: 'Opportunity not found' });
    }

    if (opp.status !== 'published') {
      return res.status(400).json({ success: false, message: 'This opportunity is no longer accepting applications.' });
    }

    // Check duplicate application in app logic before DB insert for clean error message
    const existing = await OpportunityApplication.findOne({
      opportunity: opp._id,
      applicant: applicant._id
    });

    if (existing) {
      return res.status(400).json({
        success: false,
        message: 'Duplicate Application: You have already submitted an application for this opportunity.'
      });
    }

    let application;
    try {
      application = await OpportunityApplication.create({
        opportunity: opp._id,
        applicant: applicant._id,
        applicantName: applicant.fullName || 'Applicant',
        applicantEmail: applicant.email || '',
        applicantDepartment: applicant.department || '',
        resumeUrl: (resumeUrl || '').trim(),
        coverLetter: (coverLetter || '').trim(),
        status: 'pending'
      });
    } catch (dbErr) {
      if (dbErr.code === 11000) {
        return res.status(400).json({
          success: false,
          message: 'Duplicate Application: You have already submitted an application for this opportunity.'
        });
      }
      throw dbErr;
    }

    // Increment applicationsCount on opportunity
    opp.applicationsCount = (opp.applicationsCount || 0) + 1;
    await opp.save();

    // Notify opportunity author
    try {
      const notif = await Notification.create({
        recipient: opp.author,
        sender: applicant._id,
        senderName: applicant.fullName || 'Applicant',
        senderAvatar: applicant.avatarUrl,
        type: 'OPPORTUNITY_APPLICATION',
        priority: 'high',
        title: 'New Application Received',
        content: `${applicant.fullName} applied for ${opp.title}.`,
        link: `/alumni?tab=opportunities&oppId=${opp._id}`
      }).catch(() => null);

      if (notif) {
        sendNotificationToUser(opp.author, notif);
      }
    } catch (err) {}

    return res.status(201).json({
      success: true,
      message: 'Application submitted successfully!',
      application
    });
  } catch (error) {
    console.error('Error applying for opportunity:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get applications for a specific opportunity (ONLY author or admin)
// @route   GET /api/alumni/opportunities/:id/applications
const getOpportunityApplications = async (req, res) => {
  try {
    const { id } = req.params;
    const user = req.user;

    const opp = await AlumniOpportunity.findById(id);
    if (!opp) {
      return res.status(404).json({ success: false, message: 'Opportunity not found' });
    }

    // STRICT ISOLATION GUARD: ONLY author or admin can view applications
    if (opp.author.toString() !== user._id.toString() && user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You do not have permission to view applicant submissions for this opportunity.'
      });
    }

    const applications = await OpportunityApplication.find({ opportunity: id })
      .sort({ createdAt: -1 })
      .populate('applicant', 'fullName email role avatarUrl department rollNo skills professional');

    return res.status(200).json({
      success: true,
      count: applications.length,
      applications
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get authenticated user's submitted applications
// @route   GET /api/alumni/my-applications
const getMyApplications = async (req, res) => {
  try {
    const user = req.user;
    const applications = await OpportunityApplication.find({ applicant: user._id })
      .sort({ createdAt: -1 })
      .populate({
        path: 'opportunity',
        select: 'title company location type workMode status authorName authorCompany'
      });

    return res.status(200).json({
      success: true,
      count: applications.length,
      applications
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update applicant status (reviewing, shortlisted, rejected, accepted)
// @route   PATCH /api/alumni/applications/:id/status
const updateApplicationStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, notes } = req.body;
    const user = req.user;

    if (!['pending', 'reviewing', 'shortlisted', 'rejected', 'accepted'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status.' });
    }

    const app = await OpportunityApplication.findById(id).populate('opportunity');
    if (!app) {
      return res.status(404).json({ success: false, message: 'Application not found' });
    }

    if (app.opportunity.author.toString() !== user._id.toString() && user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Forbidden: Only the opportunity creator or admin can update application status.' });
    }

    app.status = status;
    if (notes) app.notes = notes.trim();
    await app.save();

    // Notify applicant
    try {
      const notif = await Notification.create({
        recipient: app.applicant,
        sender: user._id,
        senderName: user.fullName || 'Recruiter',
        senderAvatar: user.avatarUrl,
        type: 'OPPORTUNITY_APPLICATION_STATUS',
        priority: 'high',
        title: `Application Update: ${app.opportunity.title}`,
        content: `Your application status for "${app.opportunity.title}" at ${app.opportunity.company} was updated to ${status.toUpperCase()}.`,
        link: '/alumni?tab=my-applications'
      }).catch(() => null);

      if (notif) {
        sendNotificationToUser(app.applicant, notif);
      }
    } catch (err) {}

    return res.status(200).json({
      success: true,
      message: `Application status updated to ${status}.`,
      application: app
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Applicant withdraws application
// @route   POST /api/alumni/applications/:id/withdraw
const withdrawApplication = async (req, res) => {
  try {
    const { id } = req.params;
    const user = req.user;

    const app = await OpportunityApplication.findById(id);
    if (!app) {
      return res.status(404).json({ success: false, message: 'Application not found' });
    }

    if (app.applicant.toString() !== user._id.toString() && user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Forbidden: You can only withdraw your own applications.' });
    }

    if (app.status === 'withdrawn') {
      return res.status(400).json({ success: false, message: 'Application is already withdrawn.' });
    }

    app.status = 'withdrawn';
    await app.save();

    // Decrement applicationsCount on opportunity if > 0
    await AlumniOpportunity.findByIdAndUpdate(app.opportunity, { $inc: { applicationsCount: -1 } });

    return res.status(200).json({
      success: true,
      message: 'Application withdrawn successfully.',
      application: app
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  getAlumniDirectory,
  toggleMentorAvailability,
  submitMentorshipRequest,
  getMentorshipRequests,
  respondMentorshipRequest,
  cancelMentorshipRequest,
  getAlumniOpportunities,
  getOpportunityById,
  createAlumniOpportunity,
  updateAlumniOpportunity,
  updateOpportunityStatus,
  deleteAlumniOpportunity,
  applyForOpportunity,
  getOpportunityApplications,
  getMyApplications,
  updateApplicationStatus,
  withdrawApplication
};
