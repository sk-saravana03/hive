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

async function runOrganizationSecurityTests() {
  console.log('====================================================');
  console.log('--- STARTING HIVE ORGANIZATION & GROUP SECURITY TESTS ---');
  console.log('====================================================\n');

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

  // 1. LOGINS
  const studentRes = await request('/auth/login', {
    method: 'POST',
    body: { email: 'arjun@psgcas.ac.in', password: 'password123' }
  });
  const hodRes = await request('/auth/login', {
    method: 'POST',
    body: { email: 'hod.mca@psgcas.ac.in', password: 'password123' }
  });
  const mgmtRes = await request('/auth/login', {
    method: 'POST',
    body: { email: 'management@psgcas.ac.in', password: 'password123' }
  });

  assert(studentRes.status === 200 && studentRes.data.token, 'Student login successful');
  assert(hodRes.status === 200 && hodRes.data.token, 'HOD login successful');
  assert(mgmtRes.status === 200 && mgmtRes.data.token, 'Management login successful');

  const studentToken = studentRes.data.token;
  const hodToken = hodRes.data.token;
  const mgmtToken = mgmtRes.data.token;
  const studentUser = studentRes.data.user;

  // 2. FETCH ORGANIZATIONS
  const orgsRes = await request('/organizations', {
    headers: { Authorization: `Bearer ${studentToken}` }
  });
  assert(orgsRes.status === 200 && orgsRes.data.organizations.length > 0, 'Public organizations list fetched successfully');
  const mcaOrg = orgsRes.data.organizations.find(o => o.name === 'Computer Applications Department') || orgsRes.data.organizations[0];

  // 3. BACKEND ENFORCEMENT: STUDENT ATTEMPTING TO CREATE DEPARTMENT GROUP
  console.log('\n--- TESTING DEPARTMENT GROUP CREATION RESTRICTION ---');
  const studentCreateGroupRes = await request('/groups', {
    method: 'POST',
    headers: { Authorization: `Bearer ${studentToken}` },
    body: {
      name: `Illegal Student Group ${Date.now()}`,
      department: 'Computer Applications',
      type: 'batch'
    }
  });

  assert(
    studentCreateGroupRes.status === 403,
    'Student attempting POST /api/groups receives 403 Forbidden'
  );
  assert(
    studentCreateGroupRes.data.message && studentCreateGroupRes.data.message.includes('permission to create groups'),
    '403 Error message explicitly states "You do not have permission to create groups in this department."'
  );

  // 4. AUTHORIZED HOD CREATING DEPARTMENT GROUP
  console.log('\n--- TESTING AUTHORIZED HOD GROUP CREATION ---');
  const hodCreateGroupRes = await request('/groups', {
    method: 'POST',
    headers: { Authorization: `Bearer ${hodToken}` },
    body: {
      name: `MCA Official Research Group ${Date.now()}`,
      department: 'Computer Applications',
      type: 'batch',
      memberIds: [studentUser._id]
    }
  });

  assert(hodCreateGroupRes.status === 201, 'HOD can create Department Group');
  const createdGroup = hodCreateGroupRes.data.group;

  // 5. POSTING AS ORGANIZATION (HOD vs STUDENT)
  console.log('\n--- TESTING POSTING AS ORGANIZATION ---');
  // Student trying to post as Department
  const studentOrgPostRes = await request('/posts', {
    method: 'POST',
    headers: { Authorization: `Bearer ${studentToken}` },
    body: {
      content: 'Unauthorized student announcement',
      postedAsType: 'organization',
      organizationId: mcaOrg._id,
      postedAsName: mcaOrg.name,
      department: 'Computer Applications'
    }
  });
  console.log('Student org post status:', studentOrgPostRes.status, studentOrgPostRes.data);
  assert(studentOrgPostRes.status === 403, 'Student attempting to post on behalf of Department receives 403 Forbidden');

  // HOD posting as Department
  const hodOrgPostRes = await request('/posts', {
    method: 'POST',
    headers: { Authorization: `Bearer ${hodToken}` },
    body: {
      content: 'Official Department Notice: Semester exams commence on November 15th.',
      postedAsType: 'organization',
      organizationId: mcaOrg._id,
      postedAsName: mcaOrg.name,
      department: 'Computer Applications',
      postType: 'announcement'
    }
  });
  console.log('HOD org post status:', hodOrgPostRes.status, hodOrgPostRes.data);
  assert(hodOrgPostRes.status === 201, 'HOD can publish post on behalf of Department');
  assert(
    hodOrgPostRes.data.post && hodOrgPostRes.data.post.postedAsType === 'organization' && hodOrgPostRes.data.post.createdBy,
    'Department post correctly stores both organization identity and createdBy user ID'
  );

  // 6. GROUP CALL AUTHORIZATION ENFORCEMENT
  console.log('\n--- TESTING GROUP CALL AUTHORIZATION ---');
  if (createdGroup) {
    const initiateCallRes = await request('/calls/initiate', {
      method: 'POST',
      headers: { Authorization: `Bearer ${hodToken}` },
      body: {
        groupId: createdGroup._id,
        roomType: 'group_video',
        title: 'MCA Research Sync'
      }
    });

    assert(initiateCallRes.status === 200 || initiateCallRes.status === 201, 'Group member/HOD can initiate call room');
    const callRoom = initiateCallRes.data.room || initiateCallRes.data;

    if (callRoom && callRoom._id) {
      // Faculty (non-member) trying to join call
      const facultyRes = await request('/auth/login', {
        method: 'POST',
        body: { email: 'ananya@psgcas.ac.in', password: 'password123' }
      });
      const nonMemberToken = facultyRes.data.token;

      const nonMemberJoinRes = await request(`/calls/${callRoom._id}/join`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${nonMemberToken}` }
      });

      assert(nonMemberJoinRes.status === 403, 'Non-group member receives 403 Forbidden when trying to join group call');
    }
  }

  console.log('\n========================================');
  console.log(`TEST RESULTS: ${testsPassed} PASSED, ${testsFailed} FAILED`);
  console.log('========================================');

  if (testsFailed > 0) {
    process.exit(1);
  }
}

runOrganizationSecurityTests().catch(err => {
  console.error('Test script error:', err);
  process.exit(1);
});
