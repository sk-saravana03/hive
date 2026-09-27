const axios = require('../client/node_modules/axios');

const BASE_URL = 'http://localhost:5000/api';

async function runTests() {
  console.log('🧪 Starting Management-Only Community Creation Tests...\n');

  try {
    // 1. Student Login & Attempt Community Creation -> Expect 403
    console.log('1️⃣ Logging in Student (arjun@psgcas.ac.in)...');
    const studentRes = await axios.post(`${BASE_URL}/auth/login`, {
      email: 'arjun@psgcas.ac.in',
      password: 'password123'
    });
    const studentToken = studentRes.data.token;
    console.log('   ✅ Student logged in. Attempting POST /api/communities...');

    try {
      await axios.post(
        `${BASE_URL}/communities`,
        {
          name: `Student Community Test ${Date.now()}`,
          description: 'Unauthorized creation attempt',
          category: 'club',
          privacy: 'public'
        },
        { headers: { Authorization: `Bearer ${studentToken}` } }
      );
      throw new Error('SECURITY VIOLATION: Student was allowed to create a community!');
    } catch (err) {
      if (err.response && err.response.status === 403) {
        console.log(`   ✅ Student correctly received 403 Forbidden: "${err.response.data.message}"`);
      } else {
        throw err;
      }
    }

    // 2. HOD Login & Attempt Community Creation -> Expect 403
    console.log('\n2️⃣ Logging in HOD (hod.mca@psgcas.ac.in)...');
    const hodRes = await axios.post(`${BASE_URL}/auth/login`, {
      email: 'hod.mca@psgcas.ac.in',
      password: 'password123'
    });
    const hodToken = hodRes.data.token;
    console.log('   ✅ HOD logged in. Attempting POST /api/communities...');

    try {
      await axios.post(
        `${BASE_URL}/communities`,
        {
          name: `HOD Community Test ${Date.now()}`,
          description: 'Unauthorized HOD creation attempt',
          category: 'department',
          privacy: 'public'
        },
        { headers: { Authorization: `Bearer ${hodToken}` } }
      );
      throw new Error('SECURITY VIOLATION: HOD was allowed to create a community!');
    } catch (err) {
      if (err.response && err.response.status === 403) {
        console.log(`   ✅ HOD correctly received 403 Forbidden: "${err.response.data.message}"`);
      } else {
        throw err;
      }
    }

    // 3. Management Login & Create Community -> Expect 201 Created
    console.log('\n3️⃣ Logging in Management (management@psgcas.ac.in)...');
    const mgmtRes = await axios.post(`${BASE_URL}/auth/login`, {
      email: 'management@psgcas.ac.in',
      password: 'password123'
    });
    const mgmtToken = mgmtRes.data.token;
    const mgmtUser = mgmtRes.data.user;
    console.log(`   ✅ Management logged in (${mgmtUser.fullName}, Role: ${mgmtUser.role}). Creating community...`);

    const communityName = `Management Community ${Date.now()}`;
    const createRes = await axios.post(
      `${BASE_URL}/communities`,
      {
        name: communityName,
        description: 'Official Management Institutional Community Space',
        category: 'department',
        privacy: 'public'
      },
      { headers: { Authorization: `Bearer ${mgmtToken}` } }
    );

    if (createRes.status !== 201 || !createRes.data.success) {
      throw new Error(`Management creation failed: ${JSON.stringify(createRes.data)}`);
    }

    const createdComm = createRes.data.community;
    console.log(`   ✅ Management successfully created Community: "${createdComm.name}" (ID: ${createdComm._id})`);
    console.log(`   ✅ Verified DB fields -> createdBy: ${createdComm.createdBy}, lead: ${createdComm.lead}`);

    // 4. Verify newly created community appears in /api/communities
    console.log('\n4️⃣ Verifying community appears in GET /api/communities...');
    const listRes = await axios.get(`${BASE_URL}/communities`, {
      headers: { Authorization: `Bearer ${mgmtToken}` }
    });

    const found = (listRes.data.communities || []).find(c => c._id === createdComm._id);
    if (!found) {
      throw new Error('Created community not found in /api/communities response list!');
    }
    console.log(`   ✅ Found newly created community in GET /api/communities (Total communities: ${listRes.data.communities.length})`);

    console.log('\n🎉 ALL MANAGEMENT COMMUNITY CREATION TESTS PASSED SUCCESSFULLY! 🚀\n');

  } catch (error) {
    console.error('\n❌ TEST FAILED:', error.response?.data || error.message);
    process.exit(1);
  }
}

runTests();

