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
  console.log('=== HIVE: CONNECTION REQUEST NOTIFICATION & ACCEPT/REJECT TEST SUITE ===');
  console.log('========================================================================\n');

  await mongoose.connect(MONGO_URI);
  console.log('✓ Connected to MongoDB');

  const ts = Date.now();
  const accA = await getOrCreateUser(`conn_user_a_${ts}@psgcas.ac.in`, 'Saravana', 'Kumar', 'student');
  const accB = await getOrCreateUser(`conn_user_b_${ts}@psgcas.ac.in`, 'Priya', 'Dharshini', 'student');
  const accC = await getOrCreateUser(`conn_user_c_${ts}@psgcas.ac.in`, 'Intruder', 'Charlie', 'student');
  const accD = await getOrCreateUser(`conn_user_d_${ts}@psgcas.ac.in`, 'David', 'Rejector', 'student');
  const accE = await getOrCreateUser(`conn_user_e_${ts}@psgcas.ac.in`, 'Eve', 'Offline', 'student');
  const accF = await getOrCreateUser(`conn_user_f_${ts}@psgcas.ac.in`, 'Frank', 'DuplicateTest', 'student');

  const tokenA = accA.token;
  const userA = accA.user;
  const tokenB = accB.token;
  const userB = accB.user;
  const tokenC = accC.token;
  const userC = accC.user;
  const tokenD = accD.token;
  const userD = accD.user;
  const tokenE = accE.token;
  const userE = accE.user;
  const tokenF = accF.token;
  const userF = accF.user;

  console.log('✓ Created 6 test users for empirical scenario testing');

  // =========================================================================
  // SCENARIO 1: SEND REQUEST & REAL-TIME SOCKET NOTIFICATION TO USER B
  // =========================================================================
  console.log('\n--- Scenario 1: User A sends request 🤛 to User B; B receives real-time notification & badge ---');
  let socketBNotifReceived = null;
  let socketBUnreadCountReceived = null;

  const socketB = io(SOCKET_URL, {
    auth: { token: tokenB },
    transports: ['websocket']
  });

  await new Promise((resolve) => {
    socketB.on('connect', () => {
      console.log('  ✓ User B connected to Socket.IO for real-time delivery');
      resolve();
    });
  });

  socketB.on('notification:new', (notif) => {
    socketBNotifReceived = notif;
  });

  socketB.on('notification:unread-count', ({ count }) => {
    socketBUnreadCountReceived = count;
  });

  // User A sends connection request to User B
  const sendRes = await apiCall('POST', `/connections/request/${userB._id}`, {}, tokenA);
  assert(sendRes.status === 201 && sendRes.data.success, 'User A sent connection request to User B (status: 201)');

  // Wait 1.5 seconds for socket event propagation
  await new Promise((resolve) => setTimeout(resolve, 1500));

  // Verify socket delivery
  assert(socketBNotifReceived !== null, 'User B received real-time "notification:new" event via Socket.IO');
  assert(
    socketBNotifReceived &&
      (socketBNotifReceived.type === 'CONNECTION_REQUEST' || socketBNotifReceived.type === 'connection_request') &&
      socketBNotifReceived.title.includes('Connection Request'),
    'Real-time socket notification has type CONNECTION_REQUEST and title "🤝 Connection Request"'
  );
  assert(
    socketBNotifReceived && socketBNotifReceived.content.includes('Saravana'),
    'Real-time notification content contains requester name "Saravana"'
  );
  assert(
    socketBUnreadCountReceived !== null && socketBUnreadCountReceived >= 1,
    `User B received "notification:unread-count" socket event with count >= 1 (count=${socketBUnreadCountReceived})`
  );

  // Verify database persistence for User B notification
  const dbNotifB = await Notification.findOne({
    recipient: userB._id,
    type: 'CONNECTION_REQUEST'
  }).populate('sender', 'fullName avatarUrl department');

  assert(dbNotifB !== null, 'Notification persisted in database for User B');
  assert(dbNotifB.status === 'pending', 'Notification has status "pending"');
  assert(dbNotifB.isRead === false, 'Notification is marked unread in database');
  assert(dbNotifB.sender && dbNotifB.sender.fullName.includes('Saravana'), 'Notification contains populated sender details (Saravana Kumar)');

  // Verify API badge unread count endpoint
  const unreadResB = await apiCall('GET', '/notifications/unread-count', null, tokenB);
  assert(unreadResB.status === 200 && unreadResB.data.count >= 1, `GET /api/notifications/unread-count returns unread count >= 1 (actual: ${unreadResB.data.count})`);

  // =========================================================================
  // SCENARIO 2: USER B ACCEPTS DIRECTLY FROM NOTIFICATION
  // =========================================================================
  console.log('\n--- Scenario 2: User B accepts 🤜🤛 directly from notification ---');
  let socketAAcceptedReceived = false;
  let socketBNotifUpdated = false;

  const socketA = io(SOCKET_URL, {
    auth: { token: tokenA },
    transports: ['websocket']
  });

  await new Promise((resolve) => {
    socketA.on('connect', resolve);
  });

  socketA.on('connection:accepted', () => {
    socketAAcceptedReceived = true;
  });

  socketB.on('notification:updated', (updated) => {
    if (updated.status === 'accepted') {
      socketBNotifUpdated = true;
    }
  });

  // User B accepts using notification entityId or notification ID
  const acceptRes = await apiCall('POST', `/connections/accept/${dbNotifB.entityId || dbNotifB._id}`, {}, tokenB);
  assert(acceptRes.status === 200 && acceptRes.data.success, 'User B accepted connection directly from notification via POST /api/connections/accept/:requestId');

  await new Promise((resolve) => setTimeout(resolve, 1500));

  // Verify connection status in MongoDB
  const connAB = await Connection.findById(sendRes.data.connection._id);
  assert(connAB.status === 'accepted', 'Connection status in MongoDB updated to "accepted"');

  // Verify mutual following created
  const userADoc = await User.findById(userA._id);
  const userBDoc = await User.findById(userB._id);
  const aFollowsB = userADoc.following.some(id => id.toString() === userB._id.toString());
  const bFollowsA = userBDoc.following.some(id => id.toString() === userA._id.toString());
  assert(aFollowsB && bFollowsA, 'Mutual following established: User A follows B and User B follows A');

  // Verify User B notification updated in database
  const updatedNotifB = await Notification.findById(dbNotifB._id);
  assert(updatedNotifB.status === 'accepted', 'User B notification status updated to "accepted" in database');
  assert(updatedNotifB.isRead === true, 'User B notification marked read upon acceptance');
  assert(updatedNotifB.title.includes('Connection Accepted'), 'User B notification title updated to "🤝 Connection Accepted"');

  // Verify User A received acceptance notification
  const notifA = await Notification.findOne({
    recipient: userA._id,
    type: 'CONNECTION_ACCEPTED'
  });
  assert(notifA !== null, 'User A received "CONNECTION_ACCEPTED" notification in database');
  assert(socketAAcceptedReceived === true, 'User A received real-time "connection:accepted" socket event');

  // Verify both profiles show connected
  const profAForB = await apiCall('GET', `/users/profile/${userA._id}`, null, tokenB);
  assert(profAForB.data.user.connectionStatus === 'connected', 'User B profile view of User A reflects connectionStatus: "connected"');

  const profBForA = await apiCall('GET', `/users/profile/${userB._id}`, null, tokenA);
  assert(profBForA.data.user.connectionStatus === 'connected', 'User A profile view of User B reflects connectionStatus: "connected"');

  // =========================================================================
  // SCENARIO 3: REJECT DIRECTLY FROM NOTIFICATION
  // =========================================================================
  console.log('\n--- Scenario 3: User D rejects 🫷 directly from notification ---');
  // User A sends request to User D
  const sendReqD = await apiCall('POST', `/connections/request/${userD._id}`, {}, tokenA);
  assert(sendReqD.status === 201, 'User A sent connection request to User D');

  const notifD = await Notification.findOne({
    recipient: userD._id,
    sender: userA._id,
    type: 'CONNECTION_REQUEST'
  });
  assert(notifD !== null, 'User D received connection request notification');

  // User D rejects via notification ID / connection ID
  const rejectRes = await apiCall('POST', `/connections/reject/${notifD.entityId || notifD._id}`, {}, tokenD);
  assert(rejectRes.status === 200 && rejectRes.data.success, 'User D rejected connection directly from notification');

  // Verify connection NOT established
  const connAD = await Connection.findById(sendReqD.data.connection._id);
  assert(connAD.status === 'rejected', 'Connection document status updated to "rejected" in MongoDB');

  // Verify no follower relationship created
  const userADoc2 = await User.findById(userA._id);
  const userDDoc = await User.findById(userD._id);
  const aFollowsD = userADoc2.following.some(id => id.toString() === userD._id.toString());
  const dFollowsA = userDDoc.following.some(id => id.toString() === userA._id.toString());
  assert(!aFollowsD && !dFollowsA, 'No follower relationship created between A and D upon rejection');

  // Verify notification updated
  const updatedNotifD = await Notification.findById(notifD._id);
  assert(updatedNotifD.status === 'rejected', 'Notification status updated to "rejected" in database');
  assert(updatedNotifD.title.includes('Declined'), 'Notification title updated to "Connection Request Declined"');

  // =========================================================================
  // SCENARIO 4: OFFLINE RECIPIENT
  // =========================================================================
  console.log('\n--- Scenario 4: Offline recipient receives notification when logging in later ---');
  // User E is offline (no socket connection)
  const sendReqE = await apiCall('POST', `/connections/request/${userE._id}`, {}, tokenA);
  assert(sendReqE.status === 201, 'User A sent connection request to offline User E');

  // Check DB persistence while offline
  const notifE = await Notification.findOne({
    recipient: userE._id,
    sender: userA._id,
    type: 'CONNECTION_REQUEST'
  });
  assert(notifE !== null && notifE.isRead === false, 'Notification successfully persisted in database while User E was offline');

  // User E logs in later -> fetches unread count and notifications list
  const unreadE = await apiCall('GET', '/notifications/unread-count', null, tokenE);
  assert(unreadE.status === 200 && unreadE.data.count >= 1, 'User E logs in and unread badge count is >= 1');

  const listE = await apiCall('GET', '/notifications?filter=connections', null, tokenE);
  assert(listE.status === 200 && listE.data.notifications.some(n => n.type === 'CONNECTION_REQUEST' && n.status === 'pending'), 'User E retrieves pending connection request notification in Connections tab');

  // =========================================================================
  // SCENARIO 5: DUPLICATE REQUEST PROTECTION
  // =========================================================================
  console.log('\n--- Scenario 5: Duplicate request protection (repeated clicks on Connect) ---');
  // First click succeeds
  const click1 = await apiCall('POST', `/connections/request/${userF._id}`, {}, tokenA);
  assert(click1.status === 201, 'First click: Connection request created successfully (201)');

  // 4 rapid repeated clicks
  const click2 = await apiCall('POST', `/connections/request/${userF._id}`, {}, tokenA);
  const click3 = await apiCall('POST', `/connections/request/${userF._id}`, {}, tokenA);
  const click4 = await apiCall('POST', `/connections/request/${userF._id}`, {}, tokenA);
  const click5 = await apiCall('POST', `/connections/request/${userF._id}`, {}, tokenA);

  assert(
    click2.status === 400 && click3.status === 400 && click4.status === 400 && click5.status === 400,
    'Repeated clicks 2 through 5 rejected with 400 Bad Request ("already been sent")'
  );

  // Verify only 1 connection document in DB
  const idsAF = [userA._id.toString(), userF._id.toString()].sort();
  const connDocsCount = await Connection.countDocuments({ relationshipKey: `${idsAF[0]}_${idsAF[1]}` });
  assert(connDocsCount === 1, `Exactly 1 canonical connection document exists in MongoDB (actual: ${connDocsCount})`);

  // Verify only 1 pending notification in DB
  const notifsCountF = await Notification.countDocuments({
    recipient: userF._id,
    sender: userA._id,
    type: 'CONNECTION_REQUEST',
    status: 'pending'
  });
  assert(notifsCountF === 1, `Exactly 1 pending connection request notification exists in MongoDB (actual: ${notifsCountF})`);

  // =========================================================================
  // SCENARIO 6: UNAUTHORIZED ACCEPT PREVENTION
  // =========================================================================
  console.log('\n--- Scenario 6: Unauthorized Accept Security Verification ---');
  // Connection request exists from A to F
  const connAF = await Connection.findOne({ requester: userA._id, recipient: userF._id, status: 'pending' });

  // User C (malicious third-party) attempts to accept A->F connection request
  const attackerAccept = await apiCall('POST', `/connections/accept/${connAF._id}`, {}, tokenC);
  assert(attackerAccept.status === 403, 'Unauthorized User C attempting to accept A->F connection rejected with 403 Forbidden');

  // User A (requester) attempts to accept own outgoing request
  const selfAccept = await apiCall('POST', `/connections/accept/${connAF._id}`, {}, tokenA);
  assert(selfAccept.status === 403, 'Requester User A attempting to accept own outgoing connection request rejected with 403 Forbidden');

  // Verify connection status remains pending
  const connAFCheck = await Connection.findById(connAF._id);
  assert(connAFCheck.status === 'pending', 'Connection status remains "pending"; unauthorized manipulation prevented');

  // Cleanup sockets
  socketA.disconnect();
  socketB.disconnect();

  console.log('\n========================================================================');
  console.log(`TEST SUITE RESULTS: ${passCount} PASSED, ${failCount} FAILED`);
  console.log('========================================================================\n');

  await mongoose.disconnect();

  if (failCount > 0) {
    process.exit(1);
  }
}

runTestSuite().catch((err) => {
  console.error('Test execution fatal error:', err);
  process.exit(1);
});

