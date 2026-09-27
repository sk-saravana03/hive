const path = require('path');
const mongoose = require(path.resolve(__dirname, '../server/node_modules/mongoose'));
const User = require(path.resolve(__dirname, '../server/models/User'));
const Connection = require(path.resolve(__dirname, '../server/models/Connection'));
const Notification = require(path.resolve(__dirname, '../server/models/Notification'));

const API_URL = 'http://localhost:5000/api';
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/hive_college_db';

let userAToken = '';
let userBToken = '';
let userCToken = '';
let userDToken = '';

let userA = null;
let userB = null;
let userC = null;
let userD = null;

let reqABId = null;
let reqACId = null;
let reqADId = null;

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
    firstName,
    lastName,
    fullName: `${firstName} ${lastName}`,
    email,
    phoneNumber: phone,
    password,
    role,
    department
  });
  if (res.status !== 200 && res.status !== 201) {
    res = await apiCall('POST', '/auth/login', { email, password });
  }
  return { token: res.data.token, user: res.data.user };
}

async function runTestSuite() {
  console.log('====================================================');
  console.log(' HIVE PHASE 11 — CONNECTIONS, PROFILES & NETWORKING');
  console.log(' Running 35 Empirical Scenarios');
  console.log('====================================================\n');

  try {
    await mongoose.connect(MONGO_URI);
    console.log('✓ Connected to MongoDB\n');

    // Clean previous test connection artifacts
    await Connection.deleteMany({});
    const Notification = require('../server/models/Notification');
    await Notification.deleteMany({});

    // --- SETUP TEST USERS ---
    const accA = await getAuthToken('net_user_a@psgcas.ac.in', 'Password123!', 'P11Net', 'Alice Student', 'student', 'Computer Science', '9876543220');
    const accB = await getAuthToken('net_user_b@psgcas.ac.in', 'Password123!', 'P11Net', 'Bob Peer', 'student', 'Computer Science', '9876543221');
    const accC = await getAuthToken('net_user_c@psgcas.ac.in', 'Password123!', 'P11Net', 'Charlie Alumni', 'alumni', 'Computer Science', '9876543222');
    const accD = await getAuthToken('net_user_d@psgcas.ac.in', 'Password123!', 'P11Net', 'David Blocked', 'student', 'Information Technology', '9876543223');

    userAToken = accA.token;
    userBToken = accB.token;
    userCToken = accC.token;
    userDToken = accD.token;

    userA = accA.user;
    userB = accB.user;
    userC = accC.user;
    userD = accD.user;

    assert(userAToken && userBToken && userCToken && userDToken, 'Acquired authentication tokens for User A, User B, User C, and User D');

    // Ensure User C is alumni and mentor available
    await User.findByIdAndUpdate(userC._id, { role: 'alumni', isMentorAvailable: true, 'professional.company': 'Google' });

    // --- SCENARIO 1: Profile Retrieval ---
    const profA = await apiCall('GET', `/users/profile/${userA._id}`, null, userBToken);
    assert(profA.status === 200 && profA.data.user.fullName.includes('Alice'), 'User A profile retrieved successfully via GET /api/users/profile/:id');

    // --- SCENARIO 2: Profile Privacy Enforcement (connections_only) ---
    await User.findByIdAndUpdate(userB._id, { profileVisibility: 'connections_only', 'privacySettings.profileVisibility': 'connections_only' });
    const profB = await apiCall('GET', `/users/profile/${userB._id}`, null, userAToken);
    assert(profB.status === 200 && profB.data.user.isRestricted === true && profB.data.user.bio === '', 'Connections-only profile correctly redacts private fields for non-connected viewer');

    // --- SCENARIO 3: Profile Ownership Security ---
    const updateSelf = await apiCall('PUT', '/users/profile', {
      bio: 'P11 AI Researcher & Student Developer',
      skills: ['Python', 'React', 'MongoDB'],
      coverUrl: 'https://images.unsplash.com/photo-cover'
    }, userAToken);
    assert(updateSelf.status === 200 && updateSelf.data.user?.bio?.includes('AI Researcher'), 'User A profile updated successfully deriving identity from auth token');

    // --- SCENARIO 4: Profile Update Success & Cover URL ---
    assert(updateSelf.data.user?.coverUrl === 'https://images.unsplash.com/photo-cover', 'Cover photo URL persisted to User model');

    // --- SCENARIO 5: Unauthorized Profile Modification Attack ---
    const attackUpdate = await apiCall('PUT', '/users/profile', {
      userId: userB._id.toString(),
      bio: 'Hacked Bio'
    }, userAToken);
    const userBCheck = await User.findById(userB._id);
    assert(userBCheck.bio !== 'Hacked Bio', 'Client-supplied userId in req.body ignored; unauthorized profile modification prevented');

    // --- SCENARIO 6: Search Visibility Opt-Out ---
    await User.findByIdAndUpdate(userD._id, { 'privacySettings.searchVisibility': false });
    const searchOptOut = await apiCall('GET', '/search?q=David%20Blocked&type=people', null, userAToken);
    assert(!searchOptOut.data.results.people.some(u => u._id === userD._id.toString()), 'User with searchVisibility: false excluded from search results');
    await User.findByIdAndUpdate(userD._id, { 'privacySettings.searchVisibility': true });

    // --- SCENARIO 7: Send Connection Request ---
    const reqResAB = await apiCall('POST', `/connections/request/${userB._id}`, {}, userAToken);
    reqABId = reqResAB.data.connection?._id;
    assert(reqResAB.status === 201 && reqABId, 'User A sent connection request to User B (status: pending)');

    // --- SCENARIO 8: Self-Connection Rejection ---
    const selfReq = await apiCall('POST', `/connections/request/${userA._id}`, {}, userAToken);
    assert(selfReq.status === 400 && selfReq.data.message.includes('yourself'), 'Self-connection request rejected with 400 Bad Request');

    // --- SCENARIO 9: Duplicate Pending Request Prevention ---
    const dupReqAB = await apiCall('POST', `/connections/request/${userB._id}`, {}, userAToken);
    assert(dupReqAB.status === 400 && dupReqAB.data.message.includes('already been sent'), 'Duplicate pending connection request blocked with 400 Bad Request');

    // --- SCENARIO 10: Existing Connection Request Pending Notification ---
    const notifB = await apiCall('GET', '/notifications', null, userBToken);
    assert(notifB.data.notifications.some(n => (n.type === 'FOLLOW' || n.type === 'CONNECTION_REQUEST') && n.content.includes('connection request')), 'Connection request generated notification for recipient User B');

    // --- SCENARIO 11: Incoming Requests Retrieval ---
    const incResB = await apiCall('GET', '/connections/requests/incoming', null, userBToken);
    assert(incResB.status === 200 && incResB.data.requests.some(r => r._id === reqABId.toString()), 'User B retrieved incoming connection requests list');

    // --- SCENARIO 12: Outgoing Requests Retrieval ---
    const outResA = await apiCall('GET', '/connections/requests/outgoing', null, userAToken);
    assert(outResA.status === 200 && outResA.data.requests.some(r => r._id === reqABId.toString()), 'User A retrieved outgoing sent requests list');

    // --- SCENARIO 13: Accept Connection Request ---
    const acceptRes = await apiCall('POST', `/connections/accept/${reqABId}`, {}, userBToken);
    assert(acceptRes.status === 200 && acceptRes.data.connection.status === 'accepted', 'User B accepted connection request from User A');

    // --- SCENARIO 14: Existing Accepted Connection Duplicate Prevention ---
    const reqAcceptedDup = await apiCall('POST', `/connections/request/${userB._id}`, {}, userAToken);
    assert(reqAcceptedDup.status === 400 && reqAcceptedDup.data.message.includes('already connected'), 'Requesting connection when already accepted rejected with 400 Bad Request');

    // --- SCENARIO 15: Send and Reject Connection Request (User A → User C) ---
    const reqResAC = await apiCall('POST', `/connections/request/${userC._id}`, {}, userAToken);
    reqACId = reqResAC.data.connection?._id;
    const rejectRes = await apiCall('POST', `/connections/reject/${reqACId}`, {}, userCToken);
    assert(rejectRes.status === 200 && rejectRes.data.connection.status === 'rejected', 'User C rejected connection request from User A');

    // --- SCENARIO 16: Send and Cancel Connection Request (User A → User D) ---
    const reqResAD = await apiCall('POST', `/connections/request/${userD._id}`, {}, userAToken);
    reqADId = reqResAD.data.connection?._id;
    const cancelRes = await apiCall('POST', `/connections/cancel/${reqADId}`, {}, userAToken);
    assert(cancelRes.status === 200 && cancelRes.data.connection.status === 'cancelled', 'User A cancelled sent connection request to User D');

    // Connect User C and User B for mutual connections test
    const reqResCB = await apiCall('POST', `/connections/request/${userB._id}`, {}, userCToken);
    await apiCall('POST', `/connections/accept/${reqResCB.data.connection._id}`, {}, userBToken);

    // --- SCENARIO 17: Connection Persistence & Connections List ---
    const myConnsA = await apiCall('GET', '/connections/my', null, userAToken);
    assert(myConnsA.status === 200 && myConnsA.data.connections.some(u => u._id === userB._id.toString()), 'User A active connections list includes accepted User B');

    // --- SCENARIO 18: Connection Count Integrity ---
    const userADb = await User.findById(userA._id);
    assert(userADb.connectionsCount === 1, 'User A connectionsCount in MongoDB correctly updated to 1');

    // --- SCENARIO 19: Mutual Connections Calculation ---
    // User A and User C both connected to User B -> 1 mutual connection between A and C
    const mutualAC = await apiCall('GET', `/connections/mutual/${userC._id}`, null, userAToken);
    assert(mutualAC.status === 200 && mutualAC.data.count === 1 && mutualAC.data.mutualConnections.some(u => u._id === userB._id.toString()), 'Mutual connections calculated correctly: User A and User C share User B as mutual connection');

    // --- SCENARIO 20: Connection Acceptance Notification ---
    const notifA = await apiCall('GET', '/notifications', null, userAToken);
    assert(notifA.data.notifications.some(n => (n.type === 'FOLLOW' || n.type === 'CONNECTION_ACCEPTED') && n.content.includes('accepted your connection')), 'Connection acceptance delivered notification to User A');

    // --- SCENARIO 21: Profile Response Connection Status ---
    const profBConnected = await apiCall('GET', `/users/profile/${userB._id}`, null, userAToken);
    assert(profBConnected.data.user.connectionStatus === 'connected' && profBConnected.data.user.mutualConnectionsCount === 0, 'Profile GET correctly returns connectionStatus="connected"');

    // --- SCENARIO 22: Block User & Bidirectional Block Protection ---
    const blockRes = await apiCall('POST', `/users/${userD._id}/block`, {}, userAToken);
    assert(blockRes.status === 200 && blockRes.data.isBlocked === true, 'User A blocked User D');

    // --- SCENARIO 23: Blocked User Connection Request Block ---
    const blockConnReq = await apiCall('POST', `/connections/request/${userA._id}`, {}, userDToken);
    assert(blockConnReq.status === 403, 'Blocked User D attempting to send connection request to User A rejected with 403 Forbidden');

    // --- SCENARIO 24: Blocked User Profile Access Protection ---
    const blockProfReq = await apiCall('GET', `/users/profile/${userA._id}`, null, userDToken);
    assert(blockProfReq.status === 403 && blockProfReq.data.isBlocked === true, 'Blocked User D attempting to view User A profile rejected with 403 Forbidden');

    // --- SCENARIO 25: Unblock User ---
    const unblockRes = await apiCall('POST', `/users/${userD._id}/unblock`, {}, userAToken);
    assert(unblockRes.status === 200 && unblockRes.data.isBlocked === false, 'User A unblocked User D');

    // --- SCENARIO 26: Alumni Profile Integration & Professional Info ---
    const profC = await apiCall('GET', `/users/profile/${userC._id}`, null, userAToken);
    assert(profC.data.user.role === 'alumni' && profC.data.user.isMentorAvailable === true && profC.data.user.professional.company === 'Google', 'Alumni profile correctly returns professional company and mentor availability');

    // --- SCENARIO 27: Mentorship Availability Separation ---
    await User.findByIdAndUpdate(userC._id, { isMentorAvailable: false });
    const profCDisabled = await apiCall('GET', `/users/profile/${userC._id}`, null, userAToken);
    assert(profCDisabled.data.user.isMentorAvailable === false && profCDisabled.data.user.connectionStatus === 'not_connected', 'Toggling mentorship availability does NOT alter connection status');

    // --- SCENARIO 28: Network Suggestions Discovery ---
    const suggestionsRes = await apiCall('GET', '/connections/suggestions', null, userAToken);
    assert(suggestionsRes.status === 200 && Array.isArray(suggestionsRes.data.suggestions), 'Network suggestions returned candidate suggestions list');

    // --- SCENARIO 29: Pagination Support ---
    const pageRes = await apiCall('GET', '/connections/my?page=1&limit=1', null, userAToken);
    assert(pageRes.status === 200 && pageRes.data.count === 1 && pageRes.data.total === 1, 'Connections list respects pagination limit=1');

    // --- SCENARIO 30: Unauthenticated Access Protection ---
    const unauthRes = await apiCall('GET', '/connections/my', null, null);
    assert(unauthRes.status === 401, 'Unauthenticated request rejected with 401 Unauthorized');

    // --- SCENARIO 31: Unauthorized Relationship Manipulation Attack ---
    const unauthAccept = await apiCall('POST', `/connections/accept/${reqABId}`, {}, userCToken);
    assert(unauthAccept.status === 403, 'Third-party User C attempting to accept User A-User B connection request rejected with 403 Forbidden');

    // --- SCENARIO 32: Connection Removal ---
    const removeRes = await apiCall('DELETE', `/connections/${userB._id}`, null, userAToken);
    assert(removeRes.status === 200 && removeRes.data.connectionsCount === 0, 'User A removed connection with User B');

    // --- SCENARIO 33: Duplicate Relationship Key Protection ---
    const relKey = [userA._id.toString(), userB._id.toString()].sort().join('_');
    const dbConns = await Connection.find({ relationshipKey: relKey });
    assert(dbConns.length === 1, 'Database relationshipKey maintains exactly 1 canonical record between two users');

    // --- SCENARIO 34: Inactive Account Handling ---
    await User.findByIdAndUpdate(userD._id, { isActive: false });
    const inactiveReq = await apiCall('POST', `/connections/request/${userD._id}`, {}, userAToken);
    assert(inactiveReq.status === 404, 'Connection request to inactive user rejected with 404 Not Found');
    await User.findByIdAndUpdate(userD._id, { isActive: true });

    // --- SCENARIO 35: Final Database Integrity & Reload Persistence ---
    const finalConnCount = await Connection.countDocuments({});
    assert(finalConnCount >= 3, 'Connection documents persisted cleanly in MongoDB across full lifecycle');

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
