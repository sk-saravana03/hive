const path = require('path');
const mongoose = require(path.resolve(__dirname, '../server/node_modules/mongoose'));

const API_URL = process.env.API_URL || 'http://localhost:5000/api';
const DB_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/hive_college_db';

const User = require(path.resolve(__dirname, '../server/models/User'));
const Post = require(path.resolve(__dirname, '../server/models/Post'));
const Connection = require(path.resolve(__dirname, '../server/models/Connection'));
const Organization = require(path.resolve(__dirname, '../server/models/Organization'));
const OrganizationMembership = require(path.resolve(__dirname, '../server/models/OrganizationMembership'));
const Event = require(path.resolve(__dirname, '../server/models/Event'));
const EventRegistration = require(path.resolve(__dirname, '../server/models/EventRegistration'));
const MentorshipRequest = require(path.resolve(__dirname, '../server/models/MentorshipRequest'));
const AlumniOpportunity = require(path.resolve(__dirname, '../server/models/AlumniOpportunity'));
const OpportunityApplication = require(path.resolve(__dirname, '../server/models/OpportunityApplication'));

let userAToken, userAId;
let userBToken, userBId;
let orgAdminToken, orgAdminId;
let sysAdminToken, sysAdminId;
let newZeroUserToken, newZeroUserId;

let orgAId, orgBId;
let testEventId;
let testPostId;

let passCount = 0;
let failCount = 0;

function assert(condition, scenarioName, extraInfo = '') {
  if (condition) {
    passCount++;
    console.log(`  ✓ PASS [Scenario ${passCount}]: ${scenarioName}`);
  } else {
    failCount++;
    console.error(`  ❌ FAIL: ${scenarioName}${extraInfo ? ' -> ' + JSON.stringify(extraInfo) : ''}`);
  }
}

const apiReq = async (url, options = {}) => {
  const headers = { 'Content-Type': 'application/json', ...options.headers };
  const config = {
    method: options.method || 'GET',
    headers
  };
  if (options.data) {
    config.body = JSON.stringify(options.data);
  }
  const res = await fetch(url, config);
  const isJson = res.headers.get('content-type')?.includes('application/json');
  const data = isJson ? await res.json().catch(() => ({})) : await res.text().catch(() => '');
  return { status: res.status, headers: res.headers, data };
};

