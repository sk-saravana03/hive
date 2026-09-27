const path = require('path');
const mongoose = require(path.resolve(__dirname, '../server/node_modules/mongoose'));
const User = require(path.resolve(__dirname, '../server/models/User'));
const Event = require(path.resolve(__dirname, '../server/models/Event'));
const EventRegistration = require(path.resolve(__dirname, '../server/models/EventRegistration'));
const OrganizationMembership = require(path.resolve(__dirname, '../server/models/OrganizationMembership'));

const API_URL = 'http://localhost:5000/api';
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/hive_college_db';

let userAToken = '';
let userBToken = '';
let userCToken = '';
let adminToken = '';

let userA = null;
let userB = null;
let userC = null;
let adminUser = null;

let testOrgId = null;
let createdEventId = null;
let orgEventId = null;
let limitedCapacityEventId = null;
let expiredDeadlineEventId = null;

let passCount = 0;
let failCount = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✓ PASS [Scenario ${passCount + failCount + 1}]: ${message}`);
    passCount++;
  } else {
    console.error(`  ✗ FAIL [Scenario ${passCount + failCount + 1}]: ${message}`);
    failCount++;
  }
}

async function apiCall(method, reqPath, body = null, token = null) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const opts = { method, headers };
  if (body) opts.body = JSON.stringify(body);

  const res = await fetch(`${API_URL}${reqPath}`, opts);
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function getAuthToken(email, password, firstName, lastName, role = 'student', department = 'Computer Science', phone = '9876543210') {
  let res = await apiCall('POST', '/auth/login', { email, password });
  if (res.status === 200 && res.data.token) {
    return { token: res.data.token, user: res.data.user };
  }
  res = await apiCall('POST', '/auth/register', {
    accountCategory: 'individual',
    firstName,
    lastName,
    fullName: `${firstName} ${lastName}`,
    email,
    phoneNumber: phone,
    password,
    role,
    department
  });
  if (!res.data || !res.data.user) {
    console.error('getAuthToken failed for', email, res.status, res.data);
  }
  return { token: res.data?.token, user: res.data?.user };
}

async function runTestSuite() {
  console.log('====================================================');
  console.log(' HIVE PHASE 10 — EVENTS & EVENT MANAGEMENT TEST SUITE');
  console.log(' Running 35 Empirical Scenarios');
  console.log('====================================================\n');

  try {
    await mongoose.connect(MONGO_URI);
    console.log('✓ Connected to MongoDB\n');

    // Clean previous test artifacts
    await Event.deleteMany({ title: { $regex: /P10Test/i } });
    await EventRegistration.deleteMany({});
    await User.deleteMany({ email: { $regex: /evt_/i } });

    // --- SCENARIO 1: Setup Test Accounts & Tokens ---
    const accountA = await getAuthToken('evt_host_a@psgcas.ac.in', 'Password123!', 'P10Test', 'Alice Organizer', 'faculty', 'Computer Science', '9876543210');
    const accountB = await getAuthToken('evt_stud_b@psgcas.ac.in', 'Password123!', 'P10Test', 'Bob Student', 'student', 'Computer Science', '9876543211');
    const accountC = await getAuthToken('evt_bystander_c@psgcas.ac.in', 'Password123!', 'P10Test', 'Charlie Bystander', 'student', 'Information Technology', '9876543212');
    const accountAdmin = await getAuthToken('evt_admin_d@psgcas.ac.in', 'Password123!', 'P10Test', 'David Admin', 'admin', 'Management', '9876543213');

    userAToken = accountA.token;
    userBToken = accountB.token;
    userCToken = accountC.token;
    adminToken = accountAdmin.token;

    userA = accountA.user;
    userB = accountB.user;
    userC = accountC.user;
    adminUser = accountAdmin.user;

    assert(userAToken && userBToken && userCToken && adminToken, 'Acquired authentication tokens for User A, User B, User C, and Admin');

    // Ensure User A and Admin roles in database
    await User.findByIdAndUpdate(userA._id, { role: 'faculty' });
    await User.findByIdAndUpdate(adminUser._id, { role: 'admin' });

    // Setup Organization for Org Event test using adminToken and assigning User A as admin
    const orgRes = await apiCall('POST', '/organizations', {
      name: `P10Test ACM Chapter ${Date.now()}`,
      code: `P10_ACM_${Date.now()}`,
      type: 'club',
      description: 'Association for Computing Machinery',
      headOfUserId: userA._id,
      adminUserIds: [userA._id]
    }, adminToken);

    testOrgId = orgRes.data.organization?._id;

    // Explicitly add OrganizationMembership for User A as admin if not created
    if (testOrgId) {
      await OrganizationMembership.create({
        user: userA._id,
        organization: testOrgId,
        role: 'admin',
        status: 'active',
        permissions: ['post_as_organization', 'manage_department']
      }).catch(() => {});
    }

    assert(testOrgId, 'Created Organization "P10Test ACM Chapter" with User A as Admin for org event testing');

    // Dates
    const now = new Date();
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const dayAfter = new Date(now.getTime() + 48 * 60 * 60 * 1000);

    // --- SCENARIO 2: Create standard User Event ---
    const createRes1 = await apiCall('POST', '/events', {
      title: 'P10Test National AI & Cloud Summit 2026',
      description: 'Annual flagship symposium on artificial intelligence, cloud architectures, and machine learning.',
      eventType: 'hackathon',
      startDate: tomorrow.toISOString(),
      endDate: dayAfter.toISOString(),
      location: 'PSG Tech Main Auditorium',
      isOnline: false,
      organizer: 'P10Test Alice Organizer',
      capacity: 100,
      visibility: 'institution'
    }, userAToken);

    createdEventId = createRes1.data.event?._id;
    assert(createRes1.status === 201 && createdEventId, 'Created standard user event "P10Test National AI & Cloud Summit 2026"');

    // --- SCENARIO 3: Automatic Feed Post Synchronization ---
    assert(createRes1.data.event?.associatedPost, 'Event creation automatically created and linked a feed Post document');

    // --- SCENARIO 4: Non-leader user C posting as Organization (403 Forbidden) ---
    const unauthOrgRes = await apiCall('POST', '/events', {
      title: 'P10Test Unauthorized Org Event',
      description: 'Testing RBAC isolation',
      postedAsType: 'organization',
      organization: testOrgId,
      startDate: tomorrow.toISOString(),
      endDate: dayAfter.toISOString(),
      location: 'Lab 3'
    }, userCToken);
    assert(unauthOrgRes.status === 403, 'Rejection of organization event creation by unauthorized user (403 Forbidden)');

    // --- SCENARIO 5: Authorized Org Leader creates Event on behalf of Organization ---
    const orgEventRes = await apiCall('POST', '/events', {
      title: 'P10Test ACM CodeSprint 2026',
      description: '24-hour inter-college competitive coding competition hosted by ACM Chapter.',
      postedAsType: 'organization',
      postedAsName: 'P10Test ACM Chapter',
      organization: testOrgId,
      eventType: 'hackathon',
      startDate: tomorrow.toISOString(),
      endDate: dayAfter.toISOString(),
      location: 'CS Department Block B',
      capacity: 50,
      visibility: 'institution'
    }, userAToken);

    orgEventId = orgEventRes.data.event?._id;
    assert(orgEventRes.status === 201 && orgEventId, 'Authorized org leader successfully created event on behalf of Organization');

    // --- SCENARIO 6: Create Event with Capacity = 1 ---
    const capRes = await apiCall('POST', '/events', {
      title: 'P10Test Exclusive Robotics Workshop',
      description: 'Hands-on robotics session limited to 1 participant.',
      eventType: 'workshop',
      startDate: tomorrow.toISOString(),
      endDate: dayAfter.toISOString(),
      location: 'Robotics Lab',
      capacity: 1
    }, userAToken);
    limitedCapacityEventId = capRes.data.event?._id;
    assert(capRes.status === 201 && limitedCapacityEventId, 'Created limited-capacity event (Capacity = 1)');

    // --- SCENARIO 7: Create Event with Registration Deadline in Past ---
    const pastDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const deadlineRes = await apiCall('POST', '/events', {
      title: 'P10Test Expired Deadline Seminar',
      description: 'Registration closed yesterday.',
      eventType: 'seminar',
      startDate: tomorrow.toISOString(),
      endDate: dayAfter.toISOString(),
      location: 'Hall A',
      registrationDeadline: pastDate.toISOString()
    }, userAToken);
    expiredDeadlineEventId = deadlineRes.data.event?._id;
    assert(deadlineRes.status === 201 && expiredDeadlineEventId, 'Created event with past registration deadline');

    // --- SCENARIO 8: GET /api/events (Upcoming Tab) ---
    const listRes = await apiCall('GET', '/events?tab=upcoming', null, userBToken);
    assert(listRes.status === 200 && listRes.data.events.length >= 4, 'Fetched upcoming events list successfully');

    // --- SCENARIO 9: Filter Events by Event Type (hackathon) ---
    const filterRes = await apiCall('GET', '/events?eventType=hackathon', null, userBToken);
    assert(filterRes.status === 200 && filterRes.data.events.every(e => e.eventType === 'hackathon'), 'Filtered events by eventType=hackathon');

    // --- SCENARIO 10: Search Events by Keyword ---
    const searchRes = await apiCall('GET', '/events?search=CodeSprint', null, userBToken);
    assert(searchRes.status === 200 && searchRes.data.events.some(e => e.title.includes('CodeSprint')), 'Searched events by title keyword "CodeSprint"');

    // --- SCENARIO 11: GET /api/events/:id ---
    const detailRes = await apiCall('GET', `/events/${createdEventId}`, null, userBToken);
    assert(detailRes.status === 200 && detailRes.data.event.title.includes('AI & Cloud Summit'), 'Fetched single event details by ID');

    // --- SCENARIO 12: Registration state is false before RSVP ---
    assert(detailRes.data.userRegistration.isRegistered === false, 'Event details correctly report isRegistered=false for User B before registering');

    // --- SCENARIO 13: User B Registers / RSVPs for Event ---
    const regResB = await apiCall('POST', `/events/${createdEventId}/register`, {}, userBToken);
    assert(regResB.status === 200 && regResB.data.attendeesCount === 1, 'User B successfully registered for event (attendeesCount = 1)');

    // --- SCENARIO 14: Registration state turns true after RSVP ---
    const detailResBAfter = await apiCall('GET', `/events/${createdEventId}`, null, userBToken);
    assert(detailResBAfter.data.userRegistration.isRegistered === true, 'Event details now report isRegistered=true for User B');

    // --- SCENARIO 15: Duplicate Registration Rejection (400 Bad Request) ---
    const dupRegRes = await apiCall('POST', `/events/${createdEventId}/register`, {}, userBToken);
    assert(dupRegRes.status === 400 && dupRegRes.data.message.includes('Already registered'), 'Duplicate registration blocked with 400 Bad Request');

    // --- SCENARIO 16: Fill Limited Capacity Event (User B registers for capacity 1) ---
    const capRegB = await apiCall('POST', `/events/${limitedCapacityEventId}/register`, {}, userBToken);
    assert(capRegB.status === 200, 'User B registered for 1-capacity event');

    // --- SCENARIO 17: Over-Capacity Registration Block (User C rejected) ---
    const capRegC = await apiCall('POST', `/events/${limitedCapacityEventId}/register`, {}, userCToken);
    assert(capRegC.status === 400 && capRegC.data.message.includes('full capacity'), 'Over-capacity registration blocked with 400 Bad Request');

    // --- SCENARIO 18: Past Registration Deadline Block (User B rejected) ---
    const deadlineRegRes = await apiCall('POST', `/events/${expiredDeadlineEventId}/register`, {}, userBToken);
    assert(deadlineRegRes.status === 400 && deadlineRegRes.data.message.includes('deadline has passed'), 'Registration after deadline blocked with 400 Bad Request');

    // --- SCENARIO 19: Cancel Registration / RSVP ---
    const cancelRegRes = await apiCall('POST', `/events/${createdEventId}/cancel-registration`, {}, userBToken);
    assert(cancelRegRes.status === 200 && cancelRegRes.data.attendeesCount === 0, 'User B successfully cancelled RSVP (attendeesCount = 0)');

    // Re-register User B and User C for createdEventId
    await apiCall('POST', `/events/${createdEventId}/register`, {}, userBToken);
    await apiCall('POST', `/events/${createdEventId}/register`, {}, userCToken);

    // --- SCENARIO 20: User B inspects "my_registered" Tab ---
    const myRegRes = await apiCall('GET', '/events?tab=my_registered', null, userBToken);
    assert(myRegRes.data.events.some(e => e._id === createdEventId), 'My Registered tab returns registered event for User B');

    // --- SCENARIO 21: User A inspects "my_organized" Tab ---
    const myOrgRes = await apiCall('GET', '/events?tab=my_organized', null, userAToken);
    assert(myOrgRes.data.events.some(e => e._id === createdEventId), 'My Organized tab returns organized event for User A');

    // --- SCENARIO 22: STRICT PRIVACY — Non-creator User B attempts GET /api/events/:id/registrations (403 Forbidden) ---
    const privacyRes = await apiCall('GET', `/events/${createdEventId}/registrations`, null, userBToken);
    assert(privacyRes.status === 403, 'Strict Privacy: Non-creator third party viewing registrations rejected with 403 Forbidden');

    // --- SCENARIO 23: Event Creator User A GET /api/events/:id/registrations ---
    const regsResA = await apiCall('GET', `/events/${createdEventId}/registrations`, null, userAToken);
    assert(regsResA.status === 200 && regsResA.data.registrations.length === 2, 'Event Creator User A successfully retrieved registrations list (2 attendees)');

    // --- SCENARIO 24: System Admin GET /api/events/:id/registrations ---
    const regsResAdmin = await apiCall('GET', `/events/${createdEventId}/registrations`, null, adminToken);
    assert(regsResAdmin.status === 200 && regsResAdmin.data.registrations.length === 2, 'System Admin successfully retrieved registrations list');

    // --- SCENARIO 25: Update Event Details by Creator User A ---
    const updateRes = await apiCall('PUT', `/events/${createdEventId}`, {
      location: 'PSG Tech Convention Center Main Hall',
      capacity: 200
    }, userAToken);
    assert(updateRes.status === 200 && updateRes.data.event.location.includes('Convention Center'), 'Event creator updated location and capacity');

    // --- SCENARIO 26: Non-creator User B attempts to update Event (403 Forbidden) ---
    const unauthUpdateRes = await apiCall('PUT', `/events/${createdEventId}`, { title: 'Hacked Title' }, userBToken);
    assert(unauthUpdateRes.status === 403, 'Unauthorized event update blocked with 403 Forbidden');

    // --- SCENARIO 27: Unified Search Integration (type=events) ---
    const unifiedEventSearch = await apiCall('GET', '/search?q=AI%20%26%20Cloud&type=events', null, userBToken);
    assert(unifiedEventSearch.status === 200 && unifiedEventSearch.data.results.events.length > 0, 'Unified search (type=events) returns matching event');

    // --- SCENARIO 28: Unified Search Integration (type=all) ---
    const unifiedAllSearch = await apiCall('GET', '/search?q=AI%20%26%20Cloud&type=all', null, userBToken);
    assert(unifiedAllSearch.status === 200 && unifiedAllSearch.data.results.events.length > 0, 'Unified search (type=all) includes events in results');

    // --- SCENARIO 29: Event Registration Confirmation Notification (User B) ---
    const notifsB = await apiCall('GET', '/notifications', null, userBToken);
    const hasRegConfirmNotif = notifsB.data.notifications.some(n => n.type === 'EVENT_REGISTRATION_CONFIRMATION');
    assert(hasRegConfirmNotif, 'EVENT_REGISTRATION_CONFIRMATION notification persisted and delivered to User B');

    // --- SCENARIO 30: Event Registration Confirmation Notification (User C) ---
    const notifsC = await apiCall('GET', '/notifications', null, userCToken);
    const hasRegConfirmNotifC = notifsC.data.notifications.some(n => n.type === 'EVENT_REGISTRATION_CONFIRMATION');
    assert(hasRegConfirmNotifC, 'EVENT_REGISTRATION_CONFIRMATION notification persisted and delivered to User C');

    // --- SCENARIO 31: Cancel Event by Organizer User A ---
    const cancelRes = await apiCall('DELETE', `/events/${createdEventId}`, null, userAToken);
    assert(cancelRes.status === 200 && cancelRes.data.event.status === 'cancelled', 'Event organizer successfully cancelled event');

    // --- SCENARIO 32: Cancelled Event status verified in GET /api/events/:id ---
    const detailAfterCancel = await apiCall('GET', `/events/${createdEventId}`, null, userBToken);
    assert(detailAfterCancel.data.event.status === 'cancelled', 'Event status correctly updated to "cancelled"');

    // --- SCENARIO 33: Attempting to register for cancelled event (400 Bad Request) ---
    const regCancelledRes = await apiCall('POST', `/events/${createdEventId}/register`, {}, userBToken);
    assert(regCancelledRes.status === 400 && regCancelledRes.data.message.includes('cancelled'), 'Registration for cancelled event blocked with 400 Bad Request');

    // --- SCENARIO 34: Cancellation Notifications Delivered to Attendees ---
    const notifsAfterCancelC = await apiCall('GET', '/notifications', null, userCToken);
    const hasCancelNotif = notifsAfterCancelC.data?.notifications?.some(n => n.type === 'EVENT_CANCELLED');
    assert(hasCancelNotif, 'EVENT_CANCELLED notification successfully delivered to registered attendee User C');

    // --- SCENARIO 35: Online Meeting Link Verification ---
    const onlineEventRes = await apiCall('POST', '/events', {
      title: 'P10Test Virtual Web3 & DeFi Webinar',
      description: 'Online webinar session.',
      eventType: 'webinar',
      startDate: tomorrow.toISOString(),
      endDate: dayAfter.toISOString(),
      location: 'Google Meet',
      isOnline: true,
      meetingUrl: 'https://meet.google.com/abc-defg-hij'
    }, userAToken);
    const onlineDetail = await apiCall('GET', `/events/${onlineEventRes.data.event._id}`, null, userBToken);
    assert(onlineDetail.data.event.isOnline === true && onlineDetail.data.event.meetingUrl.includes('meet.google.com'), 'Online event preserves meetingUrl and isOnline state');

  } catch (error) {
    console.error('\n❌ TEST SUITE EXECUTION ERROR:', error);
    failCount++;
  } finally {
    await mongoose.disconnect();
  }

  console.log('\n====================================================');
  console.log(` TEST SUITE COMPLETE: ${passCount} PASSED, ${failCount} FAILED`);
  console.log('====================================================\n');

  if (failCount > 0) {
    process.exit(1);
  }
}

runTestSuite();

