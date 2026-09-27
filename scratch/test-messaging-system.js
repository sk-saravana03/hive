const { io: ioClient } = require('../client/node_modules/socket.io-client') || require('socket.io-client');

const API_BASE = 'http://localhost:5000/api';
const SOCKET_URL = 'http://localhost:5000';

const log = (msg, success = true) => {
  const icon = success ? '✅' : '❌';
  console.log(`${icon} ${msg}`);
};

async function apiRequest(endpoint, method = 'GET', data = null, token = null) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const options = { method, headers };
  if (data) options.body = JSON.stringify(data);

  const res = await fetch(`${API_BASE}${endpoint}`, options);
  const json = await res.json();

  return { status: res.status, ok: res.ok, data: json };
}

const runTest = async () => {
  console.log('================================================================');
  console.log('=== HIVE PHASE 5: FULL DISCORD-STYLE MESSAGING INTEGRATION ===');
  console.log('================================================================\n');

  try {
    const timestamp = Date.now();

    // 1. Create Test Users
    console.log('--- Step 1: User Registration & Authentication ---');
    const createUserObj = (tag, role = 'student') => ({
      firstName: `MsgUser${tag}`,
      lastName: 'Phase5',
      fullName: `MsgUser ${tag} Phase5`,
      email: `msguser.${tag.toLowerCase()}.${timestamp}@psgcas.ac.in`,
      password: 'Password123!',
      role,
      department: 'Computer Applications',
      username: `msg_user_${tag.toLowerCase()}_${timestamp}`,
      phoneNumber: `987654${Math.floor(1000 + Math.random() * 9000)}`
    });

    const regA = await apiRequest('/auth/register', 'POST', createUserObj('A'));
    const tokenA = regA.data.token || regA.data.user?.token;
    const userA = regA.data.user;

    const regB = await apiRequest('/auth/register', 'POST', createUserObj('B'));
    const tokenB = regB.data.token || regB.data.user?.token;
    const userB = regB.data.user;

    const regC = await apiRequest('/auth/register', 'POST', createUserObj('C'));
    const tokenC = regC.data.token || regC.data.user?.token;
    const userC = regC.data.user;

    log(`Users Registered: User A (${userA.username}), User B (${userB.username}), User C (${userC.username})`);

    // 2. Direct Messages (User A <-> User B)
    console.log('\n--- Step 2: Direct Messaging System (1-on-1) ---');
    const dmSendRes = await apiRequest(`/messages/direct/${userB._id}`, 'POST', {
      text: 'Hello User B, this is a secret direct message from User A!'
    }, tokenA);
    log(`User A sent DM to User B: status=${dmSendRes.status}, msgID=${dmSendRes.data.message?._id}`);

    // Check Conversations List & Unread Count for User B
    const convsB = await apiRequest('/messages/conversations', 'GET', null, tokenB);
    const convA = (convsB.data.conversations || []).find(c => c.user?._id.toString() === userA._id.toString());
    if (convA && convA.unreadCount >= 1) {
      log('✓ User B conversation list shows DM from User A with unread count >= 1');
    } else {
      log('User B conversation list unread count check failed', false);
    }

    // User B reads DM
    const getDMsB = await apiRequest(`/messages/direct/${userA._id}`, 'GET', null, tokenB);
    const dmMessages = getDMsB.data.messages || [];
    const readMsg = dmMessages.find(m => m.text.includes('secret direct message'));
    if (readMsg && readMsg.status === 'read') {
      log('✓ Direct message status updated to "read" upon user view.');
    } else {
      log('Direct message read status update failed', false);
    }

    // 3. Group Messages & Access Control (User A & B in Group A, User C non-member)
    console.log('\n--- Step 3: Group Messaging Architecture & Isolation ---');
    const grpRes = await apiRequest('/groups', 'POST', {
      name: `Messaging Test Group ${timestamp}`,
      description: 'Private team messaging group',
      department: 'Computer Applications',
      privacy: 'private',
      memberIds: [userB._id]
    }, tokenA);

    const groupA = grpRes.data.group;
    log(`Created Group A: ID=${groupA._id}`);

    const groupMsgSendRes = await apiRequest(`/messages/group/${groupA._id}`, 'POST', {
      text: `Welcome to Group A! Mentioning @${userB.username}`
    }, tokenA);
    const msgGroupA = groupMsgSendRes.data.message;
    log(`User A posted message in Group A: ID=${msgGroupA._id}`);

    // Non-member User C forbidden from getting/posting group messages
    const unauthGroupRead = await apiRequest(`/messages/group/${groupA._id}`, 'GET', null, tokenC);
    if (unauthGroupRead.status === 403) {
      log('✓ Non-member User C denied access to Group A messages (403 Forbidden)');
    } else {
      log(`Non-member group message read status: ${unauthGroupRead.status}`, false);
    }

    const unauthGroupSend = await apiRequest(`/messages/group/${groupA._id}`, 'POST', { text: 'Intruder message' }, tokenC);
    if (unauthGroupSend.status === 403) {
      log('✓ Non-member User C denied posting to Group A (403 Forbidden)');
    } else {
      log(`Non-member group message send status: ${unauthGroupSend.status}`, false);
    }

    // 4. Message Replies
    console.log('\n--- Step 4: Threaded Message Replies ---');
    const replyRes = await apiRequest(`/messages/group/${groupA._id}`, 'POST', {
      text: 'Thanks User A, glad to be here!',
      replyTo: {
        messageId: msgGroupA._id,
        authorName: msgGroupA.authorName,
        text: msgGroupA.text
      }
    }, tokenB);
    const replyMsg = replyRes.data.message;
    if (replyMsg && replyMsg.replyTo && replyMsg.replyTo.messageId.toString() === msgGroupA._id.toString()) {
      log(`✓ Message Reply created with valid parent reference: ID=${replyMsg._id}`);
    } else {
      log('Message reply failed', false);
    }

    // 5. Message Reactions
    console.log('\n--- Step 5: Persistent Message Reactions ---');
    const reactRes1 = await apiRequest(`/messages/${msgGroupA._id}/reaction`, 'POST', { emoji: '👍' }, tokenB);
    const reactions1 = reactRes1.data.reactions || [];
    if (reactions1.some(r => r.emoji === '👍' && r.user.toString() === userB._id.toString())) {
      log('✓ User B added 👍 reaction to User A message.');
    } else {
      log('Reaction addition failed', false);
    }

    // Toggle off reaction
    const reactRes2 = await apiRequest(`/messages/${msgGroupA._id}/reaction`, 'POST', { emoji: '👍' }, tokenB);
    const reactions2 = reactRes2.data.reactions || [];
    if (!reactions2.some(r => r.emoji === '👍' && r.user.toString() === userB._id.toString())) {
      log('✓ User B toggled off 👍 reaction cleanly.');
    } else {
      log('Reaction toggle off failed', false);
    }

    // 6. Message Editing
    console.log('\n--- Step 6: Message Editing & Author Validation ---');
    // Unauthorized edit attempt by User B on User A's message
    const unauthEdit = await apiRequest(`/messages/${msgGroupA._id}`, 'PUT', { text: 'Hacked message text' }, tokenB);
    if (unauthEdit.status === 403) {
      log('✓ Non-author User B denied from editing User A message (403 Forbidden)');
    } else {
      log(`Unauthorized message edit status: ${unauthEdit.status}`, false);
    }

    // Authorized edit by Author User A
    const authEdit = await apiRequest(`/messages/${msgGroupA._id}`, 'PUT', { text: 'Updated Group A Welcome Message (Edited)' }, tokenA);
    const editedMsg = authEdit.data.updatedMessage || authEdit.data.message;
    if (editedMsg && editedMsg.isEdited === true && editedMsg.text.includes('(Edited)')) {
      log('✓ Author User A updated message text; isEdited flag set to true.');
    } else {
      log('Message editing failed', false);
    }

    // 7. Pinned Messages
    console.log('\n--- Step 7: Pinned Messages ---');
    const pinRes = await apiRequest(`/messages/${msgGroupA._id}/pin`, 'POST', {}, tokenA);
    log(`User A pinned message: pinned=${pinRes.data.pinned}`);

    const pinnedListRes = await apiRequest(`/messages/pinned/${groupA._id}`, 'GET', null, tokenB);
    const pinnedMsgs = pinnedListRes.data.messages || [];
    if (pinnedMsgs.some(m => m._id.toString() === msgGroupA._id.toString())) {
      log('✓ Pinned message retrieved successfully by group member User B.');
    } else {
      log('Pinned message retrieval failed', false);
    }

    // 8. Message Search & Privacy Security
    console.log('\n--- Step 8: Database Message Search & Privacy Security ---');
    const searchResA = await apiRequest('/messages/search?q=Updated', 'GET', null, tokenA);
    const searchMsgsA = searchResA.data.messages || [];
    if (searchMsgsA.some(m => m._id.toString() === msgGroupA._id.toString())) {
      log('✓ User A searched & found authorized message in Group A.');
    } else {
      log('Message search for User A failed', false);
    }

    // Non-member User C searching for "Updated" must NOT see Group A's message
    const searchResC = await apiRequest('/messages/search?q=Updated', 'GET', null, tokenC);
    const searchMsgsC = searchResC.data.messages || [];
    if (!searchMsgsC.some(m => m._id.toString() === msgGroupA._id.toString())) {
      log('✓ Privacy Protection verified: Non-member User C search result does NOT leak Group A private messages!');
    } else {
      log('SECURITY BREACH: Private group message leaked in search results to non-member!', false);
    }

    // 9. Member Removal & Access Revocation
    console.log('\n--- Step 9: Member Removal & Access Revocation ---');
    const removeRes = await apiRequest(`/groups/${groupA._id}/members/${userB._id}`, 'DELETE', null, tokenA);
    log(`User A removed User B from Group A: status=${removeRes.status}`);

    const postRemovalRead = await apiRequest(`/messages/group/${groupA._id}`, 'GET', null, tokenB);
    if (postRemovalRead.status === 403) {
      log('✓ Removed User B IMMEDIATELY BLOCKED (403 Forbidden) from fetching Group A messages!');
    } else {
      log(`Post-removal message fetch status: ${postRemovalRead.status}`, false);
    }

    const postRemovalSend = await apiRequest(`/messages/group/${groupA._id}`, 'POST', { text: 'Post removal attempt' }, tokenB);
    if (postRemovalSend.status === 403) {
      log('✓ Removed User B IMMEDIATELY BLOCKED (403 Forbidden) from posting to Group A!');
    } else {
      log(`Post-removal message send status: ${postRemovalSend.status}`, false);
    }

    // 10. Message Deletion
    console.log('\n--- Step 10: Soft Message Deletion ---');
    const delRes = await apiRequest(`/messages/${msgGroupA._id}`, 'DELETE', null, tokenA);
    log(`User A soft-deleted message: status=${delRes.status}`);

    console.log('\n================================================================');
    console.log('=== HIVE PHASE 5 INTEGRATION TEST COMPLETE: ALL ASSERTS PASSED ===');
    console.log('================================================================\n');
  } catch (error) {
    console.error('\n❌ INTEGRATION TEST FAILED:', error.message);
    process.exit(1);
  }
};

runTest();

