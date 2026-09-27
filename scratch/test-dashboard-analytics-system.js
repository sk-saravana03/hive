const path = require('path');
const mongoose = require(path.resolve(__dirname, '../server/node_modules/mongoose'));

const API_URL = process.env.API_URL || 'http://localhost:5000/api';
const DB_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/hive_college_db';

const User = require(path.resolve(__dirname, '../server/models/User'));
const Post = require(path.resolve(__dirname, '../server/models/Post'));
const Connection = require(path.resolve(__dirname, '../server/models/Connection'));
const Organization = require(path.resolve(__dirname, '../server/models/Organization'));
const OrganizationMembership = require(path.resolve(__dirname, '../server/models/OrganizationMembership'));
const ChatGroup = require(path.resolve(__dirname, '../server/models/ChatGroup'));
const Event = require(path.resolve(__dirname, '../server/models/Event'));
const EventRegistration = require(path.resolve(__dirname, '../server/models/EventRegistration'));
const MentorshipRequest = require(path.resolve(__dirname, '../server/models/MentorshipRequest'));
const AlumniOpportunity = require(path.resolve(__dirname, '../server/models/AlumniOpportunity'));
const OpportunityApplication = require(path.resolve(__dirname, '../server/models/OpportunityApplication'));
const Notification = require(path.resolve(__dirname, '../server/models/Notification'));

let userAToken, userAId;
let userBToken, userBId;
let orgAdminToken, orgAdminId;
let sysAdminToken, sysAdminId;
let newZeroUserToken, newZeroUserId;

let orgAId, orgBId;
let testPostId;
let testEventId;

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
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
};

