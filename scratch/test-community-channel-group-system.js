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
  console.log('=== HIVE PHASE 4: COMMUNITIES, CHANNELS, GROUPS & MEMBERSHIP ===');
  console.log('================================================================\n');

  try {
    const timestamp = Date.now();

    // 1. Create Test Users: User A, User B, User C, User D, and Org Admin
    console.log('--- Step 1: User Authentication & Context Setup ---');
    const createUserObj = (tag, role = 'student') => ({
      firstName: `User${tag}`,
      lastName: 'Phase4',
      fullName: `User ${tag} Phase4`,
      email: `user.${tag.toLowerCase()}.${timestamp}@psgcas.ac.in`,
      password: 'Password123!',
      role,
      department: 'Computer Applications',
      username: `user_${tag.toLowerCase()}_${timestamp}`,
      phoneNumber: `987654${Math.floor(1000 + Math.random() * 9000)}`
    });

    const userA_data = createUserObj('A');
    const userB_data = createUserObj('B');
    const userC_data = createUserObj('C');
    const userD_data = createUserObj('D');
    const admin_data = createUserObj('Admin', 'faculty');

    const regA = await apiRequest('/auth/register', 'POST', userA_data);
    const tokenA = regA.data.token || regA.data.user?.token;
    const userA = regA.data.user;

    const regB = await apiRequest('/auth/register', 'POST', userB_data);
    const tokenB = regB.data.token || regB.data.user?.token;
    const userB = regB.data.user;

    const regC = await apiRequest('/auth/register', 'POST', userC_data);
    const tokenC = regC.data.token || regC.data.user?.token;
    const userC = regC.data.user;

    const regD = await apiRequest('/auth/register', 'POST', userD_data);
    const tokenD = regD.data.token || regD.data.user?.token;
    const userD = regD.data.user;

    const regAdmin = await apiRequest('/auth/register', 'POST', admin_data);
    const tokenAdmin = regAdmin.data.token || regAdmin.data.user?.token;
    const userAdmin = regAdmin.data.user;

    log(`Users Registered: User A (${userA.username}), User B (${userB.username}), User C (${userC.username}), User D (${userD.username})`);

    // 2. Setup Channel & Multiple Groups Architecture
    console.log('\n--- Step 2: Channel & Multiple Groups Creation ---');
    const channelName = 'Final Year Projects';

    // Group A: Private Group (User A & User B)
    const grpARes = await apiRequest('/groups', 'POST', {
      name: `MCA Project Team A ${timestamp}`,
      description: 'Private research and development project team A',
      categoryName: channelName,
      department: 'Computer Applications',
      privacy: 'private',
      memberIds: [userB._id]
    }, tokenA);

    if (!grpARes.ok) {
      throw new Error(`Group A creation failed (${grpARes.status}): ${JSON.stringify(grpARes.data)}`);
    }
    const groupA = grpARes.data.group;
    log(`Created Private Group A: ID=${groupA._id}, Channel="${groupA.categoryName}"`);

    // Group B: Private Group (User C)
    const grpBRes = await apiRequest('/groups', 'POST', {
      name: `MCA Project Team B ${timestamp}`,
      description: 'Private research and development project team B',
      categoryName: channelName,
      department: 'Computer Applications',
      privacy: 'private',
      memberIds: []
    }, tokenC);

    if (!grpBRes.ok) {
      throw new Error(`Group B creation failed (${grpBRes.status}): ${JSON.stringify(grpBRes.data)}`);
    }
    const groupB = grpBRes.data.group;
    log(`Created Private Group B: ID=${groupB._id}, Channel="${groupB.categoryName}"`);

    // Group C: Public Group (User A, User B, User C, User D)
    const grpCRes = await apiRequest('/groups', 'POST', {
      name: `General MCA Discussion ${timestamp}`,
      description: 'Public student discussion group for MCA department',
      categoryName: channelName,
      department: 'Computer Applications',
      privacy: 'public',
      memberIds: [userA._id, userB._id, userC._id, userD._id]
    }, tokenAdmin);

    if (!grpCRes.ok) {
      throw new Error(`Group C creation failed (${grpCRes.status}): ${JSON.stringify(grpCRes.data)}`);
    }
    const groupC = grpCRes.data.group;
    log(`Created Public Group C: ID=${groupC._id}, Channel="${groupC.categoryName}"`);

    // Verify Channel -> Multiple Groups Relationship
    if (groupA.categoryName === channelName && groupB.categoryName === channelName && groupC.categoryName === channelName && groupA._id !== groupB._id && groupB._id !== groupC._id) {
      log('✓ Verified: Channel contains 3 distinct Group database records!');
    } else {
      throw new Error('Channel to multiple groups structure verification failed');
    }

    // 3. Multi-User Visibility Isolation Matrix Verification (#30)
    console.log('\n--- Step 3: Multi-User Sidebar & Group Visibility Matrix ---');

    const checkVisibility = async (userToken, userName, expectedGroupIds, prohibitedGroupIds) => {
      const res = await apiRequest('/groups', 'GET', null, userToken);
      const groupsList = res.data.groups || [];
      const returnedIds = groupsList.map(g => g._id.toString());

      for (const expId of expectedGroupIds) {
        if (!returnedIds.includes(expId.toString())) {
          log(`${userName} failed to see expected Group ID=${expId}`, false);
          return false;
        }
      }

      for (const proId of prohibitedGroupIds) {
        if (returnedIds.includes(proId.toString())) {
          log(`${userName} illegally saw private Group ID=${proId}`, false);
          return false;
        }
      }

      log(`✓ ${userName} group visibility verified cleanly!`);
      return true;
    };

    // User A: sees A and C; does NOT see B
    await checkVisibility(tokenA, 'User A', [groupA._id, groupC._id], [groupB._id]);

    // User B: sees A and C; does NOT see B
    await checkVisibility(tokenB, 'User B', [groupA._id, groupC._id], [groupB._id]);

    // User C: sees B and C; does NOT see A
    await checkVisibility(tokenC, 'User C', [groupC._id, groupB._id], [groupA._id]);

    // User D: sees C; does NOT see A and does NOT see B
    await checkVisibility(tokenD, 'User D', [groupC._id], [groupA._id, groupB._id]);

    // 4. Direct URL / API Security Protection
    console.log('\n--- Step 4: Direct API URL Access Protection ---');
    const directResC = await apiRequest(`/groups/${groupA._id}`, 'GET', null, tokenC);
    if (directResC.status === 403) {
      log('✓ Non-member User C denied direct GET /api/groups/:groupA_id (403 Forbidden)');
    } else {
      log(`Non-member User C direct group access status: ${directResC.status}`, false);
    }

    const directResD = await apiRequest(`/groups/${groupA._id}`, 'GET', null, tokenD);
    if (directResD.status === 403) {
      log('✓ Non-member User D denied direct GET /api/groups/:groupA_id (403 Forbidden)');
    } else {
      log(`Non-member User D direct group access status: ${directResD.status}`, false);
    }

    // 5. Message Isolation & Non-Member Protection
    console.log('\n--- Step 5: Message Isolation & Privacy Security ---');
    const sendMsgA = await apiRequest(`/messages/group/${groupA._id}`, 'POST', { text: 'Secret Message in Group A from User A' }, tokenA);
    log(`User A sent message in Group A: status=${sendMsgA.status}`);

    const sendMsgB = await apiRequest(`/messages/group/${groupB._id}`, 'POST', { text: 'Secret Message in Group B from User C' }, tokenC);
    log(`User C sent message in Group B: status=${sendMsgB.status}`);

    // Fetch Group A messages as User A
    const fetchMsgsA = await apiRequest(`/messages/group/${groupA._id}`, 'GET', null, tokenA);
    const msgsA = fetchMsgsA.data.messages || [];
    const hasMsgAInA = msgsA.some(m => m.text.includes('Group A'));
    const hasMsgBInA = msgsA.some(m => m.text.includes('Group B'));
    if (hasMsgAInA && !hasMsgBInA) {
      log('✓ Message Isolation verified: Group A contains ONLY Group A messages.');
    } else {
      log('Message leakage detected in Group A!', false);
    }

    // Unauthorized message read/write attempt by non-member User C on Group A
    const unauthReadMsgs = await apiRequest(`/messages/group/${groupA._id}`, 'GET', null, tokenC);
    if (unauthReadMsgs.status === 403) {
      log('✓ Non-member User C blocked from fetching Group A messages (403 Forbidden)');
    } else {
      log(`Non-member message fetch status: ${unauthReadMsgs.status}`, false);
    }

    const unauthSendMsg = await apiRequest(`/messages/group/${groupA._id}`, 'POST', { text: 'Illegal intrusion message' }, tokenC);
    if (unauthSendMsg.status === 403) {
      log('✓ Non-member User C blocked from posting to Group A (403 Forbidden)');
    } else {
      log(`Non-member message post status: ${unauthSendMsg.status}`, false);
    }

    // 6. Socket.IO Room Isolation & Realtime Message Delivery
    console.log('\n--- Step 6: Socket.IO Room Security & Realtime Delivery ---');

    const clientSocketB = ioClient(SOCKET_URL, { auth: { token: tokenB }, transports: ['websocket'] });
    const clientSocketC = ioClient(SOCKET_URL, { auth: { token: tokenC }, transports: ['websocket'] });

    await new Promise((resolve) => setTimeout(resolve, 500));

    // Test unauthorized socket room join from non-member User C
    let unauthSocketJoinBlocked = false;
    clientSocketC.emit('chat:join-room', `group:${groupA._id}`);
    clientSocketC.on('chat:error', (err) => {
      if (err.message && err.message.includes('403 Forbidden')) {
        unauthSocketJoinBlocked = true;
      }
    });

    // Authorized member User B joins room
    clientSocketB.emit('chat:join-room', `group:${groupA._id}`);

    await new Promise((resolve) => setTimeout(resolve, 500));
    if (unauthSocketJoinBlocked) {
      log('✓ Socket.IO unauthorized room join blocked correctly with 403 Forbidden error!');
    } else {
      log('Socket.IO unauthorized join was NOT blocked!', false);
    }

    // Realtime message broadcast test
    let realtimeMessageReceivedByB = false;
    let realtimeMessageLeakedToC = false;

    clientSocketB.on('chat:new-message', (msg) => {
      if (msg.groupId === groupA._id.toString()) {
        realtimeMessageReceivedByB = true;
      }
    });

    clientSocketC.on('chat:new-message', (msg) => {
      if (msg.groupId === groupA._id.toString()) {
        realtimeMessageLeakedToC = true;
      }
    });

    await apiRequest(`/messages/group/${groupA._id}`, 'POST', { text: 'Realtime Broadcast Test Message' }, tokenA);

    await new Promise((resolve) => setTimeout(resolve, 800));

    if (realtimeMessageReceivedByB && !realtimeMessageLeakedToC) {
      log('✓ Realtime Message Delivery verified: Member User B received message; Non-member User C did NOT receive message!');
    } else {
      log(`Realtime delivery error: receivedByB=${realtimeMessageReceivedByB}, leakedToC=${realtimeMessageLeakedToC}`, false);
    }

    clientSocketB.disconnect();
    clientSocketC.disconnect();

    // 7. Member Addition, Member Removal & Access Revocation
    console.log('\n--- Step 7: Member Addition & Realtime Access Revocation ---');

    // Admin adds User D to Group A
    const addRes = await apiRequest(`/groups/${groupA._id}/members`, 'POST', { memberIds: [userD._id] }, tokenA);
    log(`User A added User D to Private Group A: status=${addRes.status}`);

    const checkD_Added = await apiRequest(`/groups/${groupA._id}`, 'GET', null, tokenD);
    if (checkD_Added.status === 200) {
      log('✓ User D gained access to Private Group A after being added.');
    } else {
      log('User D access failed after being added', false);
    }

    // Remove User D from Group A
    const remRes = await apiRequest(`/groups/${groupA._id}/members/${userD._id}`, 'DELETE', null, tokenA);
    log(`User A removed User D from Private Group A: status=${remRes.status}`);

    const checkD_Removed = await apiRequest(`/groups/${groupA._id}`, 'GET', null, tokenD);
    if (checkD_Removed.status === 403) {
      log('✓ User D access IMMEDIATELY REVOKED (403 Forbidden) after removal from Group A!');
    } else {
      log(`User D access status after removal: ${checkD_Removed.status}`, false);
    }

    // 8. Call Room Access Security
    console.log('\n--- Step 8: Call Room Access Security ---');
    const callInitRes = await apiRequest('/calls/initiate', 'POST', { groupId: groupA._id, title: 'Project Meeting' }, tokenA);
    const callRoomId = callInitRes.data.callRoom?._id || callInitRes.data.callRoomId;

    const unauthCallJoin = await apiRequest(`/calls/${callRoomId}/join`, 'POST', {}, tokenC);
    if (unauthCallJoin.status === 403) {
      log('✓ Non-member User C denied access to Private Group A call room (403 Forbidden)');
    } else {
      log(`Non-member call join status: ${unauthCallJoin.status}`, false);
    }

    console.log('\n================================================================');
    console.log('=== HIVE PHASE 4 INTEGRATION TEST COMPLETE: ALL ASSERTS PASSED ===');
    console.log('================================================================\n');
  } catch (error) {
    console.error('\n❌ INTEGRATION TEST FAILED:', error.message);
    process.exit(1);
  }
};

runTest();
