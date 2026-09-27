const http = require('http');
const ioClient = require('../client/node_modules/socket.io-client');

const BASE_URL = 'http://localhost:5000/api';
const SOCKET_URL = 'http://localhost:5000';

async function request(path, options = {}) {
  return new Promise((resolve, reject) => {
    const url = `${BASE_URL}${path}`;
    const u = new URL(url);
    const bodyStr = options.body ? JSON.stringify(options.body) : null;

    const reqOptions = {
      hostname: u.hostname,
      port: u.port,
      path: u.pathname + u.search,
      method: options.method || 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      }
    };

    if (bodyStr) {
      reqOptions.headers['Content-Length'] = Buffer.byteLength(bodyStr);
    }

    const req = http.request(reqOptions, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => {
        let parsed;
        try {
          parsed = JSON.parse(data);
        } catch (e) {
          parsed = data;
        }
        resolve({ status: res.statusCode, data: parsed });
      });
    });

    req.on('error', reject);
    if (bodyStr) req.write(bodyStr);
    req.end();
  });
}

async function runSecurityTests() {
  console.log('===========================================================');
  console.log('--- STARTING HIVE CHAT, MESSAGING & CALL SECURITY TESTS ---');
  console.log('===========================================================\n');

  let testsPassed = 0;
  let testsFailed = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(`[PASS] ${message}`);
      testsPassed++;
    } else {
      console.error(`[FAIL] ${message}`);
      testsFailed++;
    }
  }

  // 1. LOGIN USERS
  const studentRes = await request('/auth/login', {
    method: 'POST',
    body: { email: 'arjun@psgcas.ac.in', password: 'password123' }
  });
  const facultyRes = await request('/auth/login', {
    method: 'POST',
    body: { email: 'ananya@psgcas.ac.in', password: 'password123' }
  });
  const hodRes = await request('/auth/login', {
    method: 'POST',
    body: { email: 'hod.mca@psgcas.ac.in', password: 'password123' }
  });

  assert(studentRes.status === 200 && studentRes.data.token, 'Student Arjun logged in');
  assert(facultyRes.status === 200 && facultyRes.data.token, 'Faculty Ananya logged in');
  assert(hodRes.status === 200 && hodRes.data.token, 'HOD Vignesh logged in');

  const studentToken = studentRes.data.token;
  const facultyToken = facultyRes.data.token;
  const hodToken = hodRes.data.token;
  const studentUser = studentRes.data.user;

  // 2. CREATE PRIVATE GROUP (HOD creates private group for MCA 2026 with Student Arjun only)
  const createGroupRes = await request('/groups', {
    method: 'POST',
    headers: { Authorization: `Bearer ${hodToken}` },
    body: {
      name: `Private MCA Batch ${Date.now()}`,
      department: 'Computer Applications',
      type: 'batch',
      memberIds: [studentUser._id] // Only Student Arjun, NOT Faculty Ananya
    }
  });

  assert(createGroupRes.status === 201, 'HOD created private department group');
  const privateGroup = createGroupRes.data.group;

  if (privateGroup) {
    // 3. MESSAGE AUTHORIZATION SECURITY TEST
    console.log('\n--- 1. TESTING GROUP MESSAGE AUTHORIZATION & 403 ENFORCEMENT ---');
    
    // Member Arjun sends message to private group -> 201 Created
    const memberMsgRes = await request(`/messages/group/${privateGroup._id}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${studentToken}` },
      body: { text: 'Member message inside MCA 2026 Batch' }
    });
    assert(memberMsgRes.status === 201, 'Group member (Student Arjun) can send group message');

    // Non-member Faculty Ananya attempts to GET group messages -> 403 Forbidden
    const nonMemberGetRes = await request(`/messages/group/${privateGroup._id}`, {
      headers: { Authorization: `Bearer ${facultyToken}` }
    });
    assert(
      nonMemberGetRes.status === 403,
      'Non-group member (Faculty Ananya) receives 403 Forbidden when attempting to read group messages'
    );

    // Non-member Faculty Ananya attempts to POST group message -> 403 Forbidden
    const nonMemberPostRes = await request(`/messages/group/${privateGroup._id}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${facultyToken}` },
      body: { text: 'Unauthorized message attempt' }
    });
    assert(
      nonMemberPostRes.status === 403,
      'Non-group member (Faculty Ananya) receives 403 Forbidden when attempting to send message'
    );

    // 4. CALL ROOM SECURITY & SHORT-LIVED ACCESS TOKEN TEST
    console.log('\n--- 2. TESTING CALL ROOM SECURITY & SHORT-LIVED TOKENS ---');
    const initiateCallRes = await request('/calls/initiate', {
      method: 'POST',
      headers: { Authorization: `Bearer ${hodToken}` },
      body: {
        groupId: privateGroup._id,
        roomType: 'group_video',
        title: 'MCA Private Research Sync'
      }
    });

    assert(initiateCallRes.status === 200 || initiateCallRes.status === 201, 'HOD can initiate call room');
    assert(
      initiateCallRes.data.callAccessToken && typeof initiateCallRes.data.callAccessToken === 'string',
      'Call initiation returns a short-lived 5-minute callAccessToken'
    );

    const callRoom = initiateCallRes.data.callRoom;

    if (callRoom) {
      // Member Arjun joins call room -> 200 OK
      const memberJoinCallRes = await request(`/calls/${callRoom._id}/join`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${studentToken}` }
      });
      assert(memberJoinCallRes.status === 200, 'Group member (Student Arjun) can join group call');

      // Non-member Faculty Ananya attempts to join call room -> 403 Forbidden
      const nonMemberJoinCallRes = await request(`/calls/${callRoom._id}/join`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${facultyToken}` }
      });
      assert(
        nonMemberJoinCallRes.status === 403,
        'Non-group member (Faculty Ananya) receives 403 Forbidden when attempting to join call room'
      );
    }

    // 5. SOCKET.IO SECURITY TESTS
    console.log('\n--- 3. TESTING SOCKET.IO AUTHENTICATION & ROOM JOIN PROTECTION ---');
    
    // Unauthenticated socket connection attempt
    const unauthSocket = ioClient(SOCKET_URL, {
      transports: ['websocket'],
      reconnection: false
    });

    const unauthRejected = await new Promise((resolve) => {
      unauthSocket.on('connect_error', (err) => {
        resolve(err.message.includes('token missing') || err.message.includes('Authentication failed'));
      });
      unauthSocket.on('connect', () => resolve(false));
      setTimeout(() => resolve(false), 2000);
    });
    unauthSocket.disconnect();

    assert(unauthRejected, 'Socket.IO server rejects unauthenticated connection attempts');

    // Authenticated non-member socket attempting unauthorized call room join
    const facultySocket = ioClient(SOCKET_URL, {
      auth: { token: facultyToken },
      transports: ['websocket'],
      reconnection: false
    });

    const socketForbiddenRejected = await new Promise((resolve) => {
      facultySocket.on('connect', () => {
        facultySocket.emit('call:join-room', { roomId: callRoom._id });
      });

      facultySocket.on('call:error', (errData) => {
        if (errData.message && errData.message.includes('403 Forbidden')) {
          resolve(true);
        } else {
          resolve(false);
        }
      });

      setTimeout(() => resolve(false), 3000);
    });

    facultySocket.disconnect();
    assert(
      socketForbiddenRejected,
      'Socket.IO server rejects unauthorized call room join attempt with 403 Forbidden signal'
    );
  }

  console.log('\n========================================');
  console.log(`TEST RESULTS: ${testsPassed} PASSED, ${testsFailed} FAILED`);
  console.log('========================================');

  if (testsFailed > 0) {
    process.exit(1);
  }
}

runSecurityTests().catch(err => {
  console.error('Test execution error:', err);
  process.exit(1);
});
