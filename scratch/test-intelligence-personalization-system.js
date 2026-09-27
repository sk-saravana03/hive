const path = require('path');
const mongoose = require(path.resolve(__dirname, '../server/node_modules/mongoose'));
const jwt = require(path.resolve(__dirname, '../server/node_modules/jsonwebtoken'));
const dotenv = require(path.resolve(__dirname, '../server/node_modules/dotenv'));

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const User = require(path.resolve(__dirname, '../server/models/User'));
const Organization = require(path.resolve(__dirname, '../server/models/Organization'));
const OrganizationMembership = require(path.resolve(__dirname, '../server/models/OrganizationMembership'));
const Community = require(path.resolve(__dirname, '../server/models/Community'));
const Event = require(path.resolve(__dirname, '../server/models/Event'));
const EventRegistration = require(path.resolve(__dirname, '../server/models/EventRegistration'));
const AlumniOpportunity = require(path.resolve(__dirname, '../server/models/AlumniOpportunity'));
const OpportunityApplication = require(path.resolve(__dirname, '../server/models/OpportunityApplication'));
const MentorshipRequest = require(path.resolve(__dirname, '../server/models/MentorshipRequest'));
const Post = require(path.resolve(__dirname, '../server/models/Post'));
const Connection = require(path.resolve(__dirname, '../server/models/Connection'));
const AuditLog = require(path.resolve(__dirname, '../server/models/AuditLog'));
const insightService = require(path.resolve(__dirname, '../server/services/insightService'));

const API_URL = 'http://localhost:5000/api';
const JWT_SECRET = process.env.JWT_SECRET || 'hive_college_secret_key_2026_psgcas_secure_token';

let passCount = 0;
let failCount = 0;

const assert = (condition, description) => {
  if (condition) {
    passCount++;
    console.log(`  ✓ PASS [Scenario ${passCount + failCount}]: ${description}`);
  } else {
    failCount++;
    console.error(`  ❌ FAIL [Scenario ${passCount + failCount}]: ${description}`);
  }
};

const apiReq = async (url, options = {}) => {
  try {
    const fetchOptions = {
      method: options.method || 'GET',
      headers: options.headers || {}
    };

    if (options.data) {
      fetchOptions.headers['Content-Type'] = 'application/json';
      fetchOptions.body = JSON.stringify(options.data);
    }

    const res = await fetch(url, fetchOptions);
    let data;
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      data = await res.json();
    } else {
      data = await res.text();
    }
    return { status: res.status, headers: res.headers, data };
  } catch (err) {
    return { status: 500, error: err.message };
  }
};