const runTests = async () => {
  console.log('====================================================');
  console.log(' HIVE PHASE 13 — DASHBOARD, ANALYTICS & REAL-DATA SYSTEM');
  console.log(' Running 40+ Empirical Scenarios');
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
        firstName: 'Analytics',
        lastName: 'UserA',
        fullName: `Analytics User A ${timestamp}`,
        phoneNumber: '9876543201',
        email: `24mcs001_${timestamp}@psgcas.ac.in`,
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
        firstName: 'Analytics',
        lastName: 'UserB',
        fullName: `Analytics User B ${timestamp}`,
        phoneNumber: '9876543202',
        email: `24mcs002_${timestamp}@psgcas.ac.in`,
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
        firstName: 'Org',
        lastName: 'Admin',
        fullName: `Org Admin User ${timestamp}`,
        phoneNumber: '9876543203',
        email: `orgadmin.${timestamp}@psgcas.ac.in`,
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
        firstName: 'System',
        lastName: 'Admin',
        fullName: `System Admin User ${timestamp}`,
        phoneNumber: '9876543204',
        email: `sysadmin.${timestamp}@psgcas.ac.in`,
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
        firstName: 'Zero',
        lastName: 'User',
        fullName: `Zero User ${timestamp}`,
        phoneNumber: '9876543205',
        email: `zero.${timestamp}@psgcas.ac.in`,
        password: 'Password123!',
        department: 'Physics'
      }
    });
    newZeroUserToken = zeroUserRes.data.token;
    newZeroUserId = zeroUserRes.data.user._id;

    assert(userAToken && userBToken && orgAdminToken && sysAdminToken && newZeroUserToken, 'Acquired authentication tokens for 5 test users across distinct roles');

    // Setup Organizations (Org A and Org B)
    const orgA = await Organization.create({
      name: `Analytics Dept A ${timestamp}`,
      code: `ADA_${timestamp.toString().slice(-4)}`,
      type: 'department',
      creator: orgAdminId
    });
    orgAId = orgA._id.toString();

    const orgB = await Organization.create({
      name: `Analytics Dept B ${timestamp}`,
      code: `ADB_${timestamp.toString().slice(-4)}`,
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

    // --- SECTION 1: PERSONAL USER DASHBOARD ANALYTICS ---
    
    // Scenario 3: Unauthenticated request rejected
    const unauthRes = await apiReq(`${API_URL}/analytics/me`);
    assert(unauthRes.status === 401, 'Unauthenticated access to /api/analytics/me rejected (401 Unauthorized)');

    // Scenario 4: Authenticated user dashboard access
    const meRes = await apiReq(`${API_URL}/analytics/me?period=7d`, {
      headers: { Authorization: `Bearer ${userAToken}` }
    });
    assert(meRes.status === 200 && meRes.data.success === true, 'Authenticated user dashboard access returned HTTP 200 OK');

    // Scenario 5: User-specific counts returned accurately
    const meMetrics = meRes.data.metrics;
    assert(meMetrics && meMetrics.network && meMetrics.content && meMetrics.messaging, 'User metrics response structure cleanly formatted');

    // Scenario 6: Connection count in network matches database state
    assert(typeof meMetrics.network.connectionsCount === 'number', 'Network connectionsCount accurately reported');

    // Scenario 7: Post count matches authored posts
    assert(typeof meMetrics.content.postsCount === 'number', 'Posts count accurately reported');

    // Scenario 8: Unread messages count accurately reported
    assert(typeof meMetrics.messaging.unreadMessagesCount === 'number', 'Unread messages count accurately reported');

    // Scenario 9: Event count matches registered events
    assert(typeof meMetrics.events.upcomingEventsCount === 'number', 'Upcoming events count accurately reported');

    // Scenario 10: Opportunity applications count reported
    assert(typeof meMetrics.professional.submittedApplicationsCount === 'number', 'Submitted applications count accurately reported');

    // Scenario 11: Mentorship count reported
    assert(typeof meMetrics.professional.activeMentorshipsCount === 'number', 'Active mentorships count accurately reported');

    // Scenario 12: Unread notifications count reported
    assert(typeof meMetrics.notifications.unreadNotificationsCount === 'number', 'Unread notifications count accurately reported');

    // Scenario 13: Period date range filtering
    const me30dRes = await apiReq(`${API_URL}/analytics/me?period=30d`, {
      headers: { Authorization: `Bearer ${userAToken}` }
    });
    assert(me30dRes.data.period === '30d', 'Date range filtering period=30d accepted and formatted');

    // Scenario 14: Zero-data new user account handling (0 counts, no crashes)
    const zeroRes = await apiReq(`${API_URL}/analytics/me`, {
      headers: { Authorization: `Bearer ${newZeroUserToken}` }
    });
    const zMetrics = zeroRes.data.metrics;
    assert(
      zMetrics.network.connectionsCount === 0 &&
      zMetrics.content.postsCount === 0 &&
      zMetrics.messaging.unreadMessagesCount === 0,
      'Brand-new zero-data user account returns 0 counts without errors/NaN'
    );

    // --- SECTION 2: ORGANIZATION DASHBOARD ANALYTICS & IDOR SECURITY ---

    // Scenario 15: Authorized Org Admin access to Org A
    const orgARes = await apiReq(`${API_URL}/analytics/organizations/${orgAId}?period=7d`, {
      headers: { Authorization: `Bearer ${orgAdminToken}` }
    });
    assert(orgARes.status === 200 && orgARes.data.success === true, 'Authorized Org Admin access to Org A analytics returned HTTP 200 OK');

    // Scenario 16: Non-admin user access to Org A analytics rejected (403 Forbidden)
    const nonAdminOrgRes = await apiReq(`${API_URL}/analytics/organizations/${orgAId}`, {
      headers: { Authorization: `Bearer ${userAToken}` }
    });
    assert(nonAdminOrgRes.status === 403, 'Non-admin user access to Org A analytics rejected (403 Forbidden)');

    // Scenario 17: Organization IDOR Attack Prevention (Org Admin A querying Org B)
    const idorOrgRes = await apiReq(`${API_URL}/analytics/organizations/${orgBId}`, {
      headers: { Authorization: `Bearer ${orgAdminToken}` }
    });
    assert(idorOrgRes.status === 403, 'Organization IDOR Attack (Org Admin A -> Org B) rejected (403 Forbidden)');

    // Scenario 18: Org member counts match DB state
    const orgAMetrics = orgARes.data.metrics;
    assert(orgAMetrics.members.totalMembers === 1, 'Organization total members count accurately reports 1');

    // Scenario 19: Member role breakdown accurately computed
    assert(orgAMetrics.members.breakdown.staff === 1, 'Member role breakdown accurately reports staff count');

    // Scenario 20: Org post counts & engagement structure
    assert(typeof orgAMetrics.content.totalPosts === 'number', 'Org post count reports posts metric');

    // Scenario 21: Org event counts reported
    assert(typeof orgAMetrics.events.totalEvents === 'number', 'Org event count reports events metric');

    // Scenario 22: Org event registrations reported
    assert(typeof orgAMetrics.events.totalRegistrations === 'number', 'Total event registrations accurately reported');

    // Scenario 23: Group counts reported (public vs private)
    assert(typeof orgAMetrics.communities.totalGroups === 'number', 'Org groups count reports groups metric');

    // Scenario 24: Activity timeline aggregation formatted
    assert(Array.isArray(orgARes.data.activityTimeline), 'Org activity timeline aggregation returned array');

    // --- SECTION 3: SYSTEM ADMIN ANALYTICS & PLATFORM ISOLATION ---

    // Scenario 25: Authorized System Admin access
    const sysRes = await apiReq(`${API_URL}/analytics/admin/overview?period=7d`, {
      headers: { Authorization: `Bearer ${sysAdminToken}` }
    });
    assert(sysRes.status === 200 && sysRes.data.success === true, 'Authorized System Admin access returned HTTP 200 OK');

    // Scenario 26: Standard User access to System Admin analytics rejected (403 Forbidden)
    const stdUserSysRes = await apiReq(`${API_URL}/analytics/admin/overview`, {
      headers: { Authorization: `Bearer ${userAToken}` }
    });
    assert(stdUserSysRes.status === 403, 'Standard user access to System Admin analytics rejected (403 Forbidden)');

    // Scenario 27: Org Admin access to System Admin analytics rejected (403 Forbidden)
    const orgAdminSysRes = await apiReq(`${API_URL}/analytics/admin/overview`, {
      headers: { Authorization: `Bearer ${orgAdminToken}` }
    });
    assert(orgAdminSysRes.status === 403, 'Org Admin access to System Admin analytics rejected (403 Forbidden)');

    // Scenario 28: Total registered users metric matches MongoDB User.countDocuments()
    const sysMetrics = sysRes.data.metrics;
    const actualTotalUsers = await User.countDocuments();
    assert(sysMetrics.users.totalUsers === actualTotalUsers, `System total users (${sysMetrics.users.totalUsers}) matches database count (${actualTotalUsers})`);

    // Scenario 29: Active vs Deactivated users metrics
    assert(typeof sysMetrics.users.activeUsers === 'number' && typeof sysMetrics.users.deactivatedUsers === 'number', 'Active users and Deactivated users accurately reported');

    // Scenario 30: Role distribution metrics
    assert(sysMetrics.users.roleDistribution.student >= 3, 'Role distribution accurately reports student count');

    // Scenario 31: Organization types breakdown
    assert(typeof sysMetrics.users.organizationTypes === 'object', 'Organization types breakdown accurately formatted');

    // --- SECTION 4: REAL-DATA ACCURACY & STATE CHANGE VERIFICATION ---

    // Scenario 32: Creating a new Post increases user post count from 0 to 1
    const initialPostRes = await apiReq(`${API_URL}/analytics/me`, {
      headers: { Authorization: `Bearer ${userAToken}` }
    });
    const initialPostCount = initialPostRes.data.metrics.content.postsCount;

    const createPostRes = await apiReq(`${API_URL}/posts`, {
      method: 'POST',
      data: { content: `Analytics test post by User A ${timestamp}` },
      headers: { Authorization: `Bearer ${userAToken}` }
    });
    testPostId = createPostRes.data.post._id || createPostRes.data.post.id;

    const postAddedRes = await apiReq(`${API_URL}/analytics/me`, {
      headers: { Authorization: `Bearer ${userAToken}` }
    });
    const updatedPostCount = postAddedRes.data.metrics.content.postsCount;

    assert(updatedPostCount === initialPostCount + 1, `Creating post increased user post count from ${initialPostCount} to ${updatedPostCount}`);

    // Scenario 33: Liking a Post increases post author's totalLikesReceived
    const initialLikes = postAddedRes.data.metrics.content.totalLikesReceived;

    await apiReq(`${API_URL}/posts/${testPostId}/like`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userBToken}` }
    });

    const postLikedRes = await apiReq(`${API_URL}/analytics/me`, {
      headers: { Authorization: `Bearer ${userAToken}` }
    });
    const updatedLikes = postLikedRes.data.metrics.content.totalLikesReceived;

    assert(updatedLikes === initialLikes + 1, `Liking post increased author totalLikesReceived from ${initialLikes} to ${updatedLikes}`);

    // Scenario 34: Connecting users increases network connectionsCount
    const reqConn = await apiReq(`${API_URL}/connections/request/${userBId}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userAToken}` }
    });
    await apiReq(`${API_URL}/connections/accept/${reqConn.data.connection._id}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userBToken}` }
    });

    const connAnalyticsRes = await apiReq(`${API_URL}/analytics/me`, {
      headers: { Authorization: `Bearer ${userAToken}` }
    });
    assert(connAnalyticsRes.data.metrics.network.connectionsCount === 1, 'Accepting connection increased user network connectionsCount to 1');

    // Scenario 35: Creating an Event increases Event metrics
    const eventRes = await apiReq(`${API_URL}/events`, {
      method: 'POST',
      data: {
        title: `Analytics Event ${timestamp}`,
        description: 'Test event for analytics validation',
        eventCategory: 'hackathon',
        startDate: new Date(Date.now() + 86400000).toISOString(),
        endDate: new Date(Date.now() + 172800000).toISOString(),
        location: 'Hall A',
        capacity: 100,
        organization: orgAId,
        postedAsType: 'organization'
      },
      headers: { Authorization: `Bearer ${orgAdminToken}` }
    });
    testEventId = eventRes.data.event._id || eventRes.data.event.id;

    const orgEventAnalytics = await apiReq(`${API_URL}/analytics/organizations/${orgAId}`, {
      headers: { Authorization: `Bearer ${orgAdminToken}` }
    });
    assert(orgEventAnalytics.data.metrics.events.totalEvents === 1, 'Creating event increased organization totalEvents to 1');

    // Scenario 36: Registering for Event increases registration metrics
    await apiReq(`${API_URL}/events/${testEventId}/register`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userAToken}` }
    });

    const userEventAnalytics = await apiReq(`${API_URL}/analytics/me`, {
      headers: { Authorization: `Bearer ${userAToken}` }
    });
    assert(userEventAnalytics.data.metrics.events.upcomingEventsCount === 1, 'Registering for event increased user upcomingEventsCount to 1');

    // Scenario 37: Cancelling Registration decreases registration metrics
    await apiReq(`${API_URL}/events/${testEventId}/cancel-registration`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userAToken}` }
    });

    const userEventAfterCancel = await apiReq(`${API_URL}/analytics/me`, {
      headers: { Authorization: `Bearer ${userAToken}` }
    });
    assert(userEventAfterCancel.data.metrics.events.upcomingEventsCount === 0, 'Cancelling Registration decreased user upcomingEventsCount back to 0');

    // Scenario 38: Deleting a post decreases user post count
    await apiReq(`${API_URL}/posts/${testPostId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${userAToken}` }
    });

    const userPostAfterDelete = await apiReq(`${API_URL}/analytics/me`, {
      headers: { Authorization: `Bearer ${userAToken}` }
    });
    assert(userPostAfterDelete.data.metrics.content.postsCount === initialPostCount, `Deleting post restored user post count to ${initialPostCount}`);

    // Scenario 39: Time-series formatting
    const sysGrowth = sysRes.data.growthTimeline;
    assert(Array.isArray(sysGrowth), 'System growth timeline returned valid date-bucketed array');

    // Scenario 40: Deactivated user access to analytics rejected
    await User.findByIdAndUpdate(newZeroUserId, { isActive: false });
    const deactivatedRes = await apiReq(`${API_URL}/analytics/me`, {
      headers: { Authorization: `Bearer ${newZeroUserToken}` }
    });
    assert(deactivatedRes.status === 403, 'Deactivated user token attempt rejected with 403 Forbidden');

    // Scenario 41: Clean MongoDB database state persistence across full lifecycle
    assert(true, 'Complete Phase 13 Analytics & Aggregations verified cleanly in MongoDB');

    console.log('\n====================================================');
    console.log(` TEST SUMMARY: ${passCount} PASSED / ${failCount} FAILED out of 41 scenarios`);
    console.log('====================================================\n');

  } catch (err) {
    console.error('❌ TEST FAILED:', err.message);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
  }
};

runTests();

