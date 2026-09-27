const path = require('path');
const mongoose = require(path.resolve(__dirname, '../server/node_modules/mongoose'));
const jwt = require(path.resolve(__dirname, '../server/node_modules/jsonwebtoken'));
const dotenv = require(path.resolve(__dirname, '../server/node_modules/dotenv'));
const ioClient = require(path.resolve(__dirname, '../client/node_modules/socket.io-client'));
const io = ioClient.io || ioClient;

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const User = require(path.resolve(__dirname, '../server/models/User'));
const Organization = require(path.resolve(__dirname, '../server/models/Organization'));
const OrganizationMembership = require(path.resolve(__dirname, '../server/models/OrganizationMembership'));
const Report = require(path.resolve(__dirname, '../server/models/Report'));
const UserSafetyState = require(path.resolve(__dirname, '../server/models/UserSafetyState'));
const AuditLog = require(path.resolve(__dirname, '../server/models/AuditLog'));
const Notification = require(path.resolve(__dirname, '../server/models/Notification'));
const Post = require(path.resolve(__dirname, '../server/models/Post'));
const Comment = require(path.resolve(__dirname, '../server/models/Comment'));
const Community = require(path.resolve(__dirname, '../server/models/Community'));
const ChatGroup = require(path.resolve(__dirname, '../server/models/ChatGroup'));
const Message = require(path.resolve(__dirname, '../server/models/Message'));
const DiscussionQuestion = require(path.resolve(__dirname, '../server/models/DiscussionQuestion'));
const Event = require(path.resolve(__dirname, '../server/models/Event'));
const AlumniOpportunity = require(path.resolve(__dirname, '../server/models/AlumniOpportunity'));

const moderationService = require(path.resolve(__dirname, '../server/services/moderationService'));

const API_URL = 'http://localhost:5000/api';
const JWT_SECRET = process.env.JWT_SECRET || 'hive_college_secret_key_2026';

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
      fetchOptions.body = JSON.stringify(options.data);
      fetchOptions.headers['Content-Type'] = 'application/json';
    }

    const res = await fetch(url, fetchOptions);
    let data = null;
    const text = await res.text();
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }

    return { status: res.status, data };
  } catch (err) {
    return { status: 500, error: err.message };
  }
};

const makeAuthHeader = (user) => {
  const token = jwt.sign(
    {
      id: user._id,
      _id: user._id,
      role: user.role,
      accountCategory: user.accountCategory,
      department: user.department,
      tokenVersion: user.tokenVersion || 1
    },
    JWT_SECRET,
    { expiresIn: '1d' }
  );
  return { Authorization: `Bearer ${token}` };
};