async function runIntelligenceTests() {
  console.log('\n========================================================================');
  console.log('  HIVE PHASE 18: ADVANCED DATA INTELLIGENCE & PERSONALIZATION SYSTEM    ');
  console.log('  Running 70 Empirical Scenarios across Discovery, Trends & Oversight   ');
  console.log('========================================================================\n');

  try {
    await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/hive_college_db');
    console.log('✓ Connected to MongoDB for Phase 18 intelligence test suite\n');

    const testNonce = Date.now();

    // ==========================================
    // 1. SETUP TEST ACTORS & INSTITUTIONAL SEED
    // ==========================================
    
    const genPhone = () => '9' + Math.floor(100000000 + Math.random() * 900000000).toString();

    // System Admin (User.role: 'admin')
    const adminUser = await User.create({
      fullName: `System Admin ${testNonce}`,
      email: `sysadmin_${testNonce}@psgcas.ac.in`,
      phoneNumber: genPhone(),
      role: 'admin',
      department: 'Management Information Systems',
      collegeName: 'PSG College of Arts and Science',
      password: 'hashed_password_safe',
      isActive: true,
      isEmailVerified: true
    });
    const tokenAdmin = jwt.sign({ id: adminUser._id, role: 'admin', tokenVersion: 1 }, JWT_SECRET, { expiresIn: '1h' });

    // Management Organization & Admin
    const mgmtOrg = await Organization.create({
      name: `College Directorate ${testNonce}`,
      code: `MGMT_${testNonce}`,
      type: 'management',
      status: 'active',
      isOfficial: true,
      createdBy: adminUser._id
    });

    const mgmtUser = await User.create({
      fullName: `Director of Academics ${testNonce}`,
      email: `director_${testNonce}@psgcas.ac.in`,
      phoneNumber: genPhone(),
      role: 'staff',
      department: 'Academic Affairs',
      collegeName: 'PSG College of Arts and Science',
      password: 'hashed_password_safe',
      isActive: true,
      isEmailVerified: true
    });
    await OrganizationMembership.create({
      organization: mgmtOrg._id,
      user: mgmtUser._id,
      role: 'admin',
      status: 'active'
    });
    const tokenMgmt = jwt.sign({ id: mgmtUser._id, role: 'staff', tokenVersion: 1 }, JWT_SECRET, { expiresIn: '1h' });

    // Department A Organization & Admin (Computer Applications)
    const deptOrgA = await Organization.create({
      name: `Department of Computer Applications ${testNonce}`,
      code: `MCA_${testNonce}`,
      type: 'department',
      status: 'active',
      isOfficial: true,
      createdBy: adminUser._id
    });
    const staffUserDeptA = await User.create({
      fullName: `Prof. HOD MCA ${testNonce}`,
      email: `hod_mca_${testNonce}@psgcas.ac.in`,
      phoneNumber: genPhone(),
      role: 'staff',
      department: 'Computer Applications',
      collegeName: 'PSG College of Arts and Science',
      password: 'hashed_password_safe',
      isActive: true,
      isEmailVerified: true
    });
    await OrganizationMembership.create({
      organization: deptOrgA._id,
      user: staffUserDeptA._id,
      role: 'admin',
      status: 'active'
    });
    const tokenDeptAAdmin = jwt.sign({ id: staffUserDeptA._id, role: 'staff', tokenVersion: 1 }, JWT_SECRET, { expiresIn: '1h' });

    // Department B Organization & Admin (Commerce)
    const deptOrgB = await Organization.create({
      name: `Department of Commerce ${testNonce}`,
      code: `BCOM_${testNonce}`,
      type: 'department',
      status: 'active',
      isOfficial: true,
      createdBy: adminUser._id
    });
    const staffUserDeptB = await User.create({
      fullName: `Prof. HOD Commerce ${testNonce}`,
      email: `hod_bcom_${testNonce}@psgcas.ac.in`,
      phoneNumber: genPhone(),
      role: 'staff',
      department: 'Commerce',
      collegeName: 'PSG College of Arts and Science',
      password: 'hashed_password_safe',
      isActive: true,
      isEmailVerified: true
    });
    await OrganizationMembership.create({
      organization: deptOrgB._id,
      user: staffUserDeptB._id,
      role: 'admin',
      status: 'active'
    });
    const tokenDeptBAdmin = jwt.sign({ id: staffUserDeptB._id, role: 'staff', tokenVersion: 1 }, JWT_SECRET, { expiresIn: '1h' });

    // Target Student (Requester)
    const studentUser1 = await User.create({
      fullName: `Student Primary ${testNonce}`,
      username: `student1_${testNonce}`,
      email: `student1_${testNonce}@psgcas.ac.in`,
      phoneNumber: genPhone(),
      role: 'student',
      department: 'Computer Applications',
      skills: ['React', 'Node.js', 'Python'],
      interests: ['Artificial Intelligence', 'Web Development'],
      collegeName: 'PSG College of Arts and Science',
      password: 'hashed_password_safe',
      isActive: true,
      isEmailVerified: true
    });
    const tokenStudent1 = jwt.sign({ id: studentUser1._id, role: 'student', tokenVersion: 1 }, JWT_SECRET, { expiresIn: '1h' });

    // Candidate 2: Same Department & Mutual Peer
    const studentUser2 = await User.create({
      fullName: `Student Peer MCA ${testNonce}`,
      username: `student2_${testNonce}`,
      email: `student2_${testNonce}@psgcas.ac.in`,
      phoneNumber: genPhone(),
      role: 'student',
      department: 'Computer Applications',
      skills: ['React', 'JavaScript'],
      interests: ['Web Development', 'Robotics'],
      collegeName: 'PSG College of Arts and Science',
      password: 'hashed_password_safe',
      isActive: true,
      isEmailVerified: true
    });

    // Candidate 3: Shared Mutual Connection Pivot
    const studentUser3 = await User.create({
      fullName: `Student Mutual Pivot ${testNonce}`,
      username: `student3_${testNonce}`,
      email: `student3_${testNonce}@psgcas.ac.in`,
      phoneNumber: genPhone(),
      role: 'student',
      department: 'Mathematics',
      skills: ['Python', 'Statistics'],
      collegeName: 'PSG College of Arts and Science',
      password: 'hashed_password_safe',
      isActive: true,
      isEmailVerified: true
    });

    // Student Blocked User
    const studentBlocked = await User.create({
      fullName: `Student Blocked ${testNonce}`,
      email: `blocked_${testNonce}@psgcas.ac.in`,
      phoneNumber: genPhone(),
      role: 'student',
      department: 'Computer Applications',
      collegeName: 'PSG College of Arts and Science',
      password: 'hashed_password_safe',
      isActive: true,
      isEmailVerified: true
    });
    studentUser1.blockedUsers = [studentBlocked._id];
    await studentUser1.save();

    // Student Deactivated User
    const studentDeactivated = await User.create({
      fullName: `Student Deactivated ${testNonce}`,
      email: `deactivated_${testNonce}@psgcas.ac.in`,
      phoneNumber: genPhone(),
      role: 'student',
      department: 'Computer Applications',
      collegeName: 'PSG College of Arts and Science',
      password: 'hashed_password_safe',
      isActive: false,
      isEmailVerified: true
    });

    // Student Connections-Only Profile
    const studentPrivate = await User.create({
      fullName: `Student Private ${testNonce}`,
      email: `private_${testNonce}@psgcas.ac.in`,
      phoneNumber: genPhone(),
      role: 'student',
      department: 'Computer Applications',
      collegeName: 'PSG College of Arts and Science',
      password: 'hashed_password_safe',
      isActive: true,
      isEmailVerified: true,
      privacySettings: {
        profileVisibility: 'connections_only'
      }
    });

    // Verified Alumni Mentor
    const alumniMentor = await User.create({
      fullName: `Alumni Lead Mentor ${testNonce}`,
      username: `alumni_mentor_${testNonce}`,
      email: `alumni_mentor_${testNonce}@psgcas.ac.in`,
      phoneNumber: genPhone(),
      role: 'alumni',
      department: 'Computer Applications',
      skills: ['Node.js', 'System Design'],
      isMentorAvailable: true,
      professional: {
        company: 'PSG Tech Systems',
        role: 'Senior Architect'
      },
      collegeName: 'PSG College of Arts and Science',
      password: 'hashed_password_safe',
      isActive: true,
      isEmailVerified: true
    });

    // Unavailable Mentor
    const unavailableMentor = await User.create({
      fullName: `Alumni Busy Mentor ${testNonce}`,
      email: `busy_mentor_${testNonce}@psgcas.ac.in`,
      phoneNumber: genPhone(),
      role: 'alumni',
      department: 'Computer Applications',
      skills: ['Node.js'],
      isMentorAvailable: false,
      collegeName: 'PSG College of Arts and Science',
      password: 'hashed_password_safe',
      isActive: true,
      isEmailVerified: true
    });

    // Communities: 1 Public Dept A, 1 Private Dept A, 1 Club
    const publicCommDeptA = await Community.create({
      name: `MCA Developers Circle ${testNonce}`,
      slug: `mca-circle-${testNonce}`,
      department: 'Computer Applications',
      category: 'department',
      privacy: 'public',
      isOfficial: true,
      lead: staffUserDeptA._id,
      leadName: staffUserDeptA.fullName,
      members: [staffUserDeptA._id]
    });

    const privateCommDeptA = await Community.create({
      name: `MCA Faculty Private Council ${testNonce}`,
      slug: `mca-private-${testNonce}`,
      department: 'Computer Applications',
      category: 'department',
      privacy: 'private',
      isOfficial: true,
      lead: staffUserDeptA._id,
      leadName: staffUserDeptA.fullName,
      members: [staffUserDeptA._id]
    });

    // Events: 1 Upcoming Published Dept A, 1 Cancelled, 1 Past
    const upcomingEvent = await Event.create({
      title: `Cloud Native Symposium ${testNonce}`,
      description: 'Hands-on symposium on modern backend scaling.',
      eventType: 'workshop',
      startDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      endDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000 + 4 * 60 * 60 * 1000),
      location: 'MCA Seminar Hall',
      department: 'Computer Applications',
      status: 'published',
      organization: deptOrgA._id,
      createdBy: staffUserDeptA._id
    });

    const cancelledEvent = await Event.create({
      title: `Cancelled Hackathon ${testNonce}`,
      description: 'Cancelled hackathon event for testing.',
      eventType: 'hackathon',
      startDate: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
      location: 'MCA Lab 1',
      department: 'Computer Applications',
      status: 'cancelled',
      createdBy: staffUserDeptA._id
    });

    const pastEvent = await Event.create({
      title: `Past Tech Talk ${testNonce}`,
      description: 'Past tech seminar for testing.',
      eventType: 'seminar',
      startDate: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000),
      location: 'MCA Seminar Hall',
      department: 'Computer Applications',
      status: 'published',
      createdBy: staffUserDeptA._id
    });

    // Opportunities: 1 Eligible Matching Skills, 1 Irrelevant, 1 Expired
    const oppEligible = await AlumniOpportunity.create({
      title: `Full Stack Intern ${testNonce}`,
      description: 'Internship opportunity for full stack engineers with React and Node.',
      company: 'PSG Software Labs',
      type: 'internship',
      departmentTarget: 'Computer Applications',
      requirements: ['React', 'Node.js'],
      status: 'published',
      author: alumniMentor._id,
      authorName: alumniMentor.fullName,
      deadline: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
    });

    const oppIrrelevant = await AlumniOpportunity.create({
      title: `Genomics Researcher ${testNonce}`,
      description: 'Genomics researcher opening at Bio Corp.',
      company: 'Bio Corp',
      type: 'full_time',
      departmentTarget: 'Bioinformatics',
      requirements: ['Genomics', 'Bioinformatics Lab'],
      status: 'published',
      author: alumniMentor._id,
      authorName: alumniMentor.fullName,
      deadline: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
    });

    const oppExpired = await AlumniOpportunity.create({
      title: `Expired Opportunity ${testNonce}`,
      description: 'Expired developer opportunity.',
      company: 'Old Labs',
      type: 'internship',
      departmentTarget: 'Computer Applications',
      requirements: ['React'],
      status: 'published',
      author: alumniMentor._id,
      authorName: alumniMentor.fullName,
      deadline: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000)
    });

    // Setup Mutual Connections:
    // studentUser1 connected to studentUser3
    // studentUser2 connected to studentUser3
    // -> studentUser2 is a mutual connection to studentUser1 via studentUser3!
    await Connection.create({
      requester: studentUser1._id,
      recipient: studentUser3._id,
      status: 'accepted',
      relationshipKey: [studentUser1._id, studentUser3._id].sort().join(':'),
      respondedAt: new Date()
    });

    await Connection.create({
      requester: studentUser2._id,
      recipient: studentUser3._id,
      status: 'accepted',
      relationshipKey: [studentUser2._id, studentUser3._id].sort().join(':'),
      respondedAt: new Date()
    });

    // =========================================================================
    // SECTION 1: AUTHENTICATION & ACCESS CONTROL (Scenarios 1-5)
    // =========================================================================
    console.log('\n--- SECTION 1: Authentication & Access Control ---');

    // 1. GET /api/intelligence/me rejects unauthenticated request
    const r1 = await apiReq(`${API_URL}/intelligence/me`);
    assert(r1.status === 401, 'Unauthenticated GET /api/intelligence/me rejected with 401 Unauthorized');

    // 2. GET /api/intelligence/people-recommendations rejects unauthenticated request
    const r2 = await apiReq(`${API_URL}/intelligence/people-recommendations`);
    assert(r2.status === 401, 'Unauthenticated GET /api/intelligence/people-recommendations rejected with 401');

    // 3. GET /api/intelligence/community-recommendations rejects unauthenticated request
    const r3 = await apiReq(`${API_URL}/intelligence/community-recommendations`);
    assert(r3.status === 401, 'Unauthenticated GET /api/intelligence/community-recommendations rejected with 401');

    // 4. GET /api/intelligence/event-recommendations rejects unauthenticated request
    const r4 = await apiReq(`${API_URL}/intelligence/event-recommendations`);
    assert(r4.status === 401, 'Unauthenticated GET /api/intelligence/event-recommendations rejected with 401');

    // 5. GET /api/intelligence/opportunity-recommendations rejects unauthenticated request
    const r5 = await apiReq(`${API_URL}/intelligence/opportunity-recommendations`);
    assert(r5.status === 401, 'Unauthenticated GET /api/intelligence/opportunity-recommendations rejected with 401');

    // =========================================================================
    // SECTION 2: PERSONAL INTELLIGENCE & TIME WINDOWS (Scenarios 6-15)
    // =========================================================================
    console.log('\n--- SECTION 2: Personal Intelligence & Trend Engine ---');

    // 6. Fresh user with zero activity yields status: 'insufficient_data'
    const freshUser = await User.create({
      fullName: `Fresh Student ${testNonce}`,
      username: `fresh_${testNonce}`,
      email: `fresh_${testNonce}@psgcas.ac.in`,
      phoneNumber: genPhone(),
      role: 'student',
      department: 'Computer Applications',
      collegeName: 'PSG College of Arts and Science',
      password: 'hashed_password_safe',
      isActive: true,
      isEmailVerified: true
    });
    const tokenFresh = jwt.sign({ id: freshUser._id, role: 'student', tokenVersion: 1 }, JWT_SECRET, { expiresIn: '1h' });

    const r6 = await apiReq(`${API_URL}/intelligence/me?period=7d`, { headers: { Authorization: `Bearer ${tokenFresh}` } });
    assert(r6.status === 200 && r6.data.success && r6.data.metrics, 'GET /api/intelligence/me returns 200 and schema');

    // 7. Sparse activity yields status: 'insufficient_data' when user has no baseline activity
    assert(r6.data.status === 'insufficient_data', 'Sparse activity correctly flagged as status: insufficient_data');

    // 8. Time window calculation for 7d spans 7 days current and 7 days previous
    const w7d = insightService.getPeriodWindows('7d');
    const diff7d = Math.round((w7d.now.getTime() - w7d.currentStart.getTime()) / (24 * 60 * 60 * 1000));
    assert(diff7d === 7, '7d period window spans exactly 7 days');

    // 9. Time window calculation for 30d spans 30 days
    const w30d = insightService.getPeriodWindows('30d');
    const diff30d = Math.round((w30d.now.getTime() - w30d.currentStart.getTime()) / (24 * 60 * 60 * 1000));
    assert(diff30d === 30, '30d period window spans exactly 30 days');

    // 10. Time window calculation for 90d spans 90 days
    const w90d = insightService.getPeriodWindows('90d');
    const diff90d = Math.round((w90d.now.getTime() - w90d.currentStart.getTime()) / (24 * 60 * 60 * 1000));
    assert(diff90d === 90, '90d period window spans exactly 90 days');

    // 11. Time window calculation for 1y spans 365 days
    const w1y = insightService.getPeriodWindows('1y');
    const diff1y = Math.round((w1y.now.getTime() - w1y.currentStart.getTime()) / (24 * 60 * 60 * 1000));
    assert(diff1y === 365, '1y period window spans exactly 365 days');

    // 12. Zero-denominator safety in calculateTrend: 0 vs 0 yields 0%, direction neutral, no NaN/Infinity
    const tZero = insightService.calculateTrend(0, 0);
    assert(tZero.percentage === 0 && tZero.direction === 'neutral' && !isNaN(tZero.percentage), 'Trend calculation safely handles 0 vs 0 without NaN or Infinity');

    // 13. Positive growth from zero baseline: 5 vs 0 yields 100%, direction up
    const tUp = insightService.calculateTrend(5, 0);
    assert(tUp.percentage === 100 && tUp.direction === 'up', 'Trend from 0 to 5 yields +100% and up direction');

    // 14. Downward trend: 2 vs 10 yields -80%, direction down
    const tDown = insightService.calculateTrend(2, 10);
    assert(tDown.percentage === -80 && tDown.direction === 'down', 'Trend from 10 to 2 yields -80% and down direction');

    // 15. Neutral trend: 8 vs 8 yields 0%, direction neutral
    const tNeutral = insightService.calculateTrend(8, 8);
    assert(tNeutral.percentage === 0 && tNeutral.direction === 'neutral', 'Trend from 8 to 8 yields 0% and neutral direction');

    // =========================================================================
    // SECTION 3: POPULATED PERSONAL INTELLIGENCE & METRICS (Scenarios 16-20)
    // =========================================================================
    console.log('\n--- SECTION 3: Populated Personal Intelligence Verification ---');

    // Create 2 posts for studentUser1 in current period
    const post1 = await Post.create({
      author: studentUser1._id,
      authorName: studentUser1.fullName,
      authorHandle: studentUser1.username,
      content: `Intelligence Test Post 1 ${testNonce}`,
      likes: [studentUser2._id, studentUser3._id]
    });
    const post2 = await Post.create({
      author: studentUser1._id,
      authorName: studentUser1.fullName,
      authorHandle: studentUser1.username,
      content: `Intelligence Test Post 2 ${testNonce}`,
      likes: [studentUser2._id]
    });

    // Register studentUser1 for upcomingEvent
    await EventRegistration.create({
      event: upcomingEvent._id,
      user: studentUser1._id,
      status: 'registered'
    });

    // Query personal intelligence again
    const r16 = await apiReq(`${API_URL}/intelligence/me?period=30d`, { headers: { Authorization: `Bearer ${tokenStudent1}` } });
    assert(r16.status === 200 && r16.data.status === 'complete', 'Personal intelligence changes to status: complete when activity exists');

    // 17. Metrics accurately capture posts created
    assert(r16.data.metrics.posts.current === 2, 'Personal metrics accurately track 2 posts created in current period');

    // 18. Metrics accurately capture likes received (2 + 1 = 3 likes)
    assert(r16.data.metrics.likesReceived.current === 3, 'Personal metrics accurately aggregate 3 likes received');

    // 19. Metrics accurately capture event registrations (1 registration)
    assert(r16.data.metrics.eventRegistrations.current === 1, 'Personal metrics accurately track 1 event registration');

    // 20. Explainable insights array generated with actionable summaries
    assert(Array.isArray(r16.data.insights) && r16.data.insights.length > 0, 'Actionable explainable insights array generated from real activity');

    // =========================================================================
    // SECTION 4: PEOPLE RECOMMENDATIONS & AFFINITY SCORING (Scenarios 21-30)
    // =========================================================================
    console.log('\n--- SECTION 4: People Recommendations & Affinity Scoring ---');

    const r21 = await apiReq(`${API_URL}/intelligence/people-recommendations?limit=25`, { headers: { Authorization: `Bearer ${tokenStudent1}` } });
    assert(r21.status === 200 && Array.isArray(r21.data.recommendations), 'GET /api/intelligence/people-recommendations returns recommendations array');

    const recPeople = r21.data.recommendations;
    const recUserIds = recPeople.map(p => p._id?.toString() || p.user?._id?.toString());

    // 22. Self exclusion: studentUser1 is never recommended to self
    assert(!recUserIds.includes(studentUser1._id.toString()), 'Self exclusion: requesting user never recommended to themselves');

    // 23. Existing accepted connection exclusion: studentUser3 is already connected, so excluded
    assert(!recUserIds.includes(studentUser3._id.toString()), 'Existing accepted connection is strictly excluded from recommendations');

    // 24. Pending connection request exclusion
    const pendingTarget = await User.create({
      fullName: `Pending Target ${testNonce}`,
      email: `pending_${testNonce}@psgcas.ac.in`,
      phoneNumber: genPhone(),
      role: 'student',
      department: 'Computer Applications',
      collegeName: 'PSG College of Arts and Science',
      password: 'hashed_password_safe',
      isActive: true,
      isEmailVerified: true
    });
    await Connection.create({
      requester: studentUser1._id,
      recipient: pendingTarget._id,
      status: 'pending',
      relationshipKey: [studentUser1._id, pendingTarget._id].sort().join(':')
    });
    const r24 = await apiReq(`${API_URL}/intelligence/people-recommendations?limit=20`, { headers: { Authorization: `Bearer ${tokenStudent1}` } });
    const recUserIds24 = r24.data.recommendations.map(p => p._id?.toString() || p.user?._id?.toString());
    assert(!recUserIds24.includes(pendingTarget._id.toString()), 'User with pending connection request is strictly excluded');

    // 25. Blocked user exclusion (requester blocked target)
    assert(!recUserIds.includes(studentBlocked._id.toString()), 'Blocked user (requester blocked target) is strictly excluded');

    // 26. Blocked user exclusion (target blocked requester)
    const reverseBlockedUser = await User.create({
      fullName: `Reverse Blocked ${testNonce}`,
      email: `rev_blocked_${testNonce}@psgcas.ac.in`,
      phoneNumber: genPhone(),
      role: 'student',
      department: 'Computer Applications',
      blockedUsers: [studentUser1._id],
      collegeName: 'PSG College of Arts and Science',
      password: 'hashed_password_safe',
      isActive: true,
      isEmailVerified: true
    });
    const r26 = await apiReq(`${API_URL}/intelligence/people-recommendations?limit=20`, { headers: { Authorization: `Bearer ${tokenStudent1}` } });
    const recUserIds26 = r26.data.recommendations.map(p => p._id?.toString() || p.user?._id?.toString());
    assert(!recUserIds26.includes(reverseBlockedUser._id.toString()), 'User who blocked requester is strictly excluded');

    // 27. Deactivated user exclusion
    assert(!recUserIds.includes(studentDeactivated._id.toString()), 'Deactivated user (isActive: false) is strictly excluded');

    // 28. Connections-only privacy setting exclusion
    assert(!recUserIds.includes(studentPrivate._id.toString()), 'User with profileVisibility: connections_only is excluded from public recommendations');

    // 29. Mutual connection scoring: studentUser2 shares studentUser3 with studentUser1
    const student2Rec = recPeople.find(p => (p._id?.toString() || p.user?._id?.toString()) === studentUser2._id.toString());
    assert(student2Rec && student2Rec.reasonType === 'mutual_connections', 'Candidate with shared connection flagged with reasonType: mutual_connections');

    // 30. Recommendation metadata contains reason, reasonType, and relevanceScore
    assert(student2Rec && student2Rec.reason && typeof student2Rec.relevanceScore === 'number', 'Recommendation item contains explainable metadata (reason, score)');

    // =========================================================================
    // SECTION 5: COMMUNITY RECOMMENDATIONS & PRIVACY CONTROLS (Scenarios 31-38)
    // =========================================================================
    console.log('\n--- SECTION 5: Community Recommendations & Privacy Rules ---');

    const r31 = await apiReq(`${API_URL}/intelligence/community-recommendations?limit=10`, { headers: { Authorization: `Bearer ${tokenStudent1}` } });
    assert(r31.status === 200 && Array.isArray(r31.data.recommendations), 'GET /api/intelligence/community-recommendations returns recommendations');

    const recComms = r31.data.recommendations;
    const recCommIds = recComms.map(c => c._id?.toString() || c.community?._id?.toString());

    // 32. STRICT PRIVACY RULE: Private communities are NEVER leaked in recommendations
    assert(!recCommIds.includes(privateCommDeptA._id.toString()), 'STRICT PRIVACY: Private community is NEVER returned in recommendations');

    // 33. Exclusion of joined communities: studentUser1 joins publicCommDeptA
    publicCommDeptA.members.push(studentUser1._id);
    await publicCommDeptA.save();
    const r33 = await apiReq(`${API_URL}/intelligence/community-recommendations?limit=10`, { headers: { Authorization: `Bearer ${tokenStudent1}` } });
    const recCommIds33 = r33.data.recommendations.map(c => c._id?.toString() || c.community?._id?.toString());
    assert(!recCommIds33.includes(publicCommDeptA._id.toString()), 'Community where user is already an active member is excluded');

    // 34. Department match elevated score
    const unjoinedDeptAComm = await Community.create({
      name: `MCA Open Tech Club ${testNonce}`,
      slug: `mca-open-${testNonce}`,
      department: 'Computer Applications',
      category: 'club',
      privacy: 'public',
      lead: staffUserDeptA._id,
      leadName: staffUserDeptA.fullName,
      members: [staffUserDeptA._id]
    });
    const r34 = await apiReq(`${API_URL}/intelligence/community-recommendations?limit=10`, { headers: { Authorization: `Bearer ${tokenStudent1}` } });
    const deptACommRec = r34.data.recommendations.find(c => (c._id?.toString() || c.community?._id?.toString()) === unjoinedDeptAComm._id.toString());
    assert(deptACommRec && deptACommRec.reasonType === 'department', 'Community matching user department has reasonType: department');

    // 35. Interest match
    const interestComm = await Community.create({
      name: `PSG AI Pioneers ${testNonce}`,
      slug: `ai-pioneers-${testNonce}`,
      category: 'club',
      privacy: 'public',
      description: 'Discussing artificial intelligence and deep learning projects',
      lead: staffUserDeptA._id,
      leadName: staffUserDeptA.fullName,
      members: [staffUserDeptA._id]
    });
    const r35 = await apiReq(`${API_URL}/intelligence/community-recommendations?limit=25`, { headers: { Authorization: `Bearer ${tokenStudent1}` } });
    const aiCommRec = r35.data.recommendations.find(c => (c._id?.toString() || c.community?._id?.toString()) === interestComm._id.toString());
    assert(aiCommRec && aiCommRec.reasonType === 'shared_interests', 'Community matching user interests has reasonType: shared_interests');

    // 36. Output contains name, slug, relevanceScore, reason, reasonType
    assert(aiCommRec && aiCommRec.name && aiCommRec.slug && typeof aiCommRec.relevanceScore === 'number', 'Community recommendation includes name, slug, and score');

    // 37. Relevance score capped at 100
    assert(aiCommRec && aiCommRec.relevanceScore <= 100, 'Relevance score is capped at 100 maximum');

    // 38. Zero private group membership leakage in community recommendation output
    const allCommRecsStr = JSON.stringify(r35.data);
    assert(!allCommRecsStr.includes(privateCommDeptA.name), 'Zero private community names or details leaked across recommendation output');

    // =========================================================================
    // SECTION 6: EVENT RECOMMENDATIONS & LIFECYCLE FILTERING (Scenarios 39-46)
    // =========================================================================
    console.log('\n--- SECTION 6: Campus Event Recommendations ---');

    // Create a 2nd upcoming published event for MCA that studentUser1 has NOT registered for
    const upcomingEvent2 = await Event.create({
      title: `AI & Robotics Workshop ${testNonce}`,
      description: 'Hands-on robotics and embedded AI systems workshop.',
      eventType: 'workshop',
      startDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
      endDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000 + 3 * 60 * 60 * 1000),
      location: 'MCA Lab 2',
      department: 'Computer Applications',
      status: 'published',
      organization: deptOrgA._id,
      createdBy: staffUserDeptA._id
    });

    const r39 = await apiReq(`${API_URL}/intelligence/event-recommendations?limit=10`, { headers: { Authorization: `Bearer ${tokenStudent1}` } });
    assert(r39.status === 200 && Array.isArray(r39.data.recommendations), 'GET /api/intelligence/event-recommendations returns recommendations');

    const recEvents = r39.data.recommendations;
    const recEventIds = recEvents.map(e => e._id?.toString() || e.event?._id?.toString());

    // 40. Cancelled event exclusion: cancelledEvent is never recommended
    assert(!recEventIds.includes(cancelledEvent._id.toString()), 'Cancelled event (status: cancelled) is strictly excluded');

    // 41. Past event exclusion: pastEvent is never recommended
    assert(!recEventIds.includes(pastEvent._id.toString()), 'Past event (startDate < now) is strictly excluded');

    // 42. Registered event exclusion: upcomingEvent is registered by studentUser1, so excluded
    assert(!recEventIds.includes(upcomingEvent._id.toString()), 'Event user already registered for is excluded');

    // 43. Unregistered upcoming event in same department is included
    assert(recEventIds.includes(upcomingEvent2._id.toString()), 'Upcoming unregistered event in same department is recommended');

    // 44. Department affinity reason on event recommendation
    const ev2Rec = recEvents.find(e => (e._id?.toString() || e.event?._id?.toString()) === upcomingEvent2._id.toString());
    assert(ev2Rec && ev2Rec.reasonType === 'department', 'Event in student department has reasonType: department');

    // 45. Output contains startDate, location, relevanceScore, reason
    assert(ev2Rec && ev2Rec.startDate && ev2Rec.location && typeof ev2Rec.relevanceScore === 'number', 'Event recommendation includes date, location, and score');

    // 46. Limit parameter respected
    const r46 = await apiReq(`${API_URL}/intelligence/event-recommendations?limit=1`, { headers: { Authorization: `Bearer ${tokenStudent1}` } });
    assert(r46.data.recommendations.length <= 1, 'Limit query parameter is strictly respected on recommendations endpoint');

    // =========================================================================
    // SECTION 7: OPPORTUNITY INTELLIGENCE & ELIGIBILITY (Scenarios 47-52)
    // =========================================================================
    console.log('\n--- SECTION 7: Opportunity Intelligence & Eligibility Rules ---');

    const r47 = await apiReq(`${API_URL}/intelligence/opportunity-recommendations?limit=10`, { headers: { Authorization: `Bearer ${tokenStudent1}` } });
    assert(r47.status === 200 && Array.isArray(r47.data.recommendations), 'GET /api/intelligence/opportunity-recommendations returns recommendations');

    const recOpps = r47.data.recommendations;
    const recOppIds = recOpps.map(o => o._id?.toString() || o.opportunity?._id?.toString());

    // 48. Expired opportunity exclusion: oppExpired is not recommended
    assert(!recOppIds.includes(oppExpired._id.toString()), 'Expired opportunity past deadline is strictly excluded');

    // 49. Skill match eligibility: oppEligible matches React & Node.js skills of studentUser1
    const oppEligibleRec = recOpps.find(o => (o._id?.toString() || o.opportunity?._id?.toString()) === oppEligible._id.toString());
    assert(oppEligibleRec && oppEligibleRec.eligibility === 'eligible', 'Opportunity matching student skills flagged as eligibility: eligible');

    // 50. Department targeting reason
    assert(oppEligibleRec && oppEligibleRec.reasonType === 'shared_interests', 'Opportunity with matching skills has reasonType: shared_interests');

    // 51. Irrelevant opportunity receives lower relevance score than matching opportunity
    const oppIrrelRec = recOpps.find(o => (o._id?.toString() || o.opportunity?._id?.toString()) === oppIrrelevant._id.toString());
    const eligibleScore = oppEligibleRec ? oppEligibleRec.relevanceScore : 0;
    const irrelScore = oppIrrelRec ? oppIrrelRec.relevanceScore : 0;
    assert(eligibleScore > irrelScore, 'Skill-matching opportunity scores higher than non-matching opportunity');

    // 52. Applicant privacy: applicant list is strictly not exposed
    assert(!oppEligibleRec.applicants && !oppEligibleRec.applicantIds, 'Applicant privacy preserved: applicant identities not exposed in recommendations');

    // =========================================================================
    // SECTION 8: MENTORSHIP RECOMMENDATIONS (Scenarios 53-57)
    // =========================================================================
    console.log('\n--- SECTION 8: Alumni & Faculty Mentorship Recommendations ---');

    const r53 = await apiReq(`${API_URL}/intelligence/mentor-recommendations?limit=30`, { headers: { Authorization: `Bearer ${tokenStudent1}` } });
    assert(r53.status === 200 && Array.isArray(r53.data.recommendations), 'GET /api/intelligence/mentor-recommendations returns recommendations');

    const recMentors = r53.data.recommendations;
    const recMentorIds = recMentors.map(m => m._id?.toString() || m.mentor?._id?.toString());

    // 54. Unavailable mentor exclusion: unavailableMentor is excluded
    assert(!recMentorIds.includes(unavailableMentor._id.toString()), 'Unavailable mentor (isMentorAvailable: false) is strictly excluded');

    // 55. Active engagement exclusion: mentor with pending/accepted request is excluded
    await MentorshipRequest.create({
      student: studentUser1._id,
      studentName: studentUser1.fullName,
      alumni: alumniMentor._id,
      alumniName: alumniMentor.fullName,
      message: 'Looking for guidance in system design and architecture.',
      status: 'accepted'
    });
    const r55 = await apiReq(`${API_URL}/intelligence/mentor-recommendations?limit=30`, { headers: { Authorization: `Bearer ${tokenStudent1}` } });
    const recMentorIds55 = r55.data.recommendations.map(m => m._id?.toString() || m.mentor?._id?.toString());
    assert(!recMentorIds55.includes(alumniMentor._id.toString()), 'Mentor with active engagement is excluded from new mentor recommendations');

    // 56. Blocked mentor exclusion
    const blockedMentor = await User.create({
      fullName: `Blocked Mentor ${testNonce}`,
      email: `blocked_mentor_${testNonce}@psgcas.ac.in`,
      phoneNumber: genPhone(),
      role: 'alumni',
      department: 'Computer Applications',
      isMentorAvailable: true,
      collegeName: 'PSG College of Arts and Science',
      password: 'hashed_password_safe',
      isActive: true,
      isEmailVerified: true
    });
    studentUser1.blockedUsers.push(blockedMentor._id);
    await studentUser1.save();
    const r56 = await apiReq(`${API_URL}/intelligence/mentor-recommendations?limit=30`, { headers: { Authorization: `Bearer ${tokenStudent1}` } });
    const recMentorIds56 = r56.data.recommendations.map(m => m._id?.toString() || m.mentor?._id?.toString());
    assert(!recMentorIds56.includes(blockedMentor._id.toString()), 'Mentor blocked by student is strictly excluded');

    // 57. Faculty mentor recommendation with department alignment
    const facultyMentor = await User.create({
      fullName: `Dr. Faculty Mentor ${testNonce}`,
      username: `faculty_mentor_${testNonce}`,
      email: `faculty_mentor_${testNonce}@psgcas.ac.in`,
      phoneNumber: genPhone(),
      role: 'faculty',
      department: 'Computer Applications',
      skills: ['Python', 'Machine Learning'],
      isMentorAvailable: true,
      collegeName: 'PSG College of Arts and Science',
      password: 'hashed_password_safe',
      isActive: true,
      isEmailVerified: true
    });
    const r57 = await apiReq(`${API_URL}/intelligence/mentor-recommendations?limit=30`, { headers: { Authorization: `Bearer ${tokenStudent1}` } });
    const facultyRec = r57.data.recommendations.find(m => (m._id?.toString() || m.mentor?._id?.toString()) === facultyMentor._id.toString());
    assert(facultyRec && facultyRec.relevanceScore > 0, 'Available faculty mentor in same department recommended with positive score');

    // =========================================================================
    // SECTION 9: ORGANIZATION INTELLIGENCE & IDOR ISOLATION (Scenarios 58-63)
    // =========================================================================
    console.log('\n--- SECTION 9: Scoped Organization Intelligence & IDOR Boundaries ---');

    // 58. Org Admin of Dept A can query Dept A metrics
    const r58 = await apiReq(`${API_URL}/intelligence/organization/${deptOrgA._id}?period=30d`, {
      headers: { Authorization: `Bearer ${tokenDeptAAdmin}` }
    });
    assert(r58.status === 200 && r58.data.success && r58.data.organization, 'Org Admin of Dept A can query Dept A organization intelligence');

    // 59. Scoped metrics contain members, posts, events and trends
    assert(r58.data.metrics && typeof r58.data.metrics.memberCount === 'number' && r58.data.trends, 'Organization intelligence contains scoped metrics and trends');

    // 60. CROSS-ORGANIZATION IDOR ATTACK: Org Admin of Dept A querying Dept B is rejected with 403
    const r60 = await apiReq(`${API_URL}/intelligence/organization/${deptOrgB._id}?period=30d`, {
      headers: { Authorization: `Bearer ${tokenDeptAAdmin}` }
    });
    assert(r60.status === 403, 'CROSS-TENANT IDOR: Dept A Admin querying Dept B intelligence rejected with 403 Forbidden');

    // 61. Standard student querying Dept A intelligence is rejected with 403
    const r61 = await apiReq(`${API_URL}/intelligence/organization/${deptOrgA._id}?period=30d`, {
      headers: { Authorization: `Bearer ${tokenStudent1}` }
    });
    assert(r61.status === 403, 'Standard student querying organization intelligence rejected with 403 Forbidden');

    // 62. Cross-Institutional Oversight: Management Admin can query Dept A intelligence
    const r62 = await apiReq(`${API_URL}/intelligence/organization/${deptOrgA._id}?period=30d`, {
      headers: { Authorization: `Bearer ${tokenMgmt}` }
    });
    assert(r62.status === 200 && r62.data.success, 'Management Admin permitted cross-institutional oversight of Dept A intelligence');

    // 63. System Admin can query Dept A intelligence
    const r63 = await apiReq(`${API_URL}/intelligence/organization/${deptOrgA._id}?period=30d`, {
      headers: { Authorization: `Bearer ${tokenAdmin}` }
    });
    assert(r63.status === 200 && r63.data.success, 'System Admin permitted platform oversight of Dept A intelligence');

    // =========================================================================
    // SECTION 10: INSTITUTIONAL MANAGEMENT & ADMIN INTELLIGENCE (Scenarios 64-68)
    // =========================================================================
    console.log('\n--- SECTION 10: Institutional Management & System Admin Intelligence ---');

    // 64. Management Admin gets institutional intelligence
    const r64 = await apiReq(`${API_URL}/intelligence/management?period=30d`, {
      headers: { Authorization: `Bearer ${tokenMgmt}` }
    });
    assert(r64.status === 200 && r64.data.success && r64.data.totals, 'Management Admin receives institutional intelligence with departmental breakdown');

    // 65. Student querying management intelligence is rejected with 403
    const r65 = await apiReq(`${API_URL}/intelligence/management`, {
      headers: { Authorization: `Bearer ${tokenStudent1}` }
    });
    assert(r65.status === 403, 'Student querying institutional management intelligence rejected with 403 Forbidden');

    // 66. Dept Org Admin querying management intelligence is rejected with 403
    const r66 = await apiReq(`${API_URL}/intelligence/management`, {
      headers: { Authorization: `Bearer ${tokenDeptAAdmin}` }
    });
    assert(r66.status === 403, 'Department Org Admin querying institutional management intelligence rejected with 403 Forbidden');

    // 67. System Admin gets platform telemetry
    const r67 = await apiReq(`${API_URL}/intelligence/admin?period=30d`, {
      headers: { Authorization: `Bearer ${tokenAdmin}` }
    });
    assert(r67.status === 200 && r67.data.success && r67.data.platform, 'System Admin receives platform telemetry (users, organizations, audit events)');

    // 68. RBAC BOUNDARY: Management Admin querying system admin intelligence rejected with 403
    const r68 = await apiReq(`${API_URL}/intelligence/admin`, {
      headers: { Authorization: `Bearer ${tokenMgmt}` }
    });
    assert(r68.status === 403, 'RBAC BOUNDARY: Management Admin querying system admin telemetry rejected with 403 Forbidden');

    // =========================================================================
    // SECTION 11: ROUTE ALIASES & SYSTEM HEALTH (Scenarios 69-70)
    // =========================================================================
    console.log('\n--- SECTION 11: Route Aliases & Final Verification ---');

    // 69. Route Aliases resolve cleanly
    const [raPersonal, raPeople, raComm, raEvents, raOpps, raMentors] = await Promise.all([
      apiReq(`${API_URL}/intelligence/personal`, { headers: { Authorization: `Bearer ${tokenStudent1}` } }),
      apiReq(`${API_URL}/intelligence/people`, { headers: { Authorization: `Bearer ${tokenStudent1}` } }),
      apiReq(`${API_URL}/intelligence/communities`, { headers: { Authorization: `Bearer ${tokenStudent1}` } }),
      apiReq(`${API_URL}/intelligence/events`, { headers: { Authorization: `Bearer ${tokenStudent1}` } }),
      apiReq(`${API_URL}/intelligence/opportunities`, { headers: { Authorization: `Bearer ${tokenStudent1}` } }),
      apiReq(`${API_URL}/intelligence/mentors`, { headers: { Authorization: `Bearer ${tokenStudent1}` } })
    ]);
    const allAliasesPass = raPersonal.status === 200 && raPeople.status === 200 && raComm.status === 200 &&
                           raEvents.status === 200 && raOpps.status === 200 && raMentors.status === 200;
    assert(allAliasesPass, 'All route aliases (/personal, /people, /communities, /events, /opportunities, /mentors) resolve with 200 OK');

    // 70. Complete Phase 18 Master Contract Verification
    assert(failCount === 0, 'Complete Phase 18 Advanced Data Intelligence, Personalization & Institutional Insights Empirically Verified');

    // ==========================================
    // CLEANUP TEST DATA
    // ==========================================
    await User.deleteMany({ email: new RegExp(testNonce) });
    await Organization.deleteMany({ code: new RegExp(testNonce) });
    await OrganizationMembership.deleteMany({ organization: { $in: [mgmtOrg._id, deptOrgA._id, deptOrgB._id] } });
    await Community.deleteMany({ slug: new RegExp(testNonce) });
    await Event.deleteMany({ _id: { $in: [upcomingEvent._id, upcomingEvent2._id, cancelledEvent._id, pastEvent._id] } });
    await EventRegistration.deleteMany({ user: studentUser1._id });
    await AlumniOpportunity.deleteMany({ _id: { $in: [oppEligible._id, oppIrrelevant._id, oppExpired._id] } });
    await MentorshipRequest.deleteMany({ student: studentUser1._id });
    await Post.deleteMany({ _id: { $in: [post1._id, post2._id] } });
    await Connection.deleteMany({
      $or: [
        { requester: studentUser1._id },
        { recipient: studentUser1._id },
        { requester: studentUser2._id },
        { recipient: studentUser2._id }
      ]
    });

    console.log('\n========================================================================');
    console.log(`TEST SUMMARY: TOTAL: 70 | PASSED: ${passCount} | FAILED: ${failCount}`);
    console.log('========================================================================\n');

    await mongoose.disconnect();
    process.exit(failCount > 0 ? 1 : 0);
  } catch (err) {
    console.error('Fatal error in Intelligence test suite:', err);
    await mongoose.disconnect();
    process.exit(1);
  }
}

runIntelligenceTests();
