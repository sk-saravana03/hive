const path = require('path');
const mongoose = require(path.resolve(__dirname, '../server/node_modules/mongoose'));
const User = require(path.resolve(__dirname, '../server/models/User'));
const Connection = require(path.resolve(__dirname, '../server/models/Connection'));
const Message = require(path.resolve(__dirname, '../server/models/Message'));
const Notification = require(path.resolve(__dirname, '../server/models/Notification'));
const Post = require(path.resolve(__dirname, '../server/models/Post'));

const API_URL = 'http://localhost:5000/api';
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
  console.log('===================================================================');
  console.log('=== HIVE: PROFILE MESSAGING, CONNECTION, FOLLOW & PRIVACY SUITE ===');
  console.log('===================================================================\n');

  await mongoose.connect(MONGO_URI);
  console.log('✓ Connected to MongoDB database');

  const ts = Date.now();

  // Create test actors
  console.log('\n--- Setting up test users ---');
  const userAObj = await getOrCreateUser(`userA_${ts}@psgcas.ac.in`, 'Arun', `TestA_${ts}`);
  const userBObj = await getOrCreateUser(`userB_${ts}@psgcas.ac.in`, 'Bala', `TestB_${ts}`);
  const userCObj = await getOrCreateUser(`userC_${ts}@psgcas.ac.in`, 'Chitra', `TestC_${ts}`);
  const userDObj = await getOrCreateUser(`userD_${ts}@psgcas.ac.in`, 'Dinesh', `TestD_${ts}`);
  const userEObj = await getOrCreateUser(`userE_${ts}@psgcas.ac.in`, 'Ezhil', `TestE_${ts}`);
  const userFObj = await getOrCreateUser(`userF_${ts}@psgcas.ac.in`, 'Farhana', `TestF_${ts}`);
  const userGObj = await getOrCreateUser(`userG_${ts}@psgcas.ac.in`, 'Gokul', `TestG_${ts}`);

  const userA = userAObj.user;
  const userB = userBObj.user;
  const userC = userCObj.user;
  const userD = userDObj.user;
  const userE = userEObj.user;
  const userF = userFObj.user;
  const userG = userGObj.user;

  const tokenA = userAObj.token;
  const tokenB = userBObj.token;
  const tokenC = userCObj.token;
  const tokenD = userDObj.token;
  const tokenE = userEObj.token;
  const tokenF = userFObj.token;
  const tokenG = userGObj.token;

  console.log(`Created test users: Arun (${userA._id}), Bala (${userB._id}), Chitra (${userC._id}), Dinesh (${userD._id}), Ezhil (${userE._id}), Farhana (${userF._id}), Gokul (${userG._id})`);

  // =================================================================
  // TEST FLOW 1: PROFILE MESSAGING (Dynamic Recipient Resolution)
  // =================================================================
  console.log('\n--- TEST FLOW 1: Profile Messaging & Conversation Opening ---');
  {
    // User A opens conversation with User B
    const openResB = await apiCall('POST', `/messages/conversations/open/${userB._id}`, {}, tokenA);
    assert(openResB.status === 200 && openResB.data.success, 'User A can open conversation with User B');
    assert(openResB.data.recipient && openResB.data.recipient._id.toString() === userB._id.toString(), 'Recipient is specifically User B');
    const expectedConvIdAB = [userA._id.toString(), userB._id.toString()].sort().join('_');
    assert(openResB.data.conversationId === expectedConvIdAB, `Conversation ID is deterministic: ${expectedConvIdAB}`);

    // User A opens conversation with User C
    const openResC = await apiCall('POST', `/messages/conversations/open/${userC._id}`, {}, tokenA);
    assert(openResC.status === 200 && openResC.data.success, 'User A can open conversation with User C');
    assert(openResC.data.recipient && openResC.data.recipient._id.toString() === userC._id.toString(), 'Recipient is specifically User C');
    const expectedConvIdAC = [userA._id.toString(), userC._id.toString()].sort().join('_');
    assert(openResC.data.conversationId === expectedConvIdAC, `Conversation ID is deterministic: ${expectedConvIdAC}`);
    assert(openResC.data.conversationId !== expectedConvIdAB, 'Opening C does NOT open B');

    // Test getDirectConversations with ?dm= parameter
    const convListRes = await apiCall('GET', `/messages/conversations?dm=${userB._id}`, null, tokenA);
    assert(convListRes.status === 200 && convListRes.data.success, 'getDirectConversations returns success');
    const foundB = convListRes.data.conversations.some(c => (c.user?._id || c.user) === userB._id.toString());
    assert(foundB, 'Conversation list includes requested DM peer User B');
  }

  // =================================================================
  // TEST FLOW 2: CONNECTION REQUEST & ACCEPT (Icon 🤛 -> 🤜🤛 + Mutual Follow)
  // =================================================================
  console.log('\n--- TEST FLOW 2: Connection Request & Accept (🤛 -> 🤜🤛) with Mutual Follow ---');
  {
    // Verify initial profile shows no connection
    const profBBefore = await apiCall('GET', `/users/${userB._id}`, null, tokenA);
    assert(profBBefore.data.user.connectionStatus === 'not_connected' || profBBefore.data.user.connectionStatus === 'none', 'Initial connection status between A and B is not connected');

    // User A sends connection request 🤛 to User B
    const sendReqRes = await apiCall('POST', '/connections/request', { targetUserId: userB._id }, tokenA);
    assert(sendReqRes.status === 200 || sendReqRes.status === 201, 'User A successfully sent connection request 🤛 to User B');

    // Duplicate request is safely rejected
    const dupReqRes = await apiCall('POST', '/connections/request', { targetUserId: userB._id }, tokenA);
    assert(dupReqRes.status === 400, 'Duplicate connection request prevented');

    // Check DB record
    const connDoc = await Connection.findOne({
      requester: userA._id,
      recipient: userB._id,
      status: 'pending'
    });
    assert(connDoc !== null, 'Connection document exists in MongoDB with status: "pending"');

    // Verify User A profile view of User B shows "pending_sent"
    const profBAfterSend = await apiCall('GET', `/users/${userB._id}`, null, tokenA);
    assert(profBAfterSend.data.user.connectionStatus === 'pending_sent', 'User A sees connectionStatus "pending_sent" for User B');

    // Verify User B profile view of User A shows "pending_received"
    const profAForB = await apiCall('GET', `/users/${userA._id}`, null, tokenB);
    assert(profAForB.data.user.connectionStatus === 'pending_received', 'User B sees connectionStatus "pending_received" for User A');

    // User B accepts connection 🤜🤛
    const acceptRes = await apiCall('POST', `/connections/accept/${connDoc._id}`, {}, tokenB);
    assert(acceptRes.status === 200 && acceptRes.data.success, 'User B accepted connection request 🤜🤛');

    // Verify connection status in DB
    const connAccepted = await Connection.findById(connDoc._id);
    assert(connAccepted.status === 'accepted', 'Connection status in MongoDB updated to "accepted"');

    // Verify MUTUAL FOLLOW automatically established
    const updatedUserA = await User.findById(userA._id);
    const updatedUserB = await User.findById(userB._id);
    const aFollowsB = updatedUserA.following.some(id => id.toString() === userB._id.toString());
    const bFollowsA = updatedUserB.following.some(id => id.toString() === userA._id.toString());
    const aInBFollowers = updatedUserB.followers.some(id => id.toString() === userA._id.toString());
    const bInAFollowers = updatedUserA.followers.some(id => id.toString() === userB._id.toString());

    assert(aFollowsB && aInBFollowers, 'User A automatically follows User B upon connection acceptance');
    assert(bFollowsA && bInAFollowers, 'User B automatically follows User A upon connection acceptance');

    // Verify notification sent to User A
    const acceptNotif = await Notification.findOne({
      recipient: userA._id,
      sender: userB._id,
      type: 'CONNECTION_ACCEPTED'
    });
    assert(acceptNotif !== null, 'User A received CONNECTION_ACCEPTED notification from User B');

    // Verify Profile endpoint reflects 'connected'
    const profBConnected = await apiCall('GET', `/users/${userB._id}`, null, tokenA);
    assert(profBConnected.data.user.connectionStatus === 'connected', 'Profile reflects connectionStatus "connected"');
  }

  // =================================================================
  // TEST FLOW 3: REJECT CONNECTION (🫷)
  // =================================================================
  console.log('\n--- TEST FLOW 3: Reject Connection Request (🫷) ---');
  {
    // User A sends connection request 🤛 to User D
    const sendReqD = await apiCall('POST', '/connections/request', { targetUserId: userD._id }, tokenA);
    assert(sendReqD.status === 200 || sendReqD.status === 201, 'User A sent connection request to User D');

    const connDocD = await Connection.findOne({
      requester: userA._id,
      recipient: userD._id,
      status: 'pending'
    });
    assert(connDocD !== null, 'Pending connection document exists for User A -> User D');

    // User D rejects connection 🫷
    const rejectRes = await apiCall('POST', `/connections/reject/${connDocD._id}`, {}, tokenD);
    assert(rejectRes.status === 200 && rejectRes.data.success, 'User D rejected connection request 🫷');

    const rejectedDoc = await Connection.findById(connDocD._id);
    assert(rejectedDoc.status === 'rejected', 'Connection document in MongoDB status is "rejected"');

    // Verify NO mutual follow occurred
    const userAAfterReject = await User.findById(userA._id);
    const userDAfterReject = await User.findById(userD._id);
    const aFollowsD = userAAfterReject.following.some(id => id.toString() === userD._id.toString());
    const dFollowsA = userDAfterReject.following.some(id => id.toString() === userA._id.toString());
    assert(!aFollowsD && !dFollowsA, 'No mutual follow occurred between User A and User D after rejection');

    // Verify Profile view is not connected
    const profD = await apiCall('GET', `/users/${userD._id}`, null, tokenA);
    assert(profD.data.user.connectionStatus === 'not_connected' || profD.data.user.connectionStatus === 'none', 'Connection status between A and D reset to not connected');
  }

  // =================================================================
  // TEST FLOW 4: INDEPENDENT FOLLOW & FOLLOWER ACTIVITY NOTIFICATIONS (👀)
  // =================================================================
  console.log('\n--- TEST FLOW 4: Independent Follow (👀) & Follower Activity Notifications ---');
  {
    // User A follows User E with 👀
    const followRes = await apiCall('POST', `/users/${userE._id}/follow`, {}, tokenA);
    assert(followRes.status === 200 && followRes.data.isFollowing === true, 'User A followed User E (👀)');

    // Verify A and E are NOT connected (connectionStatus must remain 'none')
    const profE = await apiCall('GET', `/users/${userE._id}`, null, tokenA);
    assert(profE.data.user.isFollowing === true, 'Profile indicates User A is following User E');
    assert(profE.data.user.connectionStatus === 'not_connected' || profE.data.user.connectionStatus === 'none', 'Following alone does NOT fake connectionStatus');

    // User E creates a public post
    const postRes = await apiCall('POST', '/posts', {
      content: `Hello followers, this is a public announcement from Ezhil at ${ts}!`,
      type: 'text',
      visibility: 'public'
    }, tokenE);
    assert(postRes.status === 201 || postRes.status === 200, 'User E created a public post');

    // Verify User A (the follower) received an activity notification
    const followerNotif = await Notification.findOne({
      recipient: userA._id,
      sender: userE._id,
      type: 'POST'
    });
    assert(followerNotif !== null, 'Follower User A received a notification for User E new public post');
  }

  // =================================================================
  // TEST FLOW 5: MESSAGING PRIVACY — connections_only RESTRICTION
  // =================================================================
  console.log('\n--- TEST FLOW 5: Messaging Privacy — "connections_only" Enforcement ---');
  {
    // User F sets whoCanMessage to 'connections_only'
    const privacyRes = await apiCall('PUT', '/users/settings/privacy', {
      whoCanMessage: 'connections_only',
      messagePermissions: 'connections_only'
    }, tokenF);
    assert(privacyRes.status === 200 && privacyRes.data.success, 'User F configured privacy: whoCanMessage = connections_only');

    // Check User A viewing User F profile
    const profF = await apiCall('GET', `/users/${userF._id}`, null, tokenA);
    assert(profF.data.user.canMessage === false, 'User A cannot message User F (canMessage: false)');
    assert(profF.data.user.messagePrivacyReason.toLowerCase().includes('connection'), 'Privacy reason correctly specifies connection requirement');

    // User A attempts to send direct message to User F -> Must be rejected with HTTP 403 Forbidden
    const sendDmRes = await apiCall('POST', `/messages/direct/${userF._id}`, {
      text: 'Hello Farhana, I am trying to DM you!'
    }, tokenA);
    assert(sendDmRes.status === 403, 'Direct message blocked with HTTP 403 Forbidden when not connected');

    // User A also cannot open conversation
    const openDmRes = await apiCall('POST', `/messages/conversations/open/${userF._id}`, {}, tokenA);
    assert(openDmRes.status === 403, 'Conversation initiation blocked with HTTP 403 Forbidden');

    // NOW: User A and User F connect!
    const reqRes = await apiCall('POST', '/connections/request', { targetUserId: userF._id }, tokenA);
    const connAF = await Connection.findOne({ requester: userA._id, recipient: userF._id, status: 'pending' });
    await apiCall('POST', `/connections/accept/${connAF._id}`, {}, tokenF);

    // Verify they are connected
    const profFConnected = await apiCall('GET', `/users/${userF._id}`, null, tokenA);
    assert(profFConnected.data.user.connectionStatus === 'connected', 'User A and User F are now connected');
    assert(profFConnected.data.user.canMessage === true, 'User A can now message User F (canMessage: true)');

    // User A sends direct message to User F -> Now HTTP 200/201 SUCCESS!
    const sendDmConnectedRes = await apiCall('POST', `/messages/direct/${userF._id}`, {
      text: 'Hello Farhana, we are now connected so I can message you!'
    }, tokenA);
    assert(sendDmConnectedRes.status === 200 || sendDmConnectedRes.status === 201, 'Direct message sent successfully once connected');

    // Check message persisted in MongoDB
    const msgDoc = await Message.findOne({
      sender: userA._id,
      recipient: userF._id
    });
    assert(msgDoc !== null && msgDoc.text.includes('connected'), 'Message persisted in MongoDB');
  }

  // =================================================================
  // TEST FLOW 6: MESSAGING PRIVACY — anyone PERMISSION
  // =================================================================
  console.log('\n--- TEST FLOW 6: Messaging Privacy — "anyone" Allowed ---');
  {
    // User G has whoCanMessage = 'anyone'
    await apiCall('PUT', '/users/settings/privacy', {
      whoCanMessage: 'anyone',
      messagePermissions: 'anyone'
    }, tokenG);

    // User A views User G's profile
    const profG = await apiCall('GET', `/users/${userG._id}`, null, tokenA);
    assert(profG.data.user.canMessage === true, 'User A can message User G when privacy is "anyone" (canMessage: true)');

    // User A sends direct message to User G (not connected)
    const sendDmG = await apiCall('POST', `/messages/direct/${userG._id}`, {
      text: 'Hello Gokul, anyone can message you!'
    }, tokenA);
    assert(sendDmG.status === 200 || sendDmG.status === 201, 'Direct message sent successfully to User G without connection');
  }

  // =================================================================
  // TEST FLOW 7: ACCURATE PROFILE COUNTS (Connections, Followers, Following)
  // =================================================================
  console.log('\n--- TEST FLOW 7: Authoritative Profile Counts ---');
  {
    // Get profile of User A
    const profA = await apiCall('GET', `/users/${userA._id}`, null, tokenA);
    const uA = profA.data.user;

    // Check count in DB
    const actualConnectionsCount = await Connection.countDocuments({
      status: 'accepted',
      $or: [{ requester: userA._id }, { recipient: userA._id }]
    });

    const userInDb = await User.findById(userA._id);
    const actualFollowersCount = userInDb.followers.length;
    const actualFollowingCount = userInDb.following.length;

    assert(uA.connectionsCount === actualConnectionsCount, `connectionsCount matches DB exactly (${uA.connectionsCount} === ${actualConnectionsCount})`);
    assert(uA.followersCount === actualFollowersCount, `followersCount matches DB exactly (${uA.followersCount} === ${actualFollowersCount})`);
    assert(uA.followingCount === actualFollowingCount, `followingCount matches DB exactly (${uA.followingCount} === ${actualFollowingCount})`);

    // Remove connection between User A and User B
    const connAB = await Connection.findOne({
      status: 'accepted',
      $or: [
        { requester: userA._id, recipient: userB._id },
        { requester: userB._id, recipient: userA._id }
      ]
    });

    const removeRes = await apiCall('DELETE', `/connections/${connAB._id}`, {}, tokenA);
    assert(removeRes.status === 200 && removeRes.data.success, 'User A successfully removed connection with User B');

    // Verify mutual follow cleaned up
    const uAAfterRemove = await User.findById(userA._id);
    const uBAfterRemove = await User.findById(userB._id);
    const aStillFollowsB = uAAfterRemove.following.some(id => id.toString() === userB._id.toString());
    const bStillFollowsA = uBAfterRemove.following.some(id => id.toString() === userA._id.toString());
    assert(!aStillFollowsB && !bStillFollowsA, 'Mutual follow safely removed when connection was deleted');

    // Verify counts updated
    const profAAfter = await apiCall('GET', `/users/${userA._id}`, null, tokenA);
    assert(profAAfter.data.user.connectionsCount === actualConnectionsCount - 1, 'connectionsCount accurately decremented');
  }

  console.log('\n===================================================================');
  console.log(`=== TEST SUMMARY: ${passCount} PASSED, ${failCount} FAILED ===`);
  console.log('===================================================================\n');

  await mongoose.disconnect();

  if (failCount > 0) {
    process.exit(1);
  }
}

runTestSuite().catch((err) => {
  console.error('Test suite failed with error:', err);
  process.exit(1);
});
