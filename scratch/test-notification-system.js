const path = require('path');
const axios = require(path.resolve(__dirname, '../client/node_modules/axios'));
const mongoose = require(path.resolve(__dirname, '../server/node_modules/mongoose'));
const { io: ioClient } = require(path.resolve(__dirname, '../client/node_modules/socket.io-client'));

require(path.resolve(__dirname, '../server/models/User'));
require(path.resolve(__dirname, '../server/models/Notification'));
require(path.resolve(__dirname, '../server/models/Post'));
require(path.resolve(__dirname, '../server/models/Comment'));
require(path.resolve(__dirname, '../server/models/ChatGroup'));
require(path.resolve(__dirname, '../server/models/Message'));

const API_URL = 'http://localhost:5000/api';
const SOCKET_URL = 'http://localhost:5000';
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/hive_college_db';

const { createAppNotification } = require(path.resolve(__dirname, '../server/services/notificationService'));

let userAToken, userBToken, userCToken;
let userA, userB, userC;
let socketB, socketC;
let receivedNotificationsB = [];
let receivedNotificationsC = [];
let unreadCountsB = [];

function setupSocketListeners(socket, notifArray, countArray) {
  socket.on('notification:new', (notif) => {
    notifArray.push(notif);
  });
  socket.on('notification:unread-count', (data) => {
    if (countArray) countArray.push(data.count);
  });
}