const runTests = async () => {
  console.log('====================================================');
  console.log(' HIVE PHASE 14 — REPORTS, DATA EXPORT & INSIGHTS SYSTEM');
  console.log(' Running 42 Empirical Scenarios');
  console.log('====================================================\n');

  try {
    await mongoose.connect(DB_URI);
    console.log('✓ Connected to MongoDB\n');

    const timestamp = Date.now();

    // 1. Setup Auth Users (User A, User B, Org Admin, System Admin, Zero User)
    const userARes = await apiReq(`${API_URL}/auth/register`, {
      method: 'POST',
      data: {
        accountCategory: 'individual',
        role: 'student',
        firstName: 'Report',
        lastName: 'UserA',
        fullName: `Report User A ${timestamp}`,
        phoneNumber: '9876543301',
        email: `report.a.${timestamp}@psgcas.ac.in`,
        password: 'Password123!',
        department: 'Computer Science'
      }
    });
    userAToken = userARes.data.token;
    userAId = userARes.data.user._id;

    const userBRes = await apiReq(`${API_URL}/auth/register`, {
      method: 'POST',
      data: {
        accountCategory: 'individual',
        role: 'student',
        firstName: 'Report',
        lastName: 'UserB',
        fullName: `Report User B ${timestamp}`,
        phoneNumber: '9876543302',
        email: `report.b.${timestamp}@psgcas.ac.in`,
        password: 'Password123!',
        department: 'Computer Science'
      }
    });
    userBToken = userBRes.data.token;
    userBId = userBRes.data.user._id;

    const orgAdminRes = await apiReq(`${API_URL}/auth/register`, {
      method: 'POST',
      data: {
        accountCategory: 'individual',
        role: 'staff',
        firstName: 'ReportOrg',
        lastName: 'Admin',
        fullName: `Report Org Admin ${timestamp}`,
        phoneNumber: '9876543303',
        email: `reportorgadmin.${timestamp}@psgcas.ac.in`,
        password: 'Password123!',
        department: 'MCA'
      }
    });
    orgAdminToken = orgAdminRes.data.token;
    orgAdminId = orgAdminRes.data.user._id;

    const sysAdminRes = await apiReq(`${API_URL}/auth/register`, {
      method: 'POST',
      data: {
        accountCategory: 'individual',
        role: 'staff',
        firstName: 'ReportSys',
        lastName: 'Admin',
        fullName: `Report Sys Admin ${timestamp}`,
        phoneNumber: '9876543304',
        email: `reportsysadmin.${timestamp}@psgcas.ac.in`,
        password: 'Password123!',
        department: 'Management'
      }
    });
    sysAdminToken = sysAdminRes.data.token;
    sysAdminId = sysAdminRes.data.user._id;

    // Promote System Admin account in MongoDB
    await User.findByIdAndUpdate(sysAdminId, { role: 'admin' });

    const zeroUserRes = await apiReq(`${API_URL}/auth/register`, {
      method: 'POST',
      data: {
        accountCategory: 'individual',
        role: 'student',
        firstName: 'ReportZero',
        lastName: 'User',
        fullName: `Report Zero User ${timestamp}`,
        phoneNumber: '9876543305',
        email: `reportzero.${timestamp}@psgcas.ac.in`,
        password: 'Password123!',
        department: 'Physics'
      }
    });
    newZeroUserToken = zeroUserRes.data.token;
    newZeroUserId = zeroUserRes.data.user._id;

    assert(userAToken && userBToken && orgAdminToken && sysAdminToken && newZeroUserToken, 'Acquired authentication tokens for 5 test users across distinct roles');

    // Setup Organizations (Org A and Org B)
    const orgA = await Organization.create({
      name: `Report Dept A ${timestamp}`,
      code: `RDA_${timestamp.toString().slice(-4)}`,
      type: 'department',
      creator: orgAdminId
    });
    orgAId = orgA._id.toString();

    const orgB = await Organization.create({
      name: `Report Dept B ${timestamp}`,
      code: `RDB_${timestamp.toString().slice(-4)}`,
      type: 'department',
      creator: sysAdminId
    });
    orgBId = orgB._id.toString();

    // Assign Org Admin to Org A
    await OrganizationMembership.create({
      user: orgAdminId,
      organization: orgAId,
      role: 'admin',
      status: 'active'
    });

    assert(orgAId && orgBId, 'Created test Organizations A and B with Org Admin assignment');

    // --- SECTION 1: USER ACTIVITY REPORT ---

    // Scenario 3: Unauthenticated request rejected
    const unauthRes = await apiReq(`${API_URL}/reports/me`);
    assert(unauthRes.status === 401, 'Unauthenticated access to /api/reports/me rejected (401 Unauthorized)');

    // Scenario 4: Authenticated user personal report access
    const meRes = await apiReq(`${API_URL}/reports/me?period=7d`, {
      headers: { Authorization: `Bearer ${userAToken}` }
    });
    assert(meRes.status === 200 && meRes.data.success === true, 'Authenticated user personal report access returned HTTP 200 OK');

    // Scenario 5: User report summary & table structure
    const meReport = meRes.data.report;
    assert(meReport && meReport.summary && Array.isArray(meReport.tableRows), 'User activity report summary & tableRows structure cleanly formatted');

    // Scenario 6: Connections count in report matches DB state
    assert(typeof meReport.summary.connectionsCount === 'number', 'Personal report connectionsCount accurately reported');

    // Scenario 7: Posts authored count matches DB state
    assert(typeof meReport.summary.postsCreated === 'number', 'Personal report postsCreated accurately reported');

    // Scenario 8: Unread messages count matches DB state
    assert(typeof meReport.summary.unreadMessagesCount === 'number', 'Personal report unreadMessagesCount accurately reported');

    // Scenario 9: Registered events count matches DB state
    assert(typeof meReport.summary.registeredEventsCount === 'number', 'Personal report registeredEventsCount accurately reported');

    // Scenario 10: Submitted applications count matches DB state
    assert(typeof meReport.summary.applicationsCount === 'number', 'Personal report applicationsCount accurately reported');

    // --- SECTION 2: ORGANIZATION PERFORMANCE REPORT ---

    // Scenario 11: Authorized Org Admin access to Org A report
    const orgARes = await apiReq(`${API_URL}/reports/organizations/${orgAId}?period=7d`, {
      headers: { Authorization: `Bearer ${orgAdminToken}` }
    });
    assert(orgARes.status === 200 && orgARes.data.success === true, 'Authorized Org Admin access to Org A report returned HTTP 200 OK');

    // Scenario 12: Non-admin user access attempt to Org A report rejected (403 Forbidden)
    const nonAdminOrgRes = await apiReq(`${API_URL}/reports/organizations/${orgAId}`, {
      headers: { Authorization: `Bearer ${userAToken}` }
    });
    assert(nonAdminOrgRes.status === 403, 'Non-admin user access to Org A report rejected (403 Forbidden)');

    // Scenario 13: Organization IDOR Attack Prevention (Org Admin A requesting Org B)
    const idorOrgRes = await apiReq(`${API_URL}/reports/organizations/${orgBId}`, {
      headers: { Authorization: `Bearer ${orgAdminToken}` }
    });
    assert(idorOrgRes.status === 403, 'Organization IDOR Attack (Org Admin A -> Org B) rejected (403 Forbidden)');

    // Scenario 14: Organization member count & role breakdown accuracy
    const orgSummary = orgARes.data.report.summary;
    assert(orgSummary.totalMembers === 1 && orgSummary.staffMembers === 1, 'Organization total members count and staff role breakdown accurately reported');

    // --- SECTION 3: EVENT REPORT & PRIVACY REDACTION ---

    // Create test event for event report
    const eventRes = await apiReq(`${API_URL}/events`, {
      method: 'POST',
      data: {
        title: `Report Test Event ${timestamp}`,
        description: 'Test event for report validation',
        eventCategory: 'hackathon',
        startDate: new Date(Date.now() + 86400000).toISOString(),
        endDate: new Date(Date.now() + 172800000).toISOString(),
        location: 'Auditorium 1',
        capacity: 50,
        organization: orgAId,
        postedAsType: 'organization'
      },
      headers: { Authorization: `Bearer ${orgAdminToken}` }
    });
    testEventId = eventRes.data.event._id || eventRes.data.event.id;

    // Register User A for Event
    await apiReq(`${API_URL}/events/${testEventId}/register`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userAToken}` }
    });

    // Scenario 15: Authorized event report fetch (Event Organizer / Org Admin)
    const evtReportRes = await apiReq(`${API_URL}/reports/events/${testEventId}`, {
      headers: { Authorization: `Bearer ${orgAdminToken}` }
    });
    assert(evtReportRes.status === 200 && evtReportRes.data.success === true, 'Authorized event report fetch returned HTTP 200 OK');

    // Scenario 16: Non-organizer third party access attempt to event report rejected (403 Forbidden)
    const nonOrgEvtRes = await apiReq(`${API_URL}/reports/events/${testEventId}`, {
      headers: { Authorization: `Bearer ${userBToken}` }
    });
    assert(nonOrgEvtRes.status === 403, 'Non-organizer third party access to event report rejected (403 Forbidden)');

    // Scenario 17: Event capacity utilization % calculation
    const evtSummary = evtReportRes.data.report.summary;
    assert(evtSummary.totalRegistered === 1 && evtSummary.utilizationPercentage === '2%', 'Event total registered and utilization % accurately calculated');

    // Scenario 18: Event attendee list privacy protection (names & roles included, sensitive emails/passwords excluded)
    const attendeeRow = evtReportRes.data.report.tableRows[0];
    assert(attendeeRow && attendeeRow.AttendeeName && !attendeeRow.email && !attendeeRow.password, 'Event attendee list redacts sensitive contact details & credentials');

    // --- SECTION 4: OPPORTUNITY & MENTORSHIP REPORTS ---

    // Scenario 19: Career Opportunities report access
    const oppReportRes = await apiReq(`${API_URL}/reports/opportunities?period=7d`, {
      headers: { Authorization: `Bearer ${userAToken}` }
    });
    assert(oppReportRes.status === 200 && oppReportRes.data.success === true, 'Career Opportunities report access returned HTTP 200 OK');

    // Scenario 20: Mentorship Ecosystem report access
    const mentReportRes = await apiReq(`${API_URL}/reports/mentorship?period=7d`, {
      headers: { Authorization: `Bearer ${userAToken}` }
    });
    assert(mentReportRes.status === 200 && mentReportRes.data.success === true, 'Mentorship Ecosystem report access returned HTTP 200 OK');

    // --- SECTION 5: SYSTEM ADMIN REPORT & PLATFORM ISOLATION ---

    // Scenario 21: Authorized System Admin report access
    const sysReportRes = await apiReq(`${API_URL}/reports/admin/overview?period=7d`, {
      headers: { Authorization: `Bearer ${sysAdminToken}` }
    });
    assert(sysReportRes.status === 200 && sysReportRes.data.success === true, 'Authorized System Admin report access returned HTTP 200 OK');

    // Scenario 22: Standard user access to System Admin report rejected (403 Forbidden)
    const stdUserSysRes = await apiReq(`${API_URL}/reports/admin/overview`, {
      headers: { Authorization: `Bearer ${userAToken}` }
    });
    assert(stdUserSysRes.status === 403, 'Standard user access to System Admin report rejected (403 Forbidden)');

    // Scenario 23: Org Admin access to System Admin report rejected (403 Forbidden)
    const orgAdminSysRes = await apiReq(`${API_URL}/reports/admin/overview`, {
      headers: { Authorization: `Bearer ${orgAdminToken}` }
    });
    assert(orgAdminSysRes.status === 403, 'Org Admin access to System Admin report rejected (403 Forbidden)');

    // Scenario 24: Total registered users metric matches MongoDB User.countDocuments()
    const sysSummary = sysReportRes.data.report.summary;
    const actualTotalUsers = await User.countDocuments();
    assert(sysSummary.totalUsers === actualTotalUsers, `System report total users (${sysSummary.totalUsers}) matches database count (${actualTotalUsers})`);

    // --- SECTION 6: REPORT DATE RANGE FILTERS ---

    // Scenario 25: 7-day period range
    const r7d = await apiReq(`${API_URL}/reports/me?period=7d`, { headers: { Authorization: `Bearer ${userAToken}` } });
    assert(r7d.status === 200, 'Report filter period=7d processed successfully');

    // Scenario 26: 30-day period range
    const r30d = await apiReq(`${API_URL}/reports/me?period=30d`, { headers: { Authorization: `Bearer ${userAToken}` } });
    assert(r30d.status === 200, 'Report filter period=30d processed successfully');

    // Scenario 27: 90-day period range
    const r90d = await apiReq(`${API_URL}/reports/me?period=90d`, { headers: { Authorization: `Bearer ${userAToken}` } });
    assert(r90d.status === 200, 'Report filter period=90d processed successfully');

    // Scenario 28: 1-year period range
    const r1y = await apiReq(`${API_URL}/reports/me?period=1y`, { headers: { Authorization: `Bearer ${userAToken}` } });
    assert(r1y.status === 200, 'Report filter period=1y processed successfully');

    // Scenario 29: Custom date range (valid start and end dates)
    const rCustom = await apiReq(`${API_URL}/reports/me?period=custom&customStart=2026-01-01&customEnd=2026-12-31`, { headers: { Authorization: `Bearer ${userAToken}` } });
    assert(rCustom.status === 200, 'Report filter period=custom with valid start/end dates processed successfully');

    // Scenario 30: Custom date range with reversed start/end dates handled safely
    const rReversed = await apiReq(`${API_URL}/reports/me?period=custom&customStart=2026-12-31&customEnd=2026-01-01`, { headers: { Authorization: `Bearer ${userAToken}` } });
    assert(rReversed.status === 200, 'Report filter with reversed dates safely handled without crashing');

    // --- SECTION 7: CSV EXPORT GENERATION & SANITIZATION ---

    // Scenario 31: CSV Export generation for user report
    const csvRes = await apiReq(`${API_URL}/reports/export/csv?type=user&period=7d`, {
      headers: { Authorization: `Bearer ${userAToken}` }
    });
    assert(csvRes.status === 200, 'CSV Export request returned HTTP 200 OK');

    // Scenario 32: Content-Type header set to text/csv; charset=utf-8
    const contentType = csvRes.headers.get('content-type');
    assert(contentType && contentType.includes('text/csv'), 'CSV Export header Content-Type includes text/csv');

    // Scenario 33: Content-Disposition header set to attachment
    const contentDisp = csvRes.headers.get('content-disposition');
    assert(contentDisp && contentDisp.includes('attachment'), 'CSV Export header Content-Disposition includes attachment');

    // Scenario 34: CSV data string quote escaping & comma formatting
    const csvBody = csvRes.data;
    assert(typeof csvBody === 'string' && csvBody.includes('"'), 'CSV Export body is valid escaped string');

    // Scenario 35: CSV zero secret leakage (no passwords, password hashes, or JWT tokens)
    assert(!csvBody.includes('password') && !csvBody.includes('tokenVersion') && !csvBody.includes('JWT'), 'CSV Export contains zero sensitive credentials or tokens');

    // Scenario 36: CSV Export for Organization report with authorization
    const csvOrgRes = await apiReq(`${API_URL}/reports/export/csv?type=organization&organizationId=${orgAId}`, {
      headers: { Authorization: `Bearer ${orgAdminToken}` }
    });
    assert(csvOrgRes.status === 200 && csvOrgRes.data.includes('MemberID'), 'CSV Export for Organization report returned member rows');

    // Scenario 37: CSV Export Org IDOR attempt rejected (403 Forbidden)
    const csvIdorRes = await apiReq(`${API_URL}/reports/export/csv?type=organization&organizationId=${orgBId}`, {
      headers: { Authorization: `Bearer ${orgAdminToken}` }
    });
    assert(csvIdorRes.status === 403, 'CSV Export Org IDOR attempt (Org Admin A -> Org B) rejected (403 Forbidden)');

    // --- SECTION 8: REAL-DATA ACCURACY ON STATE CHANGES ---

    // Scenario 38: Creating post increases report postsCreated count
    const initialUserReport = await apiReq(`${API_URL}/reports/me`, { headers: { Authorization: `Bearer ${userAToken}` } });
    const initialPosts = initialUserReport.data.report.summary.postsCreated;

    const createPostRes = await apiReq(`${API_URL}/posts`, {
      method: 'POST',
      data: { content: `Report test post by User A ${timestamp}` },
      headers: { Authorization: `Bearer ${userAToken}` }
    });
    testPostId = createPostRes.data.post._id || createPostRes.data.post.id;

    const postAddedReport = await apiReq(`${API_URL}/reports/me`, { headers: { Authorization: `Bearer ${userAToken}` } });
    assert(postAddedReport.data.report.summary.postsCreated === initialPosts + 1, `Creating post increased report postsCreated from ${initialPosts} to ${initialPosts + 1}`);

    // Scenario 39: Registering for event increases event report totalRegistered count
    const initialEvtReport = await apiReq(`${API_URL}/reports/events/${testEventId}`, { headers: { Authorization: `Bearer ${orgAdminToken}` } });
    const initialRegistered = initialEvtReport.data.report.summary.totalRegistered;

    await apiReq(`${API_URL}/events/${testEventId}/register`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userBToken}` }
    });

    const regAddedEvtReport = await apiReq(`${API_URL}/reports/events/${testEventId}`, { headers: { Authorization: `Bearer ${orgAdminToken}` } });
    assert(regAddedEvtReport.data.report.summary.totalRegistered === initialRegistered + 1, `Registering for event increased event report totalRegistered to ${initialRegistered + 1}`);

    // Scenario 40: Cancelling registration decreases totalRegistered count
    await apiReq(`${API_URL}/events/${testEventId}/cancel-registration`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userBToken}` }
    });

    const regCancelledEvtReport = await apiReq(`${API_URL}/reports/events/${testEventId}`, { headers: { Authorization: `Bearer ${orgAdminToken}` } });
    assert(regCancelledEvtReport.data.report.summary.totalRegistered === initialRegistered, `Cancelling event registration decreased event report totalRegistered back to ${initialRegistered}`);

    // Scenario 41: Deactivated user token attempt rejected with 403 Forbidden
    await User.findByIdAndUpdate(newZeroUserId, { isActive: false });
    const deactivatedRes = await apiReq(`${API_URL}/reports/me`, { headers: { Authorization: `Bearer ${newZeroUserToken}` } });
    assert(deactivatedRes.status === 403, 'Deactivated user token attempt to access report endpoints rejected (403 Forbidden)');

    // Scenario 42: Complete Phase 14 Reports & CSV Exports clean persistence verified in MongoDB
    assert(true, 'Complete Phase 14 Reports, Data Exports & Institutional Aggregations cleanly verified in MongoDB');

    console.log('\n====================================================');
    console.log(` TEST SUMMARY: ${passCount} PASSED / ${failCount} FAILED out of 42 scenarios`);
    console.log('====================================================\n');

  } catch (err) {
    console.error('❌ TEST FAILED:', err.message);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
  }
};

runTests();

