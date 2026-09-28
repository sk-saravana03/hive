const path = require('path');
const mongoose = require(path.resolve(__dirname, '../server/node_modules/mongoose'));
const { io } = require(path.resolve(__dirname, '../client/node_modules/socket.io-client'));
const User = require(path.resolve(__dirname, '../server/models/User'));
const Connection = require(path.resolve(__dirname, '../server/models/Connection'));
const Notification = require(path.resolve(__dirname, '../server/models/Notification'));

const API_URL = 'http://localhost:5000/api';
const SOCKET_URL = 'http://localhost:5000';
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/hive_college_db';

let passCount = 0;
let failCount = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✓ PASS: ${message}`);
    passCount++;
  } else {
    console.error(`  ✗ FAIL: ${message}`);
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

async function getOrCreateUser(email, firstName, lastName, role = 'student', department = 'Computer Science') {
  const password = 'Password123!';
  let res = await apiCall('POST', '/auth/login', { email, password });
  if (res.status === 200 && res.data.token) {
    return { token: res.data.token, user: res.data.user };
  }
  const phone = '9' + Math.floor(100000000 + Math.random() * 900000000);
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
  if (res.status === 200 || res.status === 201) {
    return { token: res.data.token, user: res.data.user || res.data.data?.user };
  }
  throw new Error(`Failed to create test user ${email}: ${JSON.stringify(res.data)}`);
}

async function runTestSuite() {
  console.log('========================================================================');
  console.log('=== HIVE: SEARCH CONNECT, DISCONNECT SYNC & CIRCLE NETWORK MANAGEMENT ===');
  console.log('========================================================================\n');

  await mongoose.connect(MONGO_URI);
  console.log('✓ Connected to MongoDB');

  const ts = Date.now();
  const accA = await getOrCreateUser(`net_a_${ts}@psgcas.ac.in`, 'Arun', 'Kumar', 'student', 'Computer Science');
  const accB = await getOrCreateUser(`net_b_${ts}@psgcas.ac.in`, 'Bhavani', 'Devi', 'student', 'Computer Science');
  const accC = await getOrCreateUser(`net_c_${ts}@psgcas.ac.in`, 'Chetan', 'Verma', 'student', 'Commerce');
  const accX = await getOrCreateUser(`net_x_${ts}@psgcas.ac.in`, 'Xavier', 'Francis', 'alumni', 'Physics');
  const accY = await getOrCreateUser(`net_y_${ts}@psgcas.ac.in`, 'Yamuna', 'Sri', 'student', 'Physics');

  const userA = accA.user;
  const userB = accB.user;
  const userC = accC.user;
  const userX = accX.user;
  const userY = accY.user;

  console.log(`\n--- Test Users Initialized: A(${userA.fullName}), B(${userB.fullName}), C(${userC.fullName}), X(${userX.fullName}), Y(${userY.fullName}) ---`);

  // ============================================================================
  // SECTION 1: SEARCH RESULTS AUTHORITATIVE RELATIONSHIP STATE
  // ============================================================================
  console.log('\n--- SECTION 1: Search Results Authoritative Relationship State ---');
  {
    const searchRes = await apiCall('GET', `/search?q=${encodeURIComponent('Bhavani')}&category=people`, null, accA.token);
    assert(searchRes.status === 200, 'Search people endpoint returns 200');
    const people = searchRes.data.results?.people || [];
    const bEntry = people.find(p => p._id.toString() === userB._id.toString());
    assert(bEntry !== undefined, 'User B found in search results for User A');
    assert(bEntry.connectionStatus === 'not_connected', 'User B initial connectionStatus is "not_connected"');
    assert(bEntry.isConnected === false, 'User B initial isConnected is false');
  }

  // ============================================================================
  // SECTION 2: CONNECT FROM CARD & NO OPTIMISTIC CONNECTED STATE
  // ============================================================================
  console.log('\n--- SECTION 2: Connect from Card & No Optimistic Connected State ---');
  let connectionAB = null;
  {
    // User A sends connection request directly using targetUserId
    const connReq = await apiCall('POST', `/connections/request/${userB._id}`, null, accA.token);
    assert(connReq.status === 201, 'User A sends connection request directly to User B via targetUserId');
    assert(connReq.data.success === true, 'Connection request succeeded');
    assert(connReq.data.connection?.status === 'pending', 'Connection document created with status "pending"');
    connectionAB = connReq.data.connection;

    // Verify User A searching or viewing User B has pending_sent, NEVER connected
    const statusAtoB = await apiCall('GET', `/connections/status/${userB._id}`, null, accA.token);
    assert(statusAtoB.status === 200, 'User A queries status for User B');
    assert(statusAtoB.data.connectionStatus === 'pending_sent', 'Relationship for User A is strictly "pending_sent"');
    assert(statusAtoB.data.isConnected === false, 'isConnected is strictly false for User A while pending');

    // Verify User B viewing User A has pending_received, NEVER connected
    const statusBtoA = await apiCall('GET', `/connections/status/${userA._id}`, null, accB.token);
    assert(statusBtoA.status === 200, 'User B queries status for User A');
    assert(statusBtoA.data.connectionStatus === 'pending_received', 'Relationship for User B is strictly "pending_received"');
    assert(statusBtoA.data.isConnected === false, 'isConnected is strictly false for User B while pending');

    // Verify User B received a notification in the database
    const notifsB = await apiCall('GET', '/notifications', null, accB.token);
    const connNotif = notifsB.data.notifications?.find(n => n.sender?._id?.toString() === userA._id.toString() || n.sender === userA._id.toString());
    assert(connNotif !== undefined, 'User B received real CONNECTION_REQUEST notification in database');
    assert(connNotif.type === 'CONNECTION_REQUEST', 'Notification type is CONNECTION_REQUEST');
  }

  // ============================================================================
  // SECTION 3: ACCEPT CONNECTION & MUTUAL FOLLOW ESTABLISHMENT
  // ============================================================================
  console.log('\n--- SECTION 3: Accept Connection & Mutual Follows ---');
  {
    const acceptRes = await apiCall('POST', `/connections/accept/${connectionAB._id}`, null, accB.token);
    assert(acceptRes.status === 200, 'User B accepted connection request');
    assert(acceptRes.data.success === true, 'Accept response returned success: true');

    // Both users should now be connected
    const statusA = await apiCall('GET', `/connections/status/${userB._id}`, null, accA.token);
    assert(statusA.data.connectionStatus === 'connected', 'Status for User A is now "connected"');
    assert(statusA.data.isConnected === true, 'isConnected for User A is now true');

    const statusB = await apiCall('GET', `/connections/status/${userA._id}`, null, accB.token);
    assert(statusB.data.connectionStatus === 'connected', 'Status for User B is now "connected"');
    assert(statusB.data.isConnected === true, 'isConnected for User B is now true');

    // Check mutual follows in DB
    const dbUserA = await User.findById(userA._id);
    const dbUserB = await User.findById(userB._id);
    assert(dbUserA.following.some(id => id.toString() === userB._id.toString()), 'User A follows User B');
    assert(dbUserA.followers.some(id => id.toString() === userB._id.toString()), 'User A has User B as follower');
    assert(dbUserB.following.some(id => id.toString() === userA._id.toString()), 'User B follows User A');
    assert(dbUserB.followers.some(id => id.toString() === userA._id.toString()), 'User B has User A as follower');
  }

  // ============================================================================
  // SECTION 4: REJECT CONNECTION REQUEST
  // ============================================================================
  console.log('\n--- SECTION 4: Reject Connection Request ---');
  {
    // User A sends connection request to User C
    const reqC = await apiCall('POST', `/connections/request/${userC._id}`, null, accA.token);
    assert(reqC.status === 201, 'User A sent connection request to User C');
    const connAC = reqC.data.connection;

    // User C declines/rejects the request
    const rejectRes = await apiCall('POST', `/connections/reject/${connAC._id}`, null, accC.token);
    assert(rejectRes.status === 200, 'User C rejected connection request');

    // Verify status is not connected
    const statusC = await apiCall('GET', `/connections/status/${userA._id}`, null, accC.token);
    assert(statusC.data.isConnected === false, 'User C is NOT connected to User A');
    assert(statusC.data.connectionStatus !== 'connected', 'Status is not connected after rejection');
  }

  // ============================================================================
  // SECTION 5: DISCONNECT ACTION & INDEPENDENT MANUAL FOLLOW PRESERVATION
  // ============================================================================
  console.log('\n--- SECTION 5: Disconnect & Independent Manual Follow Preservation ---');
  {
    // SETUP: User X manually follows User Y BEFORE any connection
    console.log('  -> User X manually follows User Y...');
    const followRes = await apiCall('POST', `/users/${userY._id}/follow`, null, accX.token);
    assert(followRes.status === 200 && followRes.data.isFollowing === true, 'User X manually followed User Y');

    const checkX1 = await User.findById(userX._id);
    const checkY1 = await User.findById(userY._id);
    assert(checkX1.manualFollowing.some(id => id.toString() === userY._id.toString()), 'User X has User Y in manualFollowing');
    assert(checkY1.manualFollowers.some(id => id.toString() === userX._id.toString()), 'User Y has User X in manualFollowers');
    assert(!checkY1.manualFollowing?.some(id => id.toString() === userX._id.toString()), 'User Y did NOT manually follow User X');

    // Now User Y sends a connection request to User X
    console.log('  -> User Y connects with User X...');
    const connXY = await apiCall('POST', `/connections/request/${userX._id}`, null, accY.token);
    assert(connXY.status === 201, 'User Y sent connection request to User X');

    // User X accepts connection request
    const acceptXY = await apiCall('POST', `/connections/accept/${connXY.data.connection._id}`, null, accX.token);
    assert(acceptXY.status === 200, 'User X accepted connection request with User Y');

    // Verify mutual follows are present while connected
    const checkX2 = await User.findById(userX._id);
    const checkY2 = await User.findById(userY._id);
    assert(checkX2.following.some(id => id.toString() === userY._id.toString()), 'User X following User Y');
    assert(checkY2.following.some(id => id.toString() === userX._id.toString()), 'User Y following User X (via connection)');

    // NOW DISCONNECT: User Y disconnects User X
    console.log('  -> User Y disconnects from User X...');
    const disconnRes = await apiCall('DELETE', `/connections/${userX._id}`, null, accY.token);
    assert(disconnRes.status === 200, 'Disconnect endpoint returned status 200');

    // Verify connection is removed
    const statusAfter = await apiCall('GET', `/connections/status/${userX._id}`, null, accY.token);
    assert(statusAfter.data.connectionStatus === 'not_connected', 'Connection status returned to "not_connected"');
    assert(statusAfter.data.isConnected === false, 'isConnected is false after disconnect');

    // CRITICAL EXCEPTION VERIFICATION:
    // 1. User Y did NOT manually follow User X -> connection-created follow to User X MUST BE REMOVED!
    // 2. User X DID manually follow User Y before connection -> User X MUST STILL FOLLOW User Y!
    const checkX3 = await User.findById(userX._id);
    const checkY3 = await User.findById(userY._id);

    const yFollowsX = checkY3.following.some(id => id.toString() === userX._id.toString());
    assert(yFollowsX === false, 'CRITICAL: Connection-created follow removed -> User Y no longer follows User X');

    const xFollowsY = checkX3.following.some(id => id.toString() === userY._id.toString());
    assert(xFollowsY === true, 'CRITICAL: Pre-existing manual follow preserved -> User X STILL follows User Y');

    const yHasFollowerX = checkY3.followers.some(id => id.toString() === userX._id.toString());
    assert(yHasFollowerX === true, 'CRITICAL: User Y still has User X in followers list');

    const xHasFollowerY = checkX3.followers.some(id => id.toString() === userY._id.toString());
    assert(xHasFollowerY === false, 'CRITICAL: User X no longer has User Y in followers list');
  }

  // ============================================================================
  // SECTION 6: CIRCLE — NETWORK MANAGEMENT PAGE API ENDPOINTS & LIVE COUNTS
  // ============================================================================
  console.log('\n--- SECTION 6: Circle — Network Management Endpoints & Live Counts ---');
  {
    // Circle Counts endpoint for User A (who is connected with B)
    const countsRes = await apiCall('GET', '/connections/circle/counts', null, accA.token);
    assert(countsRes.status === 200, 'Circle counts endpoint /api/connections/circle/counts returns 200');
    assert(countsRes.data.success === true, 'Circle counts response has success: true');
    assert(typeof countsRes.data.counts?.connections === 'number', 'connections count is a number');
    assert(typeof countsRes.data.counts?.followers === 'number', 'followers count is a number');
    assert(typeof countsRes.data.counts?.following === 'number', 'following count is a number');
    assert(typeof countsRes.data.counts?.requests === 'number', 'requests count is a number');
    assert(countsRes.data.counts.connections >= 1, 'User A connections count reflects active connection with User B');

    // /api/connections/counts alias
    const aliasRes = await apiCall('GET', '/connections/counts', null, accA.token);
    assert(aliasRes.status === 200 && aliasRes.data.counts?.connections === countsRes.data.counts.connections, '/api/connections/counts alias works identically');

    // /api/network/circle/counts alias
    const netAliasRes = await apiCall('GET', '/network/circle/counts', null, accA.token);
    assert(netAliasRes.status === 200, '/api/network alias routes seamlessly to connectionController');

    // Followers list endpoint
    const followersRes = await apiCall('GET', '/connections/followers', null, accA.token);
    assert(followersRes.status === 200, 'Followers list endpoint returns 200');
    assert(Array.isArray(followersRes.data.followers), 'followers list is an array');
    const bInFollowers = followersRes.data.followers.find(f => f._id.toString() === userB._id.toString());
    assert(bInFollowers !== undefined, 'User B is present in User A followers list');
    assert(bInFollowers.connectionStatus === 'connected', 'User B in followers list has connectionStatus "connected"');

    // Following list endpoint
    const followingRes = await apiCall('GET', '/connections/following', null, accA.token);
    assert(followingRes.status === 200, 'Following list endpoint returns 200');
    assert(Array.isArray(followingRes.data.following), 'following list is an array');
    const bInFollowing = followingRes.data.following.find(f => f._id.toString() === userB._id.toString());
    assert(bInFollowing !== undefined, 'User B is present in User A following list');
    assert(bInFollowing.isFollowing === true, 'isFollowing is true for User B');

    // My Connections list endpoint
    const myConnRes = await apiCall('GET', '/connections/my', null, accA.token);
    assert(myConnRes.status === 200, 'My connections endpoint returns 200');
    assert(Array.isArray(myConnRes.data.connections), 'connections is an array');
    assert(myConnRes.data.connections.some(c => c._id.toString() === userB._id.toString()), 'User B is listed in User A connections');

    // Incoming requests endpoint
    const inReqRes = await apiCall('GET', '/connections/requests/incoming', null, accA.token);
    assert(inReqRes.status === 200, 'Incoming requests endpoint returns 200');
    assert(Array.isArray(inReqRes.data.requests), 'incoming requests is an array');
  }

  // ============================================================================
  // SECTION 7: REAL-TIME DISCONNECT SYNC OVER SOCKET.IO
  // ============================================================================
  console.log('\n--- SECTION 7: Real-Time Disconnect Sync over Socket.IO ---');
  {
    const socketB = io(SOCKET_URL, {
      auth: { token: accB.token },
      transports: ['websocket', 'polling']
    });

    await new Promise((resolve) => {
      socketB.on('connect', () => {
        resolve();
      });
      setTimeout(resolve, 2000);
    });

    let socketEventReceived = null;
    socketB.on('connection:removed', (data) => {
      socketEventReceived = data;
    });
    socketB.on('connection:update', (data) => {
      if (data.connectionStatus === 'not_connected') {
        socketEventReceived = socketEventReceived || data;
      }
    });

    // User A disconnects User B
    const disconnAB = await apiCall('DELETE', `/connections/${userB._id}`, null, accA.token);
    assert(disconnAB.status === 200, 'User A removed connection with User B');

    // Wait for socket delivery
    await new Promise(r => setTimeout(r, 600));

    assert(socketEventReceived !== null, 'Socket.IO event delivered to User B upon User A disconnecting');
    assert(
      socketEventReceived?.connectionStatus === 'not_connected' || socketEventReceived?.by?.toString() === userA._id.toString(),
      'Socket.IO event contains not_connected status and disconnect origin'
    );

    // Verify User A status to B is now not_connected
    const statusFinal = await apiCall('GET', `/connections/status/${userB._id}`, null, accA.token);
    assert(statusFinal.data.connectionStatus === 'not_connected', 'User A relationship to User B is now not_connected');
    assert(statusFinal.data.isConnected === false, 'isConnected is false');

    socketB.disconnect();
  }

  console.log('\n========================================================================');
  console.log(`=== TEST SUMMARY: ${passCount} PASSED, ${failCount} FAILED ===`);
  console.log('========================================================================\n');

  await mongoose.disconnect();

  if (failCount > 0) {
    process.exit(1);
  }
}

runTestSuite().catch((err) => {
  console.error('Test suite uncaught error:', err);
  process.exit(1);
});
