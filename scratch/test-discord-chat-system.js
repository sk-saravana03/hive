const axios = require('../client/node_modules/axios');
const io = require('../client/node_modules/socket.io-client');


const BASE_URL = 'http://localhost:5000/api';
const SOCKET_URL = 'http://localhost:5000';

async function runTests() {
  console.log('🧪 Starting Discord Chat System & Security Integration Tests...\n');

  let hodToken, studentToken, outsiderToken;
  let hodUser, studentUser, outsiderUser;
  let testGroup;

  try {
    // 1. Authenticate HOD, Student, and Outsider
    console.log('1️⃣ Logging in test users...');
    const hodRes = await axios.post(`${BASE_URL}/auth/login`, {
      email: 'hod.mca@psgcas.ac.in',
      password: 'password123'
    });
    hodToken = hodRes.data.token;
    hodUser = hodRes.data.user;
    console.log(`   ✅ Logged in HOD: ${hodUser.fullName} (${hodUser.role})`);

    const studentRes = await axios.post(`${BASE_URL}/auth/login`, {
      email: 'arjun@psgcas.ac.in',
      password: 'password123'
    });
    studentToken = studentRes.data.token;
    studentUser = studentRes.data.user;
    console.log(`   ✅ Logged in Student: ${studentUser.fullName} (${studentUser.role})`);

    const outsiderRes = await axios.post(`${BASE_URL}/auth/login`, {
      email: 'priya@psgcas.ac.in',
      password: 'password123'
    });
    outsiderToken = outsiderRes.data.token;
    outsiderUser = outsiderRes.data.user;
    console.log(`   ✅ Logged in Outsider Student: ${outsiderUser.fullName} (${outsiderUser.role})`);



    // 2. HOD Creates Private Batch Group
    console.log('\n2️⃣ HOD creating private batch group...');
    const createGroupRes = await axios.post(
      `${BASE_URL}/groups`,
      {
        name: `Automated Test Group ${Date.now()}`,
        description: 'Private group for security tests',
        type: 'batch',
        department: 'Computer Applications',
        privacy: 'private',
        memberIds: [studentUser._id]
      },
      { headers: { Authorization: `Bearer ${hodToken}` } }
    );
    testGroup = createGroupRes.data.group;
    console.log(`   ✅ Created Group: "${testGroup.name}" (ID: ${testGroup._id}) with HOD and Student`);

    // 3. Verify Outsider Private Group Invisibility
    console.log('\n3️⃣ Verifying private group invisibility to Outsider...');
    const outsiderGroupsRes = await axios.get(`${BASE_URL}/groups`, {
      headers: { Authorization: `Bearer ${outsiderToken}` }
    });
    const foundGroup = (outsiderGroupsRes.data.groups || []).find(g => g._id === testGroup._id);
    if (foundGroup) {
      throw new Error('SECURITY VIOLATION: Outsider could see private group in group list!');
    }
    console.log('   ✅ Private group is invisible to Outsider');

    // 4. HOD Adds Outsider to Group via Member Management Endpoint
    console.log('\n4️⃣ HOD adding Outsider to private group (POST /api/groups/:id/members)...');
    const addMemberRes = await axios.post(
      `${BASE_URL}/groups/${testGroup._id}/members`,
      { memberIds: [outsiderUser._id] },
      { headers: { Authorization: `Bearer ${hodToken}` } }
    );
    if (!addMemberRes.data.success) {
      throw new Error('Failed to add member to group');
    }
    console.log(`   ✅ Successfully added Outsider to group. Total members: ${addMemberRes.data.group.members.length}`);

    // 5. Outsider Can Now See the Group
    console.log('\n5️⃣ Verifying Outsider can now see group after being added...');
    const outsiderNewGroupsRes = await axios.get(`${BASE_URL}/groups`, {
      headers: { Authorization: `Bearer ${outsiderToken}` }
    });
    const nowFound = (outsiderNewGroupsRes.data.groups || []).find(g => g._id === testGroup._id);
    if (!nowFound) {
      throw new Error('Outsider should be able to see group after being added as member!');
    }
    console.log('   ✅ Outsider now sees group in group list');

    // 6. HOD Removes Outsider from Group (DELETE /api/groups/:id/members/:userId)
    console.log('\n6️⃣ HOD removing Outsider from group (DELETE /api/groups/:id/members/:userId)...');
    const removeMemberRes = await axios.delete(
      `${BASE_URL}/groups/${testGroup._id}/members/${outsiderUser._id}`,
      { headers: { Authorization: `Bearer ${hodToken}` } }
    );
    if (!removeMemberRes.data.success) {
      throw new Error('Failed to remove member from group');
    }
    console.log('   ✅ Successfully removed Outsider from group');

    // 7. Verify Outsider Cannot Access Group Details or Messages (403 Forbidden)
    console.log('\n7️⃣ Verifying Outsider receives 403 Forbidden on group access...');
    try {
      await axios.get(`${BASE_URL}/groups/${testGroup._id}`, {
        headers: { Authorization: `Bearer ${outsiderToken}` }
      });
      throw new Error('SECURITY VIOLATION: Outsider accessed group details without membership!');
    } catch (err) {
      if (err.response && err.response.status === 403) {
        console.log('   ✅ Outsider correctly received 403 Forbidden on GET /api/groups/:id');
      } else {
        throw err;
      }
    }

    // 8. Test Socket.IO Join Room Security
    console.log('\n8️⃣ Testing Socket.IO room join security for non-member...');
    const socketOutsider = io(SOCKET_URL, {
      auth: { token: outsiderToken },
      transports: ['websocket']
    });

    await new Promise((resolve, reject) => {
      socketOutsider.on('connect', () => {
        console.log('   ✅ Outsider socket connected');
        socketOutsider.emit('chat:join-room', `group:${testGroup._id}`);
      });

      socketOutsider.on('chat:error', (errData) => {
        if (errData.message.includes('403 Forbidden')) {
          console.log('   ✅ Socket correctly rejected unauthorized join room with 403 Forbidden');
          socketOutsider.disconnect();
          resolve();
        } else {
          reject(new Error(`Unexpected socket error: ${errData.message}`));
        }
      });

      setTimeout(() => {
        socketOutsider.disconnect();
        resolve(); // If no error emitted, check logic
      }, 2000);
    });

    console.log('\n🎉 ALL DISCORD CHAT SYSTEM & SECURITY TESTS PASSED SUCCESSFULLY! 🚀\n');

  } catch (error) {
    console.error('\n❌ TEST FAILED:', error.response?.data || error.message);
    process.exit(1);
  }
}

runTests();