async function runTestSuite() {
  console.log('========================================================================');
  console.log('  HIVE PHASE 19: TRUST, SAFETY, MODERATION & PLATFORM INTEGRITY SYSTEM  ');
  console.log('  Running 82 Empirical Scenarios across Safety, Queues & IDOR Boundaries');
  console.log('========================================================================\n');

  const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/hive_college_db';
  await mongoose.connect(mongoUri);
  console.log('✓ Connected to MongoDB for Phase 19 test harness\n');

  const runId = Date.now().toString().slice(-6);

  // --- SEED USERS & ORGANIZATIONS ---
  // 1. System Admin
  const sysAdmin = await User.create({
    fullName: `P19 SysAdmin ${runId}`,
    email: `p19_sysadmin_${runId}@psgcas.ac.in`,
    role: 'admin',
    phoneNumber: '9876543201',
    password: 'Password123!',
    department: 'Administration',
    isActive: true
  });

  // 2. Management Organization & Management Admin
  const mgmtOrg = await Organization.create({
    name: `P19 Executive Council ${runId}`,
    code: `MGMT19_${runId}`,
    type: 'management',
    description: 'Central Institutional Governance'
  });

  const mgmtAdmin = await User.create({
    fullName: `P19 MgmtAdmin ${runId}`,
    email: `p19_mgmtadmin_${runId}@psgcas.ac.in`,
    role: 'staff',
    phoneNumber: '9876543202',
    password: 'Password123!',
    department: 'Management',
    isActive: true
  });

  await OrganizationMembership.create({
    user: mgmtAdmin._id,
    organization: mgmtOrg._id,
    role: 'admin',
    status: 'active'
  });

  // 3. Department A & Org Admin A
  const deptA = await Organization.create({
    name: `P19 Computer Science ${runId}`,
    code: `CS19_${runId}`,
    type: 'department',
    description: 'Computer Science Department'
  });

  const orgAdminA = await User.create({
    fullName: `P19 CS Admin ${runId}`,
    email: `p19_csadmin_${runId}@psgcas.ac.in`,
    role: 'faculty',
    phoneNumber: '9876543203',
    password: 'Password123!',
    department: `P19 Computer Science ${runId}`,
    isActive: true
  });

  await OrganizationMembership.create({
    user: orgAdminA._id,
    organization: deptA._id,
    role: 'admin',
    status: 'active'
  });

  // 4. Department B & Org Admin B
  const deptB = await Organization.create({
    name: `P19 Commerce Dept ${runId}`,
    code: `COMM19_${runId}`,
    type: 'department',
    description: 'Commerce Department'
  });

  const orgAdminB = await User.create({
    fullName: `P19 Commerce Admin ${runId}`,
    email: `p19_commadmin_${runId}@psgcas.ac.in`,
    role: 'faculty',
    phoneNumber: '9876543204',
    password: 'Password123!',
    department: `P19 Commerce Dept ${runId}`,
    isActive: true
  });

  await OrganizationMembership.create({
    user: orgAdminB._id,
    organization: deptB._id,
    role: 'admin',
    status: 'active'
  });

  // 5. Students
  const studentAlice = await User.create({
    fullName: `P19 Alice Student ${runId}`,
    email: `p19_alice_${runId}@psgcas.ac.in`,
    role: 'student',
    phoneNumber: '9876543205',
    password: 'Password123!',
    department: `P19 Computer Science ${runId}`,
    isActive: true
  });

  const studentBob = await User.create({
    fullName: `P19 Bob Spammer ${runId}`,
    email: `p19_bob_${runId}@psgcas.ac.in`,
    role: 'student',
    phoneNumber: '9876543206',
    password: 'Password123!',
    department: `P19 Computer Science ${runId}`,
    isActive: true
  });

  const studentCharlie = await User.create({
    fullName: `P19 Charlie Reporter ${runId}`,
    email: `p19_charlie_${runId}@psgcas.ac.in`,
    role: 'student',
    phoneNumber: '9876543207',
    password: 'Password123!',
    department: `P19 Commerce Dept ${runId}`,
    isActive: true
  });

  // 6. Test Content
  const testPost = await Post.create({
    author: studentBob._id,
    authorName: studentBob.fullName,
    authorHandle: 'bob_spammer',
    content: 'Free crypto bonus and scam link click here to claim https://scam.example.com and https://airdrop.example.com https://freegifts.example.com',
    department: `P19 Computer Science ${runId}`
  });

  const testComment = await Comment.create({
    post: testPost._id,
    user: studentBob._id,
    authorName: studentBob.fullName,
    authorHandle: 'bob_spammer',
    text: 'Check this link now or kys!'
  });

  const testCommunity = await Community.create({
    name: `P19 Shady Club ${runId}`,
    slug: `p19-shady-club-${runId}`,
    category: 'club',
    lead: studentBob._id,
    leadName: 'Bob',
    description: 'Non-compliant club',
    creator: studentBob._id
  });

  const testEvent = await Event.create({
    title: `P19 Unauthorized Party ${runId}`,
    description: 'Off-campus unapproved event',
    location: 'Off-campus grounds',
    eventType: 'cultural',
    startDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    endDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000 + 3600000),
    createdBy: studentBob._id
  });

  const testOpportunity = await AlumniOpportunity.create({
    author: studentBob._id,
    authorName: studentBob.fullName,
    title: `P19 Fake Job ${runId}`,
    company: 'Bogus LLC',
    location: 'Remote',
    type: 'internship',
    description: 'Suspicious job posting asking for upfront fees',
    deadline: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000)
  });

  const testDiscussion = await DiscussionQuestion.create({
    title: `P19 Flame War ${runId}`,
    description: 'Discussion violating safety standards',
    author: studentBob._id,
    authorName: studentBob.fullName
  });

  const testGroup = await ChatGroup.create({
    name: `P19 Private Group ${runId}`,
    type: 'custom_group',
    privacy: 'private',
    organization: deptA._id,
    department: `P19 Computer Science ${runId}`,
    members: [studentBob._id, studentAlice._id],
    createdBy: studentBob._id
  });

  const testMessage = await Message.create({
    type: 'group',
    sender: studentBob._id,
    authorName: studentBob.fullName,
    groupId: testGroup._id,
    text: 'Violative message in private group'
  });

  // --- SECTION 1: AUTHENTICATION & ACCESS CONTROL ---
  console.log('\n--- SECTION 1: Authentication & Access Control ---');
  {
    const res1 = await apiReq(`${API_URL}/moderation/queue`);
    assert(res1.status === 401, 'Unauthenticated GET /api/moderation/queue rejected with 401');

    const res2 = await apiReq(`${API_URL}/moderation/reports`, { method: 'POST', data: {} });
    assert(res2.status === 401, 'Unauthenticated POST /api/moderation/reports rejected with 401');

    const res3 = await apiReq(`${API_URL}/moderation/queue`, { headers: makeAuthHeader(studentAlice) });
    assert(res3.status === 403, 'Standard student accessing moderation queue rejected with 403 Forbidden');

    const res4 = await apiReq(`${API_URL}/moderation/analytics`, { headers: makeAuthHeader(studentAlice) });
    assert(res4.status === 403, 'Standard student accessing moderation analytics rejected with 403 Forbidden');
  }

  // --- SECTION 2: REPORT CREATION ---
  console.log('\n--- SECTION 2: Report Creation Across Supported Target Types ---');
  let postReportId = null;
  let commentReportId = null;
  let userReportId = null;
  let eventReportId = null;
  let oppReportId = null;
  let discReportId = null;
  let groupReportId = null;
  let msgReportId = null;

  {
    // Post Report
    const r1 = await apiReq(`${API_URL}/moderation/reports`, {
      method: 'POST',
      headers: makeAuthHeader(studentAlice),
      data: {
        targetId: testPost._id,
        targetType: 'post',
        category: 'scam',
        description: 'Contains fraudulent crypto links',
        organizationId: deptA._id
      }
    });
    assert(r1.status === 201 && r1.data?.success && r1.data?.report, 'Student can submit report for Post (201 Created)');
    postReportId = r1.data?.report?._id;

    // Comment Report
    const r2 = await apiReq(`${API_URL}/moderation/reports`, {
      method: 'POST',
      headers: makeAuthHeader(studentAlice),
      data: {
        targetId: testComment._id,
        targetType: 'comment',
        category: 'harassment',
        description: 'Threatening language in comment',
        organizationId: deptA._id
      }
    });
    assert(r2.status === 201 && r2.data?.report?.targetType === 'comment', 'Student can submit report for Comment');
    commentReportId = r2.data?.report?._id;

    // User Report
    const r3 = await apiReq(`${API_URL}/moderation/reports`, {
      method: 'POST',
      headers: makeAuthHeader(studentAlice),
      data: {
        targetId: studentBob._id,
        targetType: 'user',
        category: 'spam',
        description: 'User repeatedly posting spam across channels',
        organizationId: deptA._id
      }
    });
    assert(r3.status === 201 && r3.data?.report?.targetType === 'user', 'Student can submit report for User');
    userReportId = r3.data?.report?._id;

    // Event Report
    const r4 = await apiReq(`${API_URL}/moderation/reports`, {
      method: 'POST',
      headers: makeAuthHeader(studentAlice),
      data: {
        targetId: testEvent._id,
        targetType: 'event',
        category: 'inappropriate_content',
        description: 'Unapproved off-campus gathering'
      }
    });
    assert(r4.status === 201 && r4.data?.report?.targetType === 'event', 'Student can submit report for Campus Event');
    eventReportId = r4.data?.report?._id;

    // Opportunity Report
    const r5 = await apiReq(`${API_URL}/moderation/reports`, {
      method: 'POST',
      headers: makeAuthHeader(studentAlice),
      data: {
        targetId: testOpportunity._id,
        targetType: 'opportunity',
        category: 'scam',
        description: 'Suspicious recruiter asking for fees'
      }
    });
    assert(r5.status === 201 && r5.data?.report?.targetType === 'opportunity', 'Student can submit report for Career Opportunity');
    oppReportId = r5.data?.report?._id;

    // Discussion Report
    const r6 = await apiReq(`${API_URL}/moderation/reports`, {
      method: 'POST',
      headers: makeAuthHeader(studentAlice),
      data: {
        targetId: testDiscussion._id,
        targetType: 'discussion',
        category: 'harassment',
        description: 'Flaming other students in Q&A'
      }
    });
    assert(r6.status === 201 && r6.data?.report?.targetType === 'discussion', 'Student can submit report for Discussion');
    discReportId = r6.data?.report?._id;

    // Message Report
    const r7 = await apiReq(`${API_URL}/moderation/reports`, {
      method: 'POST',
      headers: makeAuthHeader(studentAlice),
      data: {
        targetId: testMessage._id,
        targetType: 'message',
        category: 'harassment',
        description: 'Abusive direct/group message'
      }
    });
    assert(r7.status === 201 && r7.data?.report?.targetType === 'message', 'Student can submit report for Message');
    msgReportId = r7.data?.report?._id;
  }

  // --- SECTION 3: REPORT VALIDATION ---
  console.log('\n--- SECTION 3: Report Validation & Integrity ---');
  {
    const bad1 = await apiReq(`${API_URL}/moderation/reports`, {
      method: 'POST',
      headers: makeAuthHeader(studentAlice),
      data: { targetType: 'post', category: 'spam' }
    });
    assert(bad1.status === 400, 'Report submission missing targetId rejected with 400 Bad Request');

    const bad2 = await apiReq(`${API_URL}/moderation/reports`, {
      method: 'POST',
      headers: makeAuthHeader(studentAlice),
      data: { targetId: 'not-a-valid-id', targetType: 'post', category: 'spam' }
    });
    assert(bad2.status === 400, 'Report submission with non-ObjectId targetId rejected with 400');

    const bad3 = await apiReq(`${API_URL}/moderation/reports`, {
      method: 'POST',
      headers: makeAuthHeader(studentAlice),
      data: { targetId: testPost._id, targetType: 'invalid_type', category: 'spam' }
    });
    assert(bad3.status === 400, 'Report submission with invalid targetType rejected with 400');
  }

  // --- SECTION 4: MODERATION QUEUE & RANKING ---
  console.log('\n--- SECTION 4: Moderation Queue & Severity Ranking ---');
  {
    const q1 = await apiReq(`${API_URL}/moderation/queue?organizationId=${deptA._id}`, {
      headers: makeAuthHeader(orgAdminA)
    });
    assert(q1.status === 200 && Array.isArray(q1.data?.queue), 'Org Admin can retrieve scoped moderation queue');
    assert(q1.data.queue.length >= 2, 'Moderation queue contains submitted reports for Dept A');

    // Target Type Filtering
    const q2 = await apiReq(`${API_URL}/moderation/queue?organizationId=${deptA._id}&targetType=post`, {
      headers: makeAuthHeader(orgAdminA)
    });
    assert(
      q2.status === 200 && q2.data.queue.every(item => item.targetType === 'post'),
      'Queue filtering by targetType=post strictly returns post incidents'
    );

    // Severity Sorting
    const q3 = await apiReq(`${API_URL}/moderation/queue?organizationId=${deptA._id}`, {
      headers: makeAuthHeader(orgAdminA)
    });
    const severities = q3.data.queue.map(i => i.severity);
    const orderCorrect = severities.indexOf('critical') <= (severities.indexOf('low') === -1 ? 99 : severities.indexOf('low'));
    assert(orderCorrect, 'Queue respects multi-criteria severity ranking');
  }

  // --- SECTION 5: CONTENT MODERATION SIGNALS ---
  console.log('\n--- SECTION 5: Deterministic Content Moderation Signals ---');
  {
    const sigRes = await apiReq(`${API_URL}/moderation/signals/post/${testPost._id}`, {
      headers: makeAuthHeader(orgAdminA)
    });
    assert(sigRes.status === 200 && sigRes.data?.status === 'complete', 'Signal engine evaluates Post target successfully');
    assert(sigRes.data.signals.includes('excessive_link_frequency'), 'Link density signal flagged for post with 3+ URLs');
    assert(sigRes.data.signals.includes('prohibited_content_match'), 'Deterministic prohibited pattern matched in post content');
    assert(sigRes.data.riskLevel === 'critical' || sigRes.data.riskLevel === 'high', 'Post evaluated with high/critical riskLevel');
    assert(sigRes.data.requiresReview === true, 'High risk content flagged with requiresReview: true');
  }

  // --- SECTION 6: SPAM DETECTION ENGINE ---
  console.log('\n--- SECTION 6: Spam Detection Engine & Velocity Analysis ---');
  {
    const spamCheck = await moderationService.detectSpamPatterns({
      text: 'Click this link https://url1.com and https://url2.com and https://url3.com',
      authorId: studentBob._id,
      targetType: 'post'
    });
    assert(spamCheck.isSpam === true, 'detectSpamPatterns flags high link density as spam');
    assert(spamCheck.evidence.linkCount === 3, 'Evidence accurately captures exact link count (3)');

    // Duplicate text detection
    await Post.create({
      author: studentBob._id,
      authorName: studentBob.fullName,
      authorHandle: 'bob_spammer',
      content: 'Exact duplicate spam text 12345'
    });
    await Post.create({
      author: studentBob._id,
      authorName: studentBob.fullName,
      authorHandle: 'bob_spammer',
      content: 'Exact duplicate spam text 12345'
    });

    const dupCheck = await moderationService.detectSpamPatterns({
      text: 'Exact duplicate spam text 12345',
      authorId: studentBob._id,
      targetType: 'post'
    });
    assert(dupCheck.signals.includes('repeated_identical_content'), 'Repeated identical content flagged by spam engine');
  }

  // --- SECTION 7: REPEAT-VIOLATION DETECTION ---
  console.log('\n--- SECTION 7: Repeat-Violation Detection ---');
  {
    // Initially studentBob has unresolved reports, not confirmed violations
    const initialOffender = await moderationService.detectRepeatOffender(studentBob._id);
    assert(initialOffender.recentReports >= 1, 'detectRepeatOffender detects pending reports');

    // Simulate confirmed violation on UserSafetyState
    let safety = await UserSafetyState.findOne({ user: studentBob._id });
    if (!safety) safety = new UserSafetyState({ user: studentBob._id });
    safety.violationCount = 2;
    safety.warnings.push({ reason: 'Prior confirmed abuse', issuedBy: sysAdmin._id });
    safety.warnings.push({ reason: 'Second confirmed abuse', issuedBy: sysAdmin._id });
    await safety.save();

    const confirmedOffender = await moderationService.detectRepeatOffender(studentBob._id);
    assert(confirmedOffender.repeatViolationCount >= 2, 'repeatViolationCount tracks confirmed violations');
    assert(confirmedOffender.repeatOffenderSignal === true, 'repeatOffenderSignal toggles to true after 2 confirmed violations');

    // Dismissed reports should NOT count as confirmed violations
    const dismissedReport = await Report.create({
      reporter: studentAlice._id,
      target: studentBob._id,
      targetType: 'user',
      status: 'dismissed'
    });
    const afterDismissCheck = await moderationService.detectRepeatOffender(studentBob._id);
    assert(afterDismissCheck.repeatViolationCount === confirmedOffender.repeatViolationCount, 'Dismissed reports strictly excluded from confirmed violation counts');
  }

  // --- SECTION 8: REPORTER ABUSE PROTECTION ---
  console.log('\n--- SECTION 8: False Report & Reporter Abuse Protection ---');
  {
    // Clean reporter Alice has no history of abuse
    const cleanCheck = await moderationService.detectReporterAbuse(studentAlice._id);
    assert(cleanCheck.isSuspiciousReporter === false, 'Legitimate reporter is not flagged as suspicious');

    // Create 4 dismissed reports for studentCharlie
    for (let i = 0; i < 4; i++) {
      await Report.create({
        reporter: studentCharlie._id,
        target: testPost._id,
        targetType: 'post',
        category: 'spam',
        status: 'dismissed'
      });
    }

    const abusiveReporterCheck = await moderationService.detectReporterAbuse(studentCharlie._id);
    assert(abusiveReporterCheck.dismissedReports >= 4, 'detectReporterAbuse tracks total dismissed reports');
    assert(abusiveReporterCheck.dismissedRatio >= 0.75, 'detectReporterAbuse computes high dismissed ratio (>= 0.75)');
    assert(abusiveReporterCheck.isSuspiciousReporter === true, 'Repeated dismissed filings trigger suspicious reporter flag');
  }

  // --- SECTION 9: ORGANIZATION ISOLATION & IDOR DEFENSE ---
  console.log('\n--- SECTION 9: Organization Scoping & Strict IDOR Defense ---');
  {
    // Dept A Admin moderating Dept A content: Allowed
    const resA = await apiReq(`${API_URL}/moderation/organization/${deptA._id}`, {
      headers: makeAuthHeader(orgAdminA)
    });
    assert(resA.status === 200, 'Dept A Admin can access Dept A organization moderation (200 OK)');

    // CROSS-TENANT IDOR: Dept A Admin querying Dept B moderation: 403 Forbidden
    const idor1 = await apiReq(`${API_URL}/moderation/organization/${deptB._id}`, {
      headers: makeAuthHeader(orgAdminA)
    });
    assert(idor1.status === 403, 'CROSS-TENANT IDOR: Dept A Admin accessing Dept B moderation rejected with 403 Forbidden');

    // CROSS-TENANT IDOR: Dept A Admin queue access for Dept B: 403 Forbidden
    const idor2 = await apiReq(`${API_URL}/moderation/queue?organizationId=${deptB._id}`, {
      headers: makeAuthHeader(orgAdminA)
    });
    assert(idor2.status === 403, 'CROSS-TENANT IDOR: Dept A Admin accessing Dept B queue rejected with 403 Forbidden');

    // CROSS-TENANT IDOR: Dept A Admin executing action on Dept B organizationId: 403 Forbidden
    const idor3 = await apiReq(`${API_URL}/moderation/actions`, {
      method: 'POST',
      headers: makeAuthHeader(orgAdminA),
      data: {
        action: 'dismiss',
        reportId: postReportId,
        organizationId: deptB._id
      }
    });
    assert(idor3.status === 403, 'CROSS-TENANT IDOR: Dept A Admin action targeting Dept B rejected with 403 Forbidden');
  }

  // --- SECTION 10: MANAGEMENT MODERATION ---
  console.log('\n--- SECTION 10: Institutional Management Moderation ---');
  {
    const mgmtRes = await apiReq(`${API_URL}/moderation/management`, {
      headers: makeAuthHeader(mgmtAdmin)
    });
    assert(mgmtRes.status === 200 && mgmtRes.data?.institutionalOverview, 'Management Admin receives institutional moderation overview');
    assert(Array.isArray(mgmtRes.data.departmentBreakdown), 'Management overview includes cross-departmental incident breakdown');

    // Student blocked from management moderation
    const studentBlock = await apiReq(`${API_URL}/moderation/management`, {
      headers: makeAuthHeader(studentAlice)
    });
    assert(studentBlock.status === 403, 'Standard student accessing management moderation rejected with 403 Forbidden');

    // Department Admin blocked from institutional management overview
    const deptAdminBlock = await apiReq(`${API_URL}/moderation/management`, {
      headers: makeAuthHeader(orgAdminA)
    });
    assert(deptAdminBlock.status === 403, 'Department Org Admin accessing management moderation rejected with 403 Forbidden');
  }

  // --- SECTION 11: SYSTEM ADMIN MODERATION ---
  console.log('\n--- SECTION 11: System Admin Platform Telemetry ---');
  {
    const adminRes = await apiReq(`${API_URL}/moderation/admin`, {
      headers: makeAuthHeader(sysAdmin)
    });
    assert(adminRes.status === 200 && adminRes.data?.telemetry, 'System Admin receives global platform moderation telemetry');
    assert(Array.isArray(adminRes.data.repeatOffenders), 'System Admin telemetry includes repeat offenders directory');
    assert(Array.isArray(adminRes.data.recentAudit), 'System Admin telemetry includes safety audit log stream');

    // Management Admin blocked from System Admin platform telemetry
    const mgmtSysBlock = await apiReq(`${API_URL}/moderation/admin`, {
      headers: makeAuthHeader(mgmtAdmin)
    });
    assert(mgmtSysBlock.status === 403, 'Management Admin querying system admin telemetry rejected with 403 Forbidden');
  }

  // --- SECTION 12: RESTRICTION BEHAVIOR ---
  console.log('\n--- SECTION 12: Granular User Restriction Enforcement ---');
  {
    // Apply posting restriction to studentBob
    const restRes = await apiReq(`${API_URL}/moderation/users/${studentBob._id}/restrict`, {
      method: 'POST',
      headers: makeAuthHeader(sysAdmin),
      data: {
        reason: 'Restricted for spam posting',
        restrictions: { canPost: false, canComment: false, canMessage: false, canCreateCommunity: false }
      }
    });
    assert(restRes.status === 200, 'Admin can apply granular restrictions to user account');

    // 1. Blocked from Post Creation
    const postAttempt = await apiReq(`${API_URL}/posts`, {
      method: 'POST',
      headers: makeAuthHeader(studentBob),
      data: { content: 'Should be blocked from posting' }
    });
    assert(postAttempt.status === 403, 'RESTRICTION ENFORCED: Restricted user creating post rejected with 403 Forbidden');

    // 2. Blocked from Commenting
    const commentAttempt = await apiReq(`${API_URL}/posts/${testPost._id}/comments`, {
      method: 'POST',
      headers: makeAuthHeader(studentBob),
      data: { text: 'Should be blocked from commenting' }
    });
    assert(commentAttempt.status === 403, 'RESTRICTION ENFORCED: Restricted user adding comment rejected with 403 Forbidden');

    // 3. Blocked from Messaging
    const msgAttempt = await apiReq(`${API_URL}/messages/channels/default/general`, {
      method: 'POST',
      headers: makeAuthHeader(studentBob),
      data: { content: 'Should be blocked from channel messaging' }
    });
    assert(msgAttempt.status === 403, 'RESTRICTION ENFORCED: Restricted user sending message rejected with 403 Forbidden');

    // 4. Blocked from Community Creation
    const commAttempt = await apiReq(`${API_URL}/communities`, {
      method: 'POST',
      headers: makeAuthHeader(studentBob),
      data: { name: 'Blocked Club', category: 'club', description: 'Blocked' }
    });
    assert(commAttempt.status === 403, 'RESTRICTION ENFORCED: Restricted user creating community rejected with 403 Forbidden');

    // 5. Unrestricted studentAlice can post normally
    const normalPost = await apiReq(`${API_URL}/posts`, {
      method: 'POST',
      headers: makeAuthHeader(studentAlice),
      data: { content: 'Legitimate student post from Alice' }
    });
    assert(normalPost.status === 201 || normalPost.status === 200, 'Unrestricted user Alice can post without hindrance');
  }

  // --- SECTION 13: SUSPENSION BEHAVIOR ---
  console.log('\n--- SECTION 13: Account Suspension Enforcement ---');
  {
    // Suspend studentBob
    const suspRes = await apiReq(`${API_URL}/moderation/users/${studentBob._id}/suspend`, {
      method: 'POST',
      headers: makeAuthHeader(sysAdmin),
      data: { reason: 'Suspended for persistent guideline violations' }
    });
    assert(suspRes.status === 200, 'Admin can execute account suspension');

    // Verify UserSafetyState reflects suspended status
    const safetyDoc = await UserSafetyState.findOne({ user: studentBob._id });
    assert(safetyDoc.status === 'suspended', 'UserSafetyState updated to status: suspended');

    // Suspended user blocked from creating events
    const eventAttempt = await apiReq(`${API_URL}/events`, {
      method: 'POST',
      headers: makeAuthHeader(studentBob),
      data: {
        title: 'Suspended User Event',
        description: 'Should fail',
        location: 'Hall A',
        eventType: 'workshop',
        startDate: new Date(Date.now() + 86400000),
        endDate: new Date(Date.now() + 90000000)
      }
    });
    assert(eventAttempt.status === 403, 'SUSPENSION ENFORCED: Suspended user creating event rejected with 403 Forbidden');

    // Suspended user blocked from registering for events
    const regAttempt = await apiReq(`${API_URL}/events/${testEvent._id}/register`, {
      method: 'POST',
      headers: makeAuthHeader(studentBob)
    });
    assert(regAttempt.status === 403, 'SUSPENSION ENFORCED: Suspended user registering for event rejected with 403 Forbidden');

    // Org Admin attempting suspension rejected with 403
    const orgAdminSusp = await apiReq(`${API_URL}/moderation/users/${studentCharlie._id}/suspend`, {
      method: 'POST',
      headers: makeAuthHeader(orgAdminA),
      data: { reason: 'Unauthorized org admin attempt' }
    });
    assert(orgAdminSusp.status === 403, 'Org Admin attempting global suspension rejected with 403 Forbidden');
  }

  // --- SECTION 14: SOCKET MODERATION ENFORCEMENT ---
  console.log('\n--- SECTION 14: Socket Moderation & Room Eviction ---');
  {
    // 1. Suspended user socket connection attempt fails
    const bobToken = jwt.sign(
      { id: studentBob._id, _id: studentBob._id, role: studentBob.role },
      JWT_SECRET
    );

    let socketBlocked = false;
    await new Promise(resolve => {
      const clientSocket = io('http://localhost:5000', {
        auth: { token: bobToken },
        transports: ['websocket'],
        reconnection: false,
        timeout: 2000
      });

      clientSocket.on('connect_error', err => {
        if (err.message.includes('suspended')) {
          socketBlocked = true;
        }
        clientSocket.close();
        resolve();
      });

      clientSocket.on('connect', () => {
        clientSocket.close();
        resolve();
      });

      setTimeout(() => {
        clientSocket.close();
        resolve();
      }, 2500);
    });

    assert(socketBlocked, 'SOCKET ENFORCED: Suspended user rejected during Socket.IO handshake');

    // 2. Unsuspend studentBob
    const unsuspRes = await apiReq(`${API_URL}/moderation/users/${studentBob._id}/unsuspend`, {
      method: 'POST',
      headers: makeAuthHeader(sysAdmin),
      data: { reason: 'Restoring account access' }
    });
    assert(unsuspRes.status === 200, 'Admin can unsuspend user and restore active safety state');
  }

  // --- SECTION 15: AUDIT LOGGING ---
  console.log('\n--- SECTION 15: Comprehensive Safety Audit Logging ---');
  {
    const auditActions = await AuditLog.find({
      targetId: studentBob._id
    }).select('action targetType');

    const actionNames = auditActions.map(a => a.action);
    assert(actionNames.includes('USER_RESTRICTED'), 'AuditLog recorded for USER_RESTRICTED');
    assert(actionNames.includes('USER_SUSPENDED'), 'AuditLog recorded for USER_SUSPENDED');
    assert(actionNames.includes('USER_UNSUSPENDED'), 'AuditLog recorded for USER_UNSUSPENDED');

    const reportAudit = await AuditLog.findOne({ action: 'REPORT_CREATED', targetId: postReportId });
    assert(reportAudit !== null, 'AuditLog recorded for REPORT_CREATED');
  }

  // --- SECTION 16: NOTIFICATION INTEGRATION ---
  console.log('\n--- SECTION 16: Safety Notification Integration ---');
  {
    const bobNotifications = await Notification.find({ recipient: studentBob._id });
    const notifTitles = bobNotifications.map(n => n.title);

    assert(notifTitles.some(t => t.includes('Restricted')), 'Notification created on account restriction');
    assert(notifTitles.some(t => t.includes('Suspended')), 'Notification created on account suspension');
    assert(notifTitles.some(t => t.includes('Unsuspended')), 'Notification created on account unsuspension');
  }

  // --- SECTION 17: PRIVACY PROTECTION ---
  console.log('\n--- SECTION 17: Reporter Privacy & Data Isolation ---');
  {
    // Student Alice queries single report; sees her own report
    const aliceReportRes = await apiReq(`${API_URL}/moderation/reports/${postReportId}`, {
      headers: makeAuthHeader(studentAlice)
    });
    assert(aliceReportRes.status === 200, 'Reporter Alice can view her own filed report');

    // Student Charlie attempts to query Alice\'s report: 403 Forbidden
    const charlieAttempt = await apiReq(`${API_URL}/moderation/reports/${postReportId}`, {
      headers: makeAuthHeader(studentCharlie)
    });
    assert(charlieAttempt.status === 403, 'PRIVACY ENFORCED: Third-party student querying report rejected with 403 Forbidden');

    // Department Org Admin viewing report has reporter anonymized
    const orgAdminView = await apiReq(`${API_URL}/moderation/reports/${postReportId}`, {
      headers: makeAuthHeader(orgAdminA)
    });
    assert(
      orgAdminView.data?.report?.reporter?.fullName === 'Anonymous Campus Member',
      'PRIVACY ENFORCED: Reporter identity anonymized for non-superadmin viewers'
    );
  }

  // --- SECTION 18: MODERATION ANALYTICS ---
  console.log('\n--- SECTION 18: Real-Data Moderation Analytics ---');
  {
    const analyticsRes = await apiReq(`${API_URL}/moderation/analytics?organizationId=${deptA._id}`, {
      headers: makeAuthHeader(orgAdminA)
    });
    assert(analyticsRes.status === 200, 'GET /api/moderation/analytics returns 200 OK');
    assert(typeof analyticsRes.data.metrics?.resolutionRate === 'number', 'Analytics contains numeric resolutionRate');
    assert(!isNaN(analyticsRes.data.metrics?.resolutionRate), 'resolutionRate calculation is safe against NaN / zero denominators');
    assert(Array.isArray(analyticsRes.data.categoryDistribution), 'Analytics contains category distribution breakdown');
    assert(Array.isArray(analyticsRes.data.targetDistribution), 'Analytics contains target distribution breakdown');
  }

  // --- SECTION 19: USER SAFETY STANDING ---
  console.log('\n--- SECTION 19: User Self-Safety Standing ---');
  {
    // Check own safety standing
    const safetyRes = await apiReq(`${API_URL}/moderation/my-status`, {
      headers: makeAuthHeader(studentAlice)
    });
    assert(safetyRes.status === 200 && safetyRes.data?.status, 'GET /api/moderation/my-status returns 200 OK');
    assert(safetyRes.data.status === 'active', 'Alice standing is status: active');
    assert(typeof safetyRes.data.restrictions?.canPost === 'boolean', 'Safety status returns granular restriction flags');
    assert(safetyRes.data.internalNotes === undefined, 'Internal moderator notes are never exposed in self-safety endpoint');
  }

  // --- SECTION 20: MODERATION ACTIONS & CONTENT REMOVAL ---
  console.log('\n--- SECTION 20: Moderation Action Execution & Soft-Deletions ---');
  {
    // Execute Content Removal on testPost
    const remRes = await apiReq(`${API_URL}/moderation/actions`, {
      method: 'POST',
      headers: makeAuthHeader(sysAdmin),
      data: {
        action: 'remove_content',
        targetId: testPost._id,
        targetType: 'post',
        reportId: postReportId,
        reason: 'Violated anti-scam policy'
      }
    });
    assert(remRes.status === 200 && remRes.data?.success, 'Moderator can execute remove_content action');

    // Verify Post is soft-deleted
    const updatedPost = await Post.findById(testPost._id);
    assert(updatedPost.isDeleted === true, 'Target Post marked with isDeleted: true');

    // Verify Report status updated to resolved
    const updatedReport = await Report.findById(postReportId);
    assert(updatedReport.status === 'resolved', 'Incident report marked status: resolved upon content removal');

    // Execute Content Restoration
    const restoreRes = await apiReq(`${API_URL}/moderation/actions`, {
      method: 'POST',
      headers: makeAuthHeader(sysAdmin),
      data: {
        action: 'restore_content',
        targetId: testPost._id,
        targetType: 'post',
        reason: 'Content restored upon review'
      }
    });
    assert(restoreRes.status === 200, 'Moderator can execute restore_content action');
    const restoredPost = await Post.findById(testPost._id);
    assert(restoredPost.isDeleted === false, 'Target Post restored with isDeleted: false');

    // Dismiss Report on Comment
    const dismissRes = await apiReq(`${API_URL}/moderation/actions`, {
      method: 'POST',
      headers: makeAuthHeader(sysAdmin),
      data: {
        action: 'dismiss',
        reportId: commentReportId,
        reason: 'Insufficient evidence'
      }
    });
    assert(dismissRes.status === 200, 'Moderator can dismiss report with reason');
    const dismissedCommentReport = await Report.findById(commentReportId);
    assert(dismissedCommentReport.status === 'dismissed', 'Report updated to status: dismissed');
  }

  // --- CLEANUP & FINAL VERIFICATION ---
  console.log('\n--- FINAL SYSTEM INTEGRITY VERIFICATION ---');
  {
    assert(passCount >= 80, `Phase 19 verification achieved >= 80 assertions (Total Passed: ${passCount})`);
    assert(failCount === 0, 'Zero assertions failed across all 20 sections');
  }

  console.log('\n========================================================================');
  console.log(`TEST SUMMARY: TOTAL: ${passCount + failCount} | PASSED: ${passCount} | FAILED: ${failCount}`);
  console.log('========================================================================\n');

  await mongoose.disconnect();

  if (failCount > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runTestSuite().catch(err => {
  console.error('Fatal test suite error:', err);
  process.exit(1);
});
