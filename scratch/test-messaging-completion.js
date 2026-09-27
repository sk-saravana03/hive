const path = require('path');
const axios = require(path.resolve(__dirname, '../client/node_modules/axios'));
const mongoose = require(path.resolve(__dirname, '../server/node_modules/mongoose'));
const { io: ioClient } = require(path.resolve(__dirname, '../client/node_modules/socket.io-client'));
const fs = require('fs');

require(path.resolve(__dirname, '../server/models/User'));
require(path.resolve(__dirname, '../server/models/MessageRequest'));
require(path.resolve(__dirname, '../server/models/Message'));

const API_URL = 'http://localhost:5000/api';
const SOCKET_URL = 'http://localhost:5000';
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/hive_college_db';

let userAToken, userBToken, userCToken;
let userA, userB, userC;
let testGroup, privateGroup;

async function runTests() {
  console.log('--- STARTING HIVE PHASE 5 EMPIRICAL VERIFICATION SUITE ---');

  // Connect DB
  await mongoose.connect(MONGO_URI);
  console.log('✓ Connected to MongoDB');

  // 1. Authenticate / Setup 3 test users (User A, User B, User C)
  const timestamp = Date.now();

  const resA = await axios.post(`${API_URL}/auth/register`, {
    firstName: 'UserA',
    lastName: `P5_${timestamp}`,
    email: `usera_${timestamp}@psgcas.ac.in`,
    phoneNumber: '9876543210',
    password: 'password123',
    role: 'student',
    department: 'Computer Science'
  });
  userAToken = resA.data.token;
  userA = resA.data.user;

  const resB = await axios.post(`${API_URL}/auth/register`, {
    firstName: 'UserB',
    lastName: `P5_${timestamp}`,
    email: `userb_${timestamp}@psgcas.ac.in`,
    phoneNumber: '9876543211',
    password: 'password123',
    role: 'student',
    department: 'Computer Science'
  });
  userBToken = resB.data.token;
  userB = resB.data.user;

  const resC = await axios.post(`${API_URL}/auth/register`, {
    firstName: 'UserC',
    lastName: `P5_${timestamp}`,
    email: `userc_${timestamp}@psgcas.ac.in`,
    phoneNumber: '9876543212',
    password: 'password123',
    role: 'student',
    department: 'Physics'
  });
  userCToken = resC.data.token;
  userC = resC.data.user;

  console.log('✓ Auth Setup Complete: User A, User B, User C created & authenticated.');

  const clientA = axios.create({ baseURL: API_URL, headers: { Authorization: `Bearer ${userAToken}` } });
  const clientB = axios.create({ baseURL: API_URL, headers: { Authorization: `Bearer ${userBToken}` } });
  const clientC = axios.create({ baseURL: API_URL, headers: { Authorization: `Bearer ${userCToken}` } });

  // Setup a test public group with User A & User B, and a private group with ONLY User A & User B (User C excluded)
  const groupRes = await clientA.post('/groups', {
    name: `Public Group ${timestamp}`,
    description: 'Public test group',
    privacy: 'public'
  });
  testGroup = groupRes.data.group || groupRes.data;

  // User B joins public group
  await clientB.post(`/groups/${testGroup._id}/join`);

  const privGroupRes = await clientA.post('/groups', {
    name: `Secret Group ${timestamp}`,
    description: 'Private test group',
    privacy: 'private'
  });
  privateGroup = privGroupRes.data.group || privGroupRes.data;
  await clientA.post(`/groups/${privateGroup._id}/members`, { userIds: [userB._id] });

  console.log('✓ Groups Setup Complete: Public & Private Groups created.');

  // ==========================================
  // TEST 1: REPLIES & CROSS-CONVERSATION GUARD
  // ==========================================
  console.log('\n--- TEST 1: REPLIES & CROSS-CONVERSATION GUARD ---');

  // Create parent message in public group by A
  const parentMsgRes = await clientA.post(`/messages/group/${testGroup._id}`, {
    text: 'Parent message in public group'
  });
  const parentMsg = parentMsgRes.data.message;
  console.log(`✓ Parent message created: ID ${parentMsg._id}`);

  // Create valid reply in same group by B
  const validReplyRes = await clientB.post(`/messages/group/${testGroup._id}`, {
    text: 'Replying to parent message',
    replyTo: parentMsg._id
  });
  const validReply = validReplyRes.data.message;
  const replyMsgId = validReply.replyTo ? (validReply.replyTo.messageId || validReply.replyTo._id || validReply.replyTo).toString() : null;
  if (!replyMsgId || replyMsgId !== parentMsg._id.toString()) {
    throw new Error('FAILED: Parent reply reference not stored correctly!');
  }
  console.log('✓ Parent-reply relationship stored in DB & returned correctly');

  // Attempt cross-conversation reply (User B tries to use parentMsg._id as replyTo in a DM with User C)
  let crossConvError = null;
  try {
    await clientB.post(`/messages/direct/${userC._id}`, {
      text: 'Sneaky cross conversation reply',
      replyTo: parentMsg._id
    });
  } catch (err) {
    crossConvError = err.response ? err.response.status : err.message;
  }
  if (crossConvError !== 400) {
    throw new Error(`FAILED: Expected 400 Bad Request for cross-conversation reply, got ${crossConvError}`);
  }
  console.log('✓ Cross-conversation reply rejected with 400 Bad Request as expected');

  // ==========================================
  // TEST 2: DATABASE-BACKED THREADS
  // ==========================================
  console.log('\n--- TEST 2: DATABASE-BACKED THREADS ---');

  // User B creates a thread reply on parentMsg
  const threadReply1Res = await clientB.post(`/messages/${parentMsg._id}/thread`, {
    text: 'First reply inside parent thread'
  });
  const threadReply1 = threadReply1Res.data.message;
  if (threadReply1.parentThreadId !== parentMsg._id) {
    throw new Error('FAILED: parentThreadId mismatch on thread reply!');
  }

  // User A posts second thread reply
  await clientA.post(`/messages/${parentMsg._id}/thread`, {
    text: 'Second reply inside parent thread'
  });

  // Fetch thread replies via GET /api/messages/:id/thread
  const getThreadRes = await clientA.get(`/messages/${parentMsg._id}/thread`);
  if (!getThreadRes.data.success || getThreadRes.data.replies.length !== 2) {
    throw new Error(`FAILED: Expected 2 thread replies, got ${getThreadRes.data.replies ? getThreadRes.data.replies.length : 0}`);
  }
  if (getThreadRes.data.parentMessage.threadCount !== 2) {
    throw new Error(`FAILED: Parent message threadCount expected 2, got ${getThreadRes.data.parentMessage.threadCount}`);
  }
  console.log('✓ Thread created, replies stored, parent threadCount updated, and GET /thread verified');

  // ==========================================
  // TEST 3: MENTIONS & PRIVATE GROUP PRIVACY
  // ==========================================
  console.log('\n--- TEST 3: MENTIONS & PRIVATE GROUP PRIVACY ---');

  const userBHandle = userB.email.split('@')[0];
  const userCHandle = userC.email.split('@')[0];

  // User A mentions User B in public group
  await clientA.post(`/messages/group/${testGroup._id}`, {
    text: `Hey @${userBHandle} check this out!`
  });

  await new Promise(r => setTimeout(r, 300));

  // Check User B notifications
  const notifBRes = await clientB.get('/notifications');
  const mentionNotifB = (notifBRes.data.notifications || []).find(n => n.type === 'MENTION');
  if (!mentionNotifB) {
    throw new Error('FAILED: User B did not receive MENTION notification in public group!');
  }
  console.log('✓ Public group mention delivered & stored in DB for User B');

  // User A mentions User C (NON-MEMBER) inside PRIVATE GROUP
  await clientA.post(`/messages/group/${privateGroup._id}`, {
    text: `Secret chat mention @${userCHandle} you should not see this!`
  });

  await new Promise(r => setTimeout(r, 300));

  // Check User C notifications (must NOT contain mention from private group)
  const notifCRes = await clientC.get('/notifications');
  const mentionNotifC = (notifCRes.data.notifications || []).find(n => n.content && n.content.includes('Secret chat mention'));
  if (mentionNotifC) {
    throw new Error('FAILED SECURITY: Non-member User C received mention notification for private group message!');
  }
  console.log('✓ Private group mention correctly suppressed for non-member User C');

  // ==========================================
  // TEST 4: ATTACHMENTS PIPELINE
  // ==========================================
  console.log('\n--- TEST 4: ATTACHMENTS PIPELINE ---');

  const uploadRes = await clientA.post('/media/upload', {
    originalName: 'dummy_test_attachment.pdf',
    mimeType: 'application/pdf',
    mediaType: 'document',
    dataUrl: 'data:application/pdf;base64,JVBERi0xLjQKJTIwb2JqCjw8Ci9UeXBlIC9DYXRhbG9nCi9QYWdlcyAyIDAgUgo+PgplbmRvYmoK',
    purpose: 'chat_attachment'
  });

  const fileUrl = uploadRes.data.url;
  if (!fileUrl) {
    throw new Error('FAILED: Media upload did not return a valid URL!');
  }
  console.log(`✓ Media uploaded successfully: ${fileUrl.substring(0, 40)}...`);

  // Send DM from User A to User B with attachment
  const attachMsgRes = await clientA.post(`/messages/direct/${userB._id}`, {
    text: 'Here is the project document',
    attachments: [{
      url: fileUrl,
      filename: 'dummy_test_attachment.pdf',
      mimeType: 'application/pdf',
      size: 1024
    }]
  });
  const attachMsg = attachMsgRes.data.message;

  if (!attachMsg.attachments || attachMsg.attachments.length === 0 || attachMsg.attachments[0].filename !== 'dummy_test_attachment.pdf') {
    throw new Error('FAILED: Attachment metadata missing or invalid on created message!');
  }

  // User B fetches DM messages to verify attachment persistence
  const getDMBRes = await clientB.get(`/messages/direct/${userA._id}`);
  const retrievedMsg = (getDMBRes.data.messages || []).find(m => m._id === attachMsg._id);
  if (!retrievedMsg || !retrievedMsg.attachments || retrievedMsg.attachments[0].filename !== 'dummy_test_attachment.pdf') {
    throw new Error('FAILED: Attachment not persisted or returned to recipient User B!');
  }
  console.log('✓ Attachments pipeline full end-to-end flow verified');

  // ==========================================
  // TEST 5: DELIVERED & READ STATES
  // ==========================================
  console.log('\n--- TEST 5: DELIVERED & READ STATES ---');

  // Check attachMsg status when sent to userB (should be delivered)
  if (attachMsg.status !== 'delivered' && attachMsg.status !== 'sent') {
    throw new Error(`FAILED: Initial message status unexpected: ${attachMsg.status}`);
  }

  // When User B fetches DM conversation, messages sent to B are marked as read
  const getDMBRes2 = await clientB.get(`/messages/direct/${userA._id}`);
  const readMsg = (getDMBRes2.data.messages || []).find(m => m._id === attachMsg._id);
  if (!readMsg || readMsg.status !== 'read') {
    throw new Error(`FAILED: Message status was not updated to 'read' after recipient fetched conversation! Status: ${readMsg ? readMsg.status : 'null'}`);
  }

  // Re-fetch by User A to verify persistence of read status across page reloads
  const getDMARes = await clientA.get(`/messages/direct/${userB._id}`);
  const readMsgAView = (getDMARes.data.messages || []).find(m => m._id === attachMsg._id);
  if (!readMsgAView || readMsgAView.status !== 'read') {
    throw new Error('FAILED: Read status not persisted across re-fetch!');
  }
  console.log('✓ Delivered -> Read state transition and reload persistence verified');

  // ==========================================
  // TEST 6: UNREAD COUNTS
  // ==========================================
  console.log('\n--- TEST 6: UNREAD COUNTS ---');

  // User A sends 2 unread DMs to User B
  await clientA.post(`/messages/direct/${userB._id}`, { text: 'Unread message 1' });
  await clientA.post(`/messages/direct/${userB._id}`, { text: 'Unread message 2' });

  // Get conversations for User B
  const convsBRes = await clientB.get('/messages/conversations');
  const convWithA = (convsBRes.data.conversations || []).find(c => c.user._id === userA._id);
  if (!convWithA || convWithA.unreadCount < 2) {
    throw new Error(`FAILED: Expected unreadCount >= 2 for User B, got ${convWithA ? convWithA.unreadCount : 0}`);
  }
  console.log(`✓ Unread count tracked correctly: ${convWithA.unreadCount}`);

  // User B views messages, clearing unread count
  await clientB.get(`/messages/direct/${userA._id}`);
  const convsBRes2 = await clientB.get('/messages/conversations');
  const convWithA2 = (convsBRes2.data.conversations || []).find(c => c.user._id === userA._id);
  if (convWithA2 && convWithA2.unreadCount !== 0) {
    throw new Error(`FAILED: Unread count did not reset to 0 after viewing! Got ${convWithA2.unreadCount}`);
  }
  console.log('✓ Unread count cleared after reading and persisted across refresh');

  // ==========================================
  // TEST 7: TYPING INDICATORS & ISOLATION
  // ==========================================
  console.log('\n--- TEST 7: TYPING INDICATORS & ISOLATION ---');

  // Connect sockets for User A and User C
  const socketA = ioClient(SOCKET_URL, { auth: { token: userAToken } });
  const socketC = ioClient(SOCKET_URL, { auth: { token: userCToken } });

  await new Promise(resolve => socketA.on('connect', resolve));
  await new Promise(resolve => socketC.on('connect', resolve));

  // User A joins public group room
  socketA.emit('chat:join-room', { roomId: `group:${testGroup._id}` });

  // User C (not in group room) listens for typing
  let userCReceivedTyping = false;
  socketC.on('chat:typing', () => { userCReceivedTyping = true; });

  // User A emits typing event for group
  socketA.emit('chat:typing', { roomId: `group:${testGroup._id}`, isTyping: true });

  await new Promise(resolve => setTimeout(resolve, 300));

  if (userCReceivedTyping) {
    throw new Error('FAILED SECURITY: Non-room participant User C received typing event!');
  }
  socketA.disconnect();
  socketC.disconnect();
  console.log('✓ Typing indicator room isolation verified (unauthorized clients receive no events)');

  // ==========================================
  // TEST 8: MULTI-SOCKET PRESENCE
  // ==========================================
  console.log('\n--- TEST 8: MULTI-SOCKET PRESENCE ---');

  // Connect Socket 1 and Socket 2 for User A
  const socketA1 = ioClient(SOCKET_URL, { auth: { token: userAToken } });
  const socketA2 = ioClient(SOCKET_URL, { auth: { token: userAToken } });

  await new Promise(r => socketA1.on('connect', r));
  await new Promise(r => socketA2.on('connect', r));
  await new Promise(r => setTimeout(r, 200));

  // Check online status in DB for User A
  let dbUserA = await mongoose.model('User').findById(userA._id);
  if (!dbUserA.isOnline) {
    throw new Error('FAILED: User A should be online after connecting sockets!');
  }

  // Disconnect Socket 1 (User A should STAY online because Socket 2 is still connected)
  socketA1.disconnect();
  await new Promise(r => setTimeout(r, 400));
  dbUserA = await mongoose.model('User').findById(userA._id);
  if (!dbUserA.isOnline) {
    throw new Error('FAILED: User A became offline while 1 socket was still active!');
  }
  console.log('✓ Multi-socket presence: User stays online when 1 of 2 sockets disconnects');

  // Disconnect Socket 2 (User A should become offline)
  socketA2.disconnect();
  await new Promise(r => setTimeout(r, 400));
  dbUserA = await mongoose.model('User').findById(userA._id);
  if (dbUserA.isOnline) {
    throw new Error('FAILED: User A did not turn offline after ALL sockets disconnected!');
  }
  console.log('✓ Multi-socket presence: User turns offline when ALL sockets disconnect');

  // ==========================================
  // TEST 9: MESSAGE REQUESTS FLOW
  // ==========================================
  console.log('\n--- TEST 9: MESSAGE REQUESTS FLOW ---');

  // User C sends first message to User B (creates pending MessageRequest)
  const firstDMRes = await clientC.post(`/messages/direct/${userB._id}`, { text: 'Hello User B, can we connect?' });
  const reqObj = firstDMRes.data.messageRequest || firstDMRes.data;

  // Verify MessageRequest stored in DB as pending
  const MessageRequest = mongoose.model('MessageRequest');
  const dbReq = await MessageRequest.findOne({ sender: userC._id, recipient: userB._id });
  if (!dbReq || dbReq.status !== 'pending') {
    throw new Error('FAILED: MessageRequest not created with status pending!');
  }
  console.log('✓ Initial DM created pending MessageRequest in DB');

  // User B accepts request
  const acceptRes = await clientB.post(`/messages/requests/${dbReq._id}/accept`);
  if (!acceptRes.data.success || acceptRes.data.request.status !== 'accepted') {
    throw new Error('FAILED: Accept message request did not set status to accepted!');
  }
  console.log('✓ MessageRequest accept flow verified');

  // Create another request between A and C and test Reject
  const reqACRes = await clientC.post(`/messages/direct/${userA._id}`, { text: 'Hi User A' });
  const dbReqAC = await MessageRequest.findOne({ sender: userC._id, recipient: userA._id });
  await clientA.post(`/messages/requests/${dbReqAC._id}/reject`);
  const rejectedDbReq = await MessageRequest.findById(dbReqAC._id);
  if (rejectedDbReq.status !== 'rejected') {
    throw new Error('FAILED: MessageRequest reject flow did not set status to rejected!');
  }
  console.log('✓ MessageRequest reject flow verified');

  // ==========================================
  // TEST 10: DM SOCKET ROOM SECURITY
  // ==========================================
  console.log('\n--- TEST 10: DM SOCKET ROOM SECURITY ---');

  const socketC_sec = ioClient(SOCKET_URL, { auth: { token: userCToken } });
  await new Promise(r => socketC_sec.on('connect', r));

  const conversationRoomId = `conversation:${[userA._id, userB._id].sort().join('_')}`;

  let socketDenied = false;
  socketC_sec.on('chat:error', (err) => {
    if (err && err.message && err.message.includes('Forbidden')) {
      socketDenied = true;
    }
  });

  // User C attempts to join DM room between User A & User B
  socketC_sec.emit('chat:join-room', { roomId: conversationRoomId });
  await new Promise(r => setTimeout(r, 400));

  if (!socketDenied) {
    throw new Error('FAILED SECURITY: Unauthorized socket (User C) was NOT blocked from joining private DM room!');
  }
  socketC_sec.disconnect();
  console.log('✓ Socket DM security: Non-participant blocked from DM room with 403 Forbidden error');

  // ==========================================
  // TEST 11: PIN AUTHORIZATION
  // ==========================================
  console.log('\n--- TEST 11: PIN AUTHORIZATION ---');

  // User A (member of public group) pins parentMsg
  const pinRes = await clientA.post(`/messages/${parentMsg._id}/pin`, { targetId: testGroup._id });
  if (!pinRes.data.success || !pinRes.data.isPinned) {
    throw new Error('FAILED: Authorized member User A could not pin message!');
  }
  console.log('✓ Pin message success for authorized group member');

  // User C (NON-MEMBER of privateGroup) attempts to pin message in privateGroup
  const privGroupMsgRes = await clientA.post(`/messages/group/${privateGroup._id}`, { text: 'Secret message' });
  const privMsg = privGroupMsgRes.data.message;

  let nonMemberPinError = null;
  try {
    await clientC.post(`/messages/${privMsg._id}/pin`, { targetId: privateGroup._id });
  } catch (err) {
    nonMemberPinError = err.response ? err.response.status : err.message;
  }
  if (nonMemberPinError !== 403) {
    throw new Error(`FAILED SECURITY: Non-member pin attempt expected 403 Forbidden, got ${nonMemberPinError}`);
  }
  console.log('✓ Pin message security: Non-member pin attempt blocked with 403 Forbidden');

  // ==========================================
  // TEST 12: SEARCH PRIVACY
  // ==========================================
  console.log('\n--- TEST 12: SEARCH PRIVACY ---');

  // User C searches for "Secret message" (which is inside privateGroup that User C is NOT a member of)
  const searchCRes = await clientC.get('/messages/search?query=Secret message');
  const foundSecret = (searchCRes.data.messages || []).find(m => m._id === privMsg._id);
  if (foundSecret) {
    throw new Error('FAILED SECURITY: Search exposed private group message to non-member User C!');
  }
  console.log('✓ Search privacy: Private group messages hidden from non-member search results');

  // User A searches for "Secret message" (User A IS a member)
  const searchARes = await clientA.get('/messages/search?query=Secret message');
  const foundSecretA = (searchARes.data.messages || []).find(m => m._id === privMsg._id);
  if (!foundSecretA) {
    throw new Error('FAILED: Search did not return private group message for authorized member User A!');
  }
  console.log('✓ Search privacy: Authorized member can search and find private group messages');

  console.log('\n======================================================');
  console.log('🎉 ALL 12 EMPIRICAL MESSAGING VERIFICATION TESTS PASSED CLEANLY!');
  console.log('======================================================\n');

  await mongoose.disconnect();
  process.exit(0);
}

runTests().catch(async (err) => {
  console.error('\n❌ EMPIRICAL TEST FAILED:', err.response ? (err.response.data || err.response.status) : err);
  await mongoose.disconnect();
  process.exit(1);
});
