const fs = require('fs');
const http = require('http');

const BASE_URL = 'http://localhost:5000/api';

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

async function runTests() {
  console.log('--- STARTING HIVE ALL-IN-ONE SYSTEM TESTS ---');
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

  // 1. LOGIN TESTS FOR ALL 4 ROLES
  console.log('\n--- 1. TESTING ROLE LOGINS ---');
  const roles = [
    { name: 'Student', email: 'arjun@psgcas.ac.in', password: 'password123' },
    { name: 'Faculty', email: 'ananya@psgcas.ac.in', password: 'password123' },
    { name: 'HOD', email: 'hod.mca@psgcas.ac.in', password: 'password123' },
    { name: 'Management', email: 'management@psgcas.ac.in', password: 'password123' }
  ];

  const tokens = {};
  const users = {};

  for (const r of roles) {
    const res = await request('/auth/login', {
      method: 'POST',
      body: { email: r.email, password: r.password }
    });
    assert(res.status === 200 && res.data.token, `${r.name} login successful (${r.email})`);
    if (res.data.token) {
      tokens[r.name] = res.data.token;
      users[r.name] = res.data.user;
    }
  }

  // 2. MANAGEMENT API RESTRICTIONS
  console.log('\n--- 2. TESTING MANAGEMENT API ROLE RBAC ---');
  
  // Student trying to fetch departments
  const studentDeptRes = await request('/management/departments', {
    headers: { Authorization: `Bearer ${tokens['Student']}` }
  });
  assert(studentDeptRes.status === 403, 'Student access to /management/departments returns 403 Forbidden');

  // Faculty trying to fetch departments
  const facultyDeptRes = await request('/management/departments', {
    headers: { Authorization: `Bearer ${tokens['Faculty']}` }
  });
  assert(facultyDeptRes.status === 403, 'Faculty access to /management/departments returns 403 Forbidden');

  // HOD trying to fetch departments
  const hodDeptRes = await request('/management/departments', {
    headers: { Authorization: `Bearer ${tokens['HOD']}` }
  });
  assert(hodDeptRes.status === 403, 'HOD access to /management/departments returns 403 Forbidden');

  // Management fetching departments
  const mgmtDeptRes = await request('/management/departments', {
    headers: { Authorization: `Bearer ${tokens['Management']}` }
  });
  assert(mgmtDeptRes.status === 200, 'Management access to /management/departments returns 200 OK');

  // Management creating a new Department
  const deptCode = `AI_${Date.now().toString().slice(-4)}`;
  const deptName = `Artificial Intelligence & Robotics ${deptCode}`;
  const createDeptRes = await request('/management/departments', {
    method: 'POST',
    headers: { Authorization: `Bearer ${tokens['Management']}` },
    body: {
      name: deptName,
      code: deptCode,
      description: 'Department of AI and Robotics',
      hodId: users['HOD']._id
    }
  });
  assert(createDeptRes.status === 201 || createDeptRes.status === 200, `Management can create new Department (${deptCode})`);
  if (createDeptRes.status === 201 || createDeptRes.status === 200) {
    users['HOD'].department = deptName;
  }

  // 3. HOD GROUP & DEPARTMENT SCOPING
  console.log('\n--- 3. TESTING HOD GROUP CREATION & SCOPING ---');
  const createGroupRes = await request('/groups', {
    method: 'POST',
    headers: { Authorization: `Bearer ${tokens['HOD']}` },
    body: {
      name: `MCA 2026 Batch ${Date.now()}`,
      type: 'batch',
      department: users['HOD'].department || 'Computer Applications',
      description: 'Official announcements and discussions for MCA 2026 Batch',
      memberIds: [users['Student']._id] // Only student Arjun is added, not Faculty Ananya
    }
  });
  if (createGroupRes.status !== 201) {
    console.log('Group creation error output:', createGroupRes.status, createGroupRes.data);
  }
  assert(createGroupRes.status === 201, 'HOD can create Batch Group in Computer Applications');
  const group = createGroupRes.data.group;

  // 4. GROUP CALL SECURITY & ACCESS CONTROL
  console.log('\n--- 4. TESTING GROUP CALL AUTHORIZATION ---');
  if (group) {
    // HOD (group creator) initializes a call room
    const createCallRes = await request('/calls/initiate', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokens['HOD']}` },
      body: {
        groupId: group._id,
        roomType: 'group_video',
        title: 'MCA 2026 Batch Sync'
      }
    });
    assert(createCallRes.status === 201 || createCallRes.status === 200, 'HOD (group member/creator) can initiate call room');
    const callRoom = createCallRes.data.room || createCallRes.data;

    if (callRoom && callRoom._id) {
      // Student (group member) joins call
      const studentJoinRes = await request(`/calls/${callRoom._id}/join`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokens['Student']}` }
      });
      assert(studentJoinRes.status === 200, 'Group member (Student) can join group call');

      // Faculty (NON-MEMBER of group) attempts to join call
      const nonMemberJoinRes = await request(`/calls/${callRoom._id}/join`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokens['Faculty']}` }
      });
      assert(
        nonMemberJoinRes.status === 403,
        'Non-group member (Faculty) receives 403 Forbidden when trying to join group call'
      );
      assert(
        nonMemberJoinRes.data.message && nonMemberJoinRes.data.message.includes('permission'),
        '403 Error message explicitly specifies lack of group call permission'
      );
    }
  }

  // 5. DIRECT MESSAGING TESTING
  console.log('\n--- 5. TESTING ADVANCED CHAT & MESSAGING ---');
  const sendMsgRes = await request(`/messages/direct/${users['Faculty']._id}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${tokens['Student']}` },
    body: {
      text: 'Good morning Professor Ananya, submitting project details.'
    }
  });
  assert(sendMsgRes.status === 201 || sendMsgRes.status === 200, 'Student can send Direct Message to Faculty');

  console.log('\n========================================');
  console.log(`TEST RESULTS: ${testsPassed} PASSED, ${testsFailed} FAILED`);
  console.log('========================================');

  if (testsFailed > 0) {
    process.exit(1);
  }
}

runTests().catch(err => {
  console.error('Test execution error:', err);
  process.exit(1);
});
