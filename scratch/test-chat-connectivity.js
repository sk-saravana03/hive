const path = require('path');
const dotenv = require(path.join(__dirname, '../server/node_modules/dotenv'));

dotenv.config({ path: path.resolve(__dirname, '../server/.env') });
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const mongoose = require(path.join(__dirname, '../server/node_modules/mongoose'));
const ioClient = require(path.join(__dirname, '../client/node_modules/socket.io-client'));
const jwt = require(path.join(__dirname, '../server/node_modules/jsonwebtoken'));

const connStr = process.env.MONGO_URI || process.env.MONGODB_URI || 'mongodb://localhost:27017/socialmedia';
const JWT_SECRET = process.env.JWT_SECRET || 'hive_jwt_secret_key_2026_psgcas';

const User = require('../server/models/User');
const ChatGroup = require('../server/models/ChatGroup');
const Message = require('../server/models/Message');
const Organization = require('../server/models/Organization');
const OrganizationMembership = require('../server/models/OrganizationMembership');

const API_BASE = 'http://localhost:5000/api';

async function runAuditTests() {
  console.log('=== HIVE CHAT CONNECTIVITY & ACCESS-CONTROL AUDIT ===\n');
  let passed = 0;
  let failed = 0;

  try {
    await mongoose.connect(connStr);
    console.log('Connected to MongoDB.');

    // 1. SETUP TEST USERS
    let userA = await User.findOne({ email: 'audit_user_a@psgcas.ac.in' });
    let userB = await User.findOne({ email: 'audit_user_b@psgcas.ac.in' });
    let userC = await User.findOne({ email: 'audit_user_c@psgcas.ac.in' });

    if (!userA) {
      userA = await User.create({
        fullName: 'Audit User A',
        email: 'audit_user_a@psgcas.ac.in',
        phoneNumber: '9876543210',
        dob: '2000-01-01',
        password: 'password123',
        role: 'student',
        department: 'Computer Applications'
      });
    }
    if (!userB) {
      userB = await User.create({
        fullName: 'Audit User B',
        email: 'audit_user_b@psgcas.ac.in',
        phoneNumber: '9876543211',
        dob: '2000-01-01',
        password: 'password123',
        role: 'student',
        department: 'Computer Applications'
      });
    }
    if (!userC) {
      userC = await User.create({
        fullName: 'Audit User C',
        email: 'audit_user_c@psgcas.ac.in',
        phoneNumber: '9876543212',
        dob: '2000-01-01',
        password: 'password123',
        role: 'student',
        department: 'Computer Applications'
      });
    }

    const tokenA = jwt.sign({ id: userA._id, role: userA.role }, JWT_SECRET, { expiresIn: '1d' });
    const tokenB = jwt.sign({ id: userB._id, role: userB.role }, JWT_SECRET, { expiresIn: '1d' });
    const tokenC = jwt.sign({ id: userC._id, role: userC.role }, JWT_SECRET, { expiresIn: '1d' });

    // 2. SETUP TEST PRIVATE GROUP (User A created, User B member, User C NOT member)
    await ChatGroup.deleteMany({ name: 'Audit Private Group 101' });

    const privateGroup = await ChatGroup.create({
      name: 'Audit Private Group 101',
      description: 'Private test group for security audit',
      type: 'custom_group',
      department: 'Computer Applications',
      createdBy: userA._id,
      members: [userA._id, userB._id],
      admins: [userA._id],
      privacy: 'private'
    });

    console.log(`Created Test Private Group: ${privateGroup._id} (Members: A, B; Non-member: C)\n`);

    // TEST 1 — MESSAGE PERSISTENCE
    console.log('--- TEST 1: Message Persistence ---');
    const msgData = {
      text: 'Hello Private Group Test',
      mediaUrl: ''
    };

    const res1 = await fetch(`${API_BASE}/messages/group/${privateGroup._id}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${tokenA}`
      },
      body: JSON.stringify(msgData)
    });
    const data1 = await res1.json();

    if (res1.ok && data1.success && data1.message) {
      const savedMsg = await Message.findById(data1.message._id);
      if (savedMsg && savedMsg.groupId.toString() === privateGroup._id.toString() && savedMsg.text === 'Hello Private Group Test') {
        console.log('✅ TEST 1 PASSED: Message persisted successfully in DB with correct groupId.');
        passed++;
      } else {
        console.error('❌ TEST 1 FAILED: Message DB document mismatch:', savedMsg);
        failed++;
      }
    } else {
      console.error('❌ TEST 1 FAILED: Message post API failed:', data1);
      failed++;
    }

    // TEST 2 — MEMBER RETRIEVAL
    console.log('\n--- TEST 2: Member Message Retrieval ---');
    const res2 = await fetch(`${API_BASE}/messages/group/${privateGroup._id}`, {
      headers: { 'Authorization': `Bearer ${tokenB}` }
    });
    const data2 = await res2.json();

    if (res2.ok && data2.success && Array.isArray(data2.messages) && data2.messages.some(m => m.text === 'Hello Private Group Test')) {
      console.log(`✅ TEST 2 PASSED: Member User B retrieved group messages (${data2.messages.length} messages).`);
      passed++;
    } else {
      console.error('❌ TEST 2 FAILED: Member User B could not retrieve messages:', data2);
      failed++;
    }

    // TEST 3 — REALTIME DELIVERY TO MEMBER USER B
    console.log('\n--- TEST 3: Realtime Message Delivery ---');
    const socketB = ioClient('http://localhost:5000', {
      auth: { token: tokenB },
      transports: ['websocket']
    });

    await new Promise((resolve) => socketB.on('connect', resolve));
    console.log('Socket B connected.');

    // User B joins room
    socketB.emit('chat:join-room', `group:${privateGroup._id}`);

    let receivedRealtimeMsg = null;
    socketB.on('chat:new-message', (msg) => {
      receivedRealtimeMsg = msg;
    });

    // Small delay to ensure room join
    await new Promise(r => setTimeout(r, 300));

    // User A posts a new message via API
    await fetch(`${API_BASE}/messages/group/${privateGroup._id}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${tokenA}`
      },
      body: JSON.stringify({ text: 'Realtime test message 99' })
    });

    await new Promise(r => setTimeout(r, 600));

    if (receivedRealtimeMsg && receivedRealtimeMsg.text === 'Realtime test message 99') {
      console.log('✅ TEST 3 PASSED: User B received realtime chat:new-message event.');
      passed++;
    } else {
      console.error('❌ TEST 3 FAILED: User B did not receive realtime event:', receivedRealtimeMsg);
      failed++;
    }
    socketB.disconnect();

    // TEST 4 — NON-MEMBER VISIBILITY (GET /api/groups)
    console.log('\n--- TEST 4: Non-Member Group Visibility ---');
    const res4 = await fetch(`${API_BASE}/groups`, {
      headers: { 'Authorization': `Bearer ${tokenC}` }
    });
    const data4 = await res4.json();

    if (res4.ok && data4.success && Array.isArray(data4.groups)) {
      const containsPrivateGroup = data4.groups.some(g => g._id.toString() === privateGroup._id.toString());
      if (!containsPrivateGroup) {
        console.log('✅ TEST 4 PASSED: Non-member User C cannot see Private Group in GET /api/groups.');
        passed++;
      } else {
        console.error('❌ TEST 4 FAILED: Private Group returned to non-member User C in GET /api/groups!');
        failed++;
      }
    } else {
      console.error('❌ TEST 4 FAILED: GET /api/groups failed for User C:', data4);
      failed++;
    }

    // TEST 5 — DIRECT API ACCESS BY NON-MEMBER USER C
    console.log('\n--- TEST 5: Direct API Access Protection ---');
    const res5a = await fetch(`${API_BASE}/groups/${privateGroup._id}`, {
      headers: { 'Authorization': `Bearer ${tokenC}` }
    });
    const res5b = await fetch(`${API_BASE}/messages/group/${privateGroup._id}`, {
      headers: { 'Authorization': `Bearer ${tokenC}` }
    });

    if (res5a.status === 403 && res5b.status === 403) {
      console.log('✅ TEST 5 PASSED: Non-member User C received 403 Forbidden on direct group and message endpoints.');
      passed++;
    } else {
      console.error(`❌ TEST 5 FAILED: Expected 403, got GroupDetails=${res5a.status}, Messages=${res5b.status}`);
      failed++;
    }

    // TEST 6 — SOCKET ACCESS BY NON-MEMBER USER C
    console.log('\n--- TEST 6: Unauthorized Socket Room Access ---');
    const socketC = ioClient('http://localhost:5000', {
      auth: { token: tokenC },
      transports: ['websocket']
    });

    await new Promise((resolve) => socketC.on('connect', resolve));

    let socketCError = null;
    socketC.on('chat:error', (err) => {
      socketCError = err;
    });

    socketC.emit('chat:join-room', `group:${privateGroup._id}`);
    await new Promise(r => setTimeout(r, 500));

    if (socketCError && socketCError.message.includes('403 Forbidden')) {
      console.log('✅ TEST 6 PASSED: Non-member User C socket join rejected with 403 Forbidden error.');
      passed++;
    } else {
      console.error('❌ TEST 6 FAILED: Non-member User C socket join was not rejected properly:', socketCError);
      failed++;
    }
    socketC.disconnect();

    // TEST 7 — MEMBER REMOVAL
    console.log('\n--- TEST 7: Member Removal Access Revocation ---');
    // Remove User B from group via API
    const res7Remove = await fetch(`${API_BASE}/groups/${privateGroup._id}/members/${userB._id}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${tokenA}` }
    });

    if (res7Remove.ok) {
      // Check if B can still fetch messages
      const res7Fetch = await fetch(`${API_BASE}/messages/group/${privateGroup._id}`, {
        headers: { 'Authorization': `Bearer ${tokenB}` }
      });
      if (res7Fetch.status === 403) {
        console.log('✅ TEST 7 PASSED: Removed User B immediately denied access (403 Forbidden).');
        passed++;
      } else {
        console.error(`❌ TEST 7 FAILED: Removed User B still accessible with status ${res7Fetch.status}`);
        failed++;
      }
    } else {
      console.error('❌ TEST 7 FAILED: Could not remove User B from group:', await res7Remove.json());
      failed++;
    }

    // TEST 8 — MEMBER ADDITION
    console.log('\n--- TEST 8: Member Addition Access Granting ---');
    const res8Add = await fetch(`${API_BASE}/groups/${privateGroup._id}/members`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${tokenA}`
      },
      body: JSON.stringify({ memberIds: [userB._id.toString()] })
    });

    if (res8Add.ok) {
      const res8Fetch = await fetch(`${API_BASE}/messages/group/${privateGroup._id}`, {
        headers: { 'Authorization': `Bearer ${tokenB}` }
      });
      if (res8Fetch.ok) {
        console.log('✅ TEST 8 PASSED: Re-added User B granted message access.');
        passed++;
      } else {
        console.error(`❌ TEST 8 FAILED: Re-added User B cannot fetch messages (${res8Fetch.status})`);
        failed++;
      }
    } else {
      console.error('❌ TEST 8 FAILED: Could not re-add User B to group:', await res8Add.json());
      failed++;
    }

    console.log(`\n========================================`);
    console.log(`AUDIT TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
    console.log(`========================================\n`);

  } catch (err) {
    console.error('Audit Test Error:', err);
  } finally {
    await mongoose.disconnect();
    process.exit(failed > 0 ? 1 : 0);
  }
}

runAuditTests();