async function runTests() {
  console.log('===================================================================');
  console.log('=== HIVE PHASE 7: COMPLETE NOTIFICATIONS & REALTIME PUSH SYSTEM ===');
  console.log('===================================================================\n');

  let passedTests = 0;
  let totalTests = 0;

  function assert(condition, message) {
    totalTests++;
    if (condition) {
      console.log(`✓ [PASS] Test ${totalTests}: ${message}`);
      passedTests++;
    } else {
      console.error(`✗ [FAIL] Test ${totalTests}: ${message}`);
      throw new Error(`Assertion Failed: ${message}`);
    }
  }

  await mongoose.connect(MONGO_URI);
  console.log('✓ Connected to MongoDB');

  const timestamp = Date.now();

  // 1. Authenticate 3 Users
  const resA = await axios.post(`${API_URL}/auth/register`, {
    firstName: 'NotifUserA',
    lastName: `P7_${timestamp}`,
    email: `notifa_${timestamp}@psgcas.ac.in`,
    phoneNumber: '9800000001',
    password: 'password123',
    role: 'student',
    department: 'Computer Science'
  });
  userAToken = resA.data.token;
  userA = resA.data.user;

  const resB = await axios.post(`${API_URL}/auth/register`, {
    firstName: 'NotifUserB',
    lastName: `P7_${timestamp}`,
    email: `notifb_${timestamp}@psgcas.ac.in`,
    phoneNumber: '9800000002',
    password: 'password123',
    role: 'student',
    department: 'Computer Science'
  });
  userBToken = resB.data.token;
  userB = resB.data.user;

  const resC = await axios.post(`${API_URL}/auth/register`, {
    firstName: 'NotifUserC',
    lastName: `P7_${timestamp}`,
    email: `notifc_${timestamp}@psgcas.ac.in`,
    phoneNumber: '9800000003',
    password: 'password123',
    role: 'student',
    department: 'Computer Science'
  });
  userCToken = resC.data.token;
  userC = resC.data.user;

  console.log('✓ Created 3 test users (UserA, UserB, UserC)');

  // Connect Socket.IO for User B and User C
  socketB = ioClient(SOCKET_URL, { auth: { token: userBToken }, transports: ['websocket'] });
  socketC = ioClient(SOCKET_URL, { auth: { token: userCToken }, transports: ['websocket'] });

  await new Promise((resolve) => socketB.on('connect', resolve));
  await new Promise((resolve) => socketC.on('connect', resolve));

  socketB.emit('join:user', userB._id);
  socketC.emit('join:user', userC._id);

  setupSocketListeners(socketB, receivedNotificationsB, unreadCountsB);
  setupSocketListeners(socketC, receivedNotificationsC);

  console.log('✓ Socket.IO connected and joined user rooms');

  // --- SCENARIO 1: Self-Notification Prevention ---
  // User A creates post and likes their own post
  const postResA = await axios.post(
    `${API_URL}/posts`,
    { content: 'User A own post' },
    { headers: { Authorization: `Bearer ${userAToken}` } }
  );
  const postA = postResA.data.post;

  // Trigger like on own post
  await axios.post(
    `${API_URL}/posts/${postA._id}/like`,
    {},
    { headers: { Authorization: `Bearer ${userAToken}` } }
  );

  const selfNotifs = await mongoose.model('Notification').find({ recipient: userA._id });
  assert(selfNotifs.length === 0, 'Self-notification on post like is correctly suppressed (0 notifications for User A)');

  // --- SCENARIO 2: Post Like Notification ---
  // Create Post by User B
  const postResB = await axios.post(
    `${API_URL}/posts`,
    { content: 'User B post for likes' },
    { headers: { Authorization: `Bearer ${userBToken}` } }
  );
  const postB = postResB.data.post;

  // User A likes User B's post
  await axios.post(
    `${API_URL}/posts/${postB._id}/like`,
    {},
    { headers: { Authorization: `Bearer ${userAToken}` } }
  );

  await new Promise((r) => setTimeout(r, 200));

  const likeNotifB = await mongoose.model('Notification').findOne({ recipient: userB._id, type: 'POST_LIKE' });
  assert(likeNotifB !== null, 'POST_LIKE notification created in DB for User B');
  assert(likeNotifB.sender.toString() === userA._id.toString(), 'POST_LIKE notification sender is User A');
  assert(receivedNotificationsB.some(n => n.type === 'POST_LIKE'), 'Realtime Socket.IO delivered POST_LIKE notification to User B');

  // --- SCENARIO 3: Post Comment Notification ---
  const commentRes = await axios.post(
    `${API_URL}/posts/${postB._id}/comments`,
    { content: 'Great post User B!' },
    { headers: { Authorization: `Bearer ${userAToken}` } }
  );
  const commentA = commentRes.data.comment;

  await new Promise((r) => setTimeout(r, 200));

  const commentNotifB = await mongoose.model('Notification').findOne({ recipient: userB._id, type: 'POST_COMMENT' });
  assert(commentNotifB !== null, 'POST_COMMENT notification created in DB for User B');
  assert(receivedNotificationsB.some(n => n.type === 'POST_COMMENT'), 'Realtime Socket.IO delivered POST_COMMENT notification to User B');

  // --- SCENARIO 4: Comment Reply Notification ---
  await axios.post(
    `${API_URL}/posts/${postB._id}/comments`,
    { content: 'Thanks User A!', parentCommentId: commentA._id },
    { headers: { Authorization: `Bearer ${userBToken}` } }
  );

  await new Promise((r) => setTimeout(r, 200));

  const replyNotifA = await mongoose.model('Notification').findOne({ recipient: userA._id, type: 'COMMENT_REPLY' });
  assert(replyNotifA !== null, 'COMMENT_REPLY notification created in DB for User A');

  // --- SCENARIO 5: Mention Notification ---
  // User A posts with mention `@userBHandle`
  const userBHandle = userB.email.split('@')[0];
  await axios.post(
    `${API_URL}/posts`,
    { content: `Hey @${userBHandle} check this out!` },
    { headers: { Authorization: `Bearer ${userAToken}` } }
  );

  await new Promise((r) => setTimeout(r, 200));

  const mentionNotifB = await mongoose.model('Notification').findOne({ recipient: userB._id, type: 'MENTION' });
  assert(mentionNotifB !== null, 'MENTION notification created in DB for User B');

  // --- SCENARIO 6: Connection / Follow Request Notification ---
  await axios.post(
    `${API_URL}/users/${userB._id}/connect`,
    {},
    { headers: { Authorization: `Bearer ${userAToken}` } }
  );

  await new Promise((r) => setTimeout(r, 200));

  const followNotifB = await mongoose.model('Notification').findOne({ recipient: userB._id, type: 'FOLLOW' });
  assert(followNotifB !== null, 'FOLLOW / Connection notification created in DB for User B');

  // --- SCENARIO 7: Connection Accepted / reciprocated Notification ---
  await axios.post(
    `${API_URL}/users/${userA._id}/connect`,
    {},
    { headers: { Authorization: `Bearer ${userBToken}` } }
  );

  await new Promise((r) => setTimeout(r, 200));

  const followAccNotifA = await mongoose.model('Notification').findOne({ recipient: userA._id, type: 'FOLLOW' });
  assert(followAccNotifA !== null, 'Reciprocated Connection notification created in DB for User A');

  // --- SCENARIO 8: Direct Message Notification ---
  // Send DM from User A to User B
  await axios.post(
    `${API_URL}/messages/direct/${userB._id}`,
    { text: 'Hello User B direct message!' },
    { headers: { Authorization: `Bearer ${userAToken}` } }
  );

  await new Promise((r) => setTimeout(r, 200));

  const dmNotifB = await mongoose.model('Notification').findOne({ recipient: userB._id, type: { $in: ['NEW_MESSAGE', 'MESSAGE_REQUEST', 'MESSAGE'] } });
  assert(dmNotifB !== null, 'NEW_MESSAGE notification created in DB for User B');

  // --- SCENARIO 9: Message Request Notification ---
  // User C (not connected) sends DM to User B
  await axios.post(
    `${API_URL}/messages/direct/${userB._id}`,
    { text: 'Hello User B from stranger C!' },
    { headers: { Authorization: `Bearer ${userCToken}` } }
  );

  await new Promise((r) => setTimeout(r, 200));

  const msgReqNotifB = await mongoose.model('Notification').findOne({ recipient: userB._id, type: 'MESSAGE_REQUEST' });
  assert(msgReqNotifB !== null, 'MESSAGE_REQUEST notification created in DB for User B when non-connected user sends DM');

  // --- SCENARIO 10: Group Activity & Private Group Privacy ---
  const groupRes = await axios.post(
    `${API_URL}/groups`,
    { name: 'Private Notif Group', type: 'custom_group', privacy: 'private', memberIds: [userB._id] },
    { headers: { Authorization: `Bearer ${userAToken}` } }
  );
  const privateGroup = groupRes.data.group;

  // Post message to group
  await axios.post(
    `${API_URL}/messages/group/${privateGroup._id}`,
    { text: 'Private group secret update' },
    { headers: { Authorization: `Bearer ${userAToken}` } }
  );

  await new Promise((r) => setTimeout(r, 200));

  const groupNotifB = await mongoose.model('Notification').findOne({ recipient: userB._id, type: 'GROUP_POST' });
  assert(groupNotifB !== null, 'GROUP_POST notification created for group member User B');

  const groupNotifC = await mongoose.model('Notification').findOne({ recipient: userC._id, type: 'GROUP_POST' });
  assert(groupNotifC === null, 'Private group notification is NOT sent to non-member User C');

  // --- SCENARIO 11: Discussion Notification ---
  await createAppNotification({
    recipient: userB._id,
    sender: userA._id,
    type: 'DISCUSSION_REPLY',
    title: 'New Discussion Answer',
    content: 'User A answered your question',
    link: '/qa/disc123'
  });

  const discNotifB = await mongoose.model('Notification').findOne({ recipient: userB._id, type: 'DISCUSSION_REPLY' });
  assert(discNotifB !== null, 'DISCUSSION_REPLY notification created in DB for User B');

  // --- SCENARIO 12: Call Notification ---
  await createAppNotification({
    recipient: userB._id,
    sender: userA._id,
    type: 'INCOMING_CALL',
    title: 'Incoming Call',
    content: 'NotifUserA is calling you...',
    link: '/call/room123'
  });

  const callNotifB = await mongoose.model('Notification').findOne({ recipient: userB._id, type: 'INCOMING_CALL' });
  assert(callNotifB !== null, 'INCOMING_CALL notification created in DB for User B');

  // --- SCENARIO 13: Mark Single Read (200 Success) ---
  const notifToMark = await mongoose.model('Notification').findOne({ recipient: userB._id, isRead: false });
  const readRes = await axios.put(
    `${API_URL}/notifications/${notifToMark._id}/read`,
    {},
    { headers: { Authorization: `Bearer ${userBToken}` } }
  );

  assert(readRes.status === 200, 'Mark single notification read returned status 200');
  assert(readRes.data.notification.isRead === true, 'Notification isRead set to true');
  assert(readRes.data.notification.readAt !== null, 'Notification readAt timestamp populated');

  // --- SCENARIO 14: Mark Single Read Security Check (403 Forbidden) ---
  try {
    await axios.put(
      `${API_URL}/notifications/${notifToMark._id}/read`,
      {},
      { headers: { Authorization: `Bearer ${userCToken}` } }
    );
    assert(false, 'Should have failed with 403 Forbidden when User C tries to mark User B notif as read');
  } catch (err) {
    assert(err.response && err.response.status === 403, 'Enforced 403 Forbidden when non-recipient User C attempts to mark notification read');
  }

  // --- SCENARIO 15: Delete Notification Security Check (403 & 200) ---
  try {
    await axios.delete(
      `${API_URL}/notifications/${notifToMark._id}`,
      { headers: { Authorization: `Bearer ${userCToken}` } }
    );
    assert(false, 'Should have failed with 403 Forbidden when User C tries to delete User B notif');
  } catch (err) {
    assert(err.response && err.response.status === 403, 'Enforced 403 Forbidden when non-recipient User C attempts to delete notification');
  }

  const delRes = await axios.delete(
    `${API_URL}/notifications/${notifToMark._id}`,
    { headers: { Authorization: `Bearer ${userBToken}` } }
  );
  assert(delRes.status === 200, 'Recipient User B successfully dismissed notification (200 OK)');

  // --- SCENARIO 16: Mark All Read & Socket Realtime Unread Reset ---
  unreadCountsB = [];
  const markAllRes = await axios.put(
    `${API_URL}/notifications/mark-read`,
    {},
    { headers: { Authorization: `Bearer ${userBToken}` } }
  );

  assert(markAllRes.status === 200, 'Mark all notifications read returned status 200');
  assert(markAllRes.data.unreadCount === 0, 'Mark all read returned unreadCount = 0');

  const unreadDocsB = await mongoose.model('Notification').find({ recipient: userB._id, isRead: false });
  assert(unreadDocsB.length === 0, 'All notifications for User B in DB are now marked read');

  // --- SCENARIO 17: Authoritative Unread Count API ---
  const unreadCountRes = await axios.get(
    `${API_URL}/notifications/unread-count`,
    { headers: { Authorization: `Bearer ${userBToken}` } }
  );
  assert(unreadCountRes.data.unreadCount === 0, 'GET /api/notifications/unread-count returns 0 for User B');

  // --- SCENARIO 18: Reconnect Persistence ---
  // Disconnect socket B
  socketB.disconnect();

  // Trigger new notification for User B while offline
  await createAppNotification({
    recipient: userB._id,
    sender: userA._id,
    type: 'POST_LIKE',
    title: 'Offline Like',
    content: 'User A liked your offline post',
    link: '/post/offline'
  });

  // Fetch notifications via API (simulating reconnect & initial load)
  const fetchRes = await axios.get(
    `${API_URL}/notifications`,
    { headers: { Authorization: `Bearer ${userBToken}` } }
  );
  assert(fetchRes.data.success === true, 'GET /api/notifications succeeded on reconnect');
  assert(fetchRes.data.unreadCount === 1, 'Authoritative unread count is 1 for new persistent notification created while socket offline');
  assert(fetchRes.data.notifications.some(n => n.title === 'Offline Like'), 'Persistent offline notification accurately retrieved');

  // --- SCENARIO 19: Event Key Deduplication ---
  const dedupeKey = `TEST_DEDUPE:${userA._id}:${userB._id}:12345`;
  const notif1 = await createAppNotification({
    recipient: userB._id,
    sender: userA._id,
    type: 'POST_LIKE',
    title: 'Dedupe Test 1',
    content: 'First attempt',
    eventKey: dedupeKey
  });

  const notif2 = await createAppNotification({
    recipient: userB._id,
    sender: userA._id,
    type: 'POST_LIKE',
    title: 'Dedupe Test 2',
    content: 'Second duplicate attempt',
    eventKey: dedupeKey
  });

  assert(notif1 !== null, 'First notification with eventKey created successfully');
  assert(notif2 !== null && notif2._id.toString() === notif1._id.toString(), 'Second notification with identical eventKey returned existing record without duplicating');

  const matchingKeys = await mongoose.model('Notification').find({ eventKey: dedupeKey });
  assert(matchingKeys.length === 1, 'Database contains exactly 1 entry for duplicate eventKey');

  // --- SCENARIO 20: Preference Suppression ---
  // Disable likes in User B's preferences
  await axios.put(
    `${API_URL}/notifications/preferences`,
    { preferences: { likes: false } },
    { headers: { Authorization: `Bearer ${userBToken}` } }
  );

  // User B's preferences checked via GET /preferences
  const prefRes = await axios.get(
    `${API_URL}/notifications/preferences`,
    { headers: { Authorization: `Bearer ${userBToken}` } }
  );
  assert(prefRes.data.preferences.likes === false, 'User B notification preferences updated: likes = false');

  // Trigger a new like notification for User B
  const prefSuppressedNotif = await createAppNotification({
    recipient: userB._id,
    sender: userA._id,
    type: 'POST_LIKE',
    title: 'Should be suppressed',
    content: 'User A liked your post again'
  });

  assert(prefSuppressedNotif === null, 'Notification correctly suppressed based on recipient preference settings');

  console.log('\n===================================================================');
  console.log(`=== ALL ${totalTests} NOTIFICATION SYSTEM TESTS PASSED CLEANLY! ===`);
  console.log('===================================================================\n');

  process.exit(0);
}

runTests().catch((err) => {
  console.error('\n❌ NOTIFICATION TEST SUITE FAILED:', err.message);
  if (err.response) {
    console.error('Response status:', err.response.status);
    console.error('Response data:', err.response.data);
  }
  process.exit(1);
});
