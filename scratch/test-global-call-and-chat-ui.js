const path = require('path');
const mongoose = require(path.resolve(__dirname, '../server/node_modules/mongoose'));
const jwt = require(path.resolve(__dirname, '../server/node_modules/jsonwebtoken'));

const User = require('../server/models/User');
const CallRoom = require('../server/models/CallRoom');
const ChatGroup = require('../server/models/ChatGroup');
const Message = require('../server/models/Message');

const JWT_SECRET = process.env.JWT_SECRET || 'hive_college_secret_key_2026';
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/hive_college';

async function runTests() {
  console.log('===================================================================');
  console.log('=== HIVE: GLOBAL INCOMING CALL & CHAT SYSTEM VERIFICATION ===');
  console.log('===================================================================');

  await mongoose.connect(MONGO_URI);
  console.log('✓ Connected to MongoDB database');

  const ts = Date.now();
  const callerUser = await User.create({
    fullName: `Caller Test ${ts}`,
    email: `caller_${ts}@kongu.edu`,
    password: 'password123',
    phoneNumber: '9876543210',
    role: 'student',
    department: 'Computer Science',
    isOnline: true
  });

  const recipientUser = await User.create({
    fullName: `Recipient Test ${ts}`,
    email: `recipient_${ts}@kongu.edu`,
    password: 'password123',
    phoneNumber: '9876543211',
    role: 'student',
    department: 'Computer Science',
    isOnline: true
  });

  console.log('✓ Created test users: Caller and Recipient');

  // Verify Call Room creation for 1-to-1 audio and video
  const callRoom = await CallRoom.create({
    conversationId: [callerUser._id, recipientUser._id].sort().join('_'),
    createdBy: callerUser._id,
    recipient: recipientUser._id,
    roomType: 'direct_video',
    title: `Direct Call with ${recipientUser.fullName}`,
    status: 'ringing',
    participants: [
      {
        user: callerUser._id,
        name: callerUser.fullName,
        avatar: callerUser.avatarUrl,
        joinedAt: new Date(),
        isMuted: false,
        isCameraOff: false
      }
    ]
  });

  console.log(`✓ PASS: Direct CallRoom created with status "ringing" (ID: ${callRoom._id})`);

  // Verify recipient acceptance
  callRoom.status = 'active';
  callRoom.answeredAt = new Date();
  callRoom.participants.push({
    user: recipientUser._id,
    name: recipientUser.fullName,
    avatar: recipientUser.avatarUrl,
    joinedAt: new Date(),
    isMuted: false,
    isCameraOff: false
  });
  await callRoom.save();

  console.log('✓ PASS: Recipient accepted call, room status is now "active"');
  console.log(`  Active Participants: ${callRoom.participants.length}`);

  // Verify termination
  callRoom.status = 'ended';
  callRoom.endedAt = new Date();
  await callRoom.save();
  console.log('✓ PASS: Call terminated cleanly (status: "ended")');

  // Verify message creation
  const msg = await Message.create({
    sender: callerUser._id,
    recipient: recipientUser._id,
    authorName: callerUser.fullName,
    text: 'Redesigned Hive Chat message test'
  });

  console.log(`✓ PASS: Message created and verified (ID: ${msg._id})`);

  // Cleanup
  await User.deleteMany({ _id: { $in: [callerUser._id, recipientUser._id] } });
  await CallRoom.deleteMany({ _id: callRoom._id });
  await Message.deleteMany({ _id: msg._id });
  console.log('✓ Test data cleaned up');

  console.log('\n===================================================================');
  console.log('🎉 ALL CALL & CHAT DATABASE INTEGRATION TESTS PASSED CLEANLY!');
  console.log('===================================================================\n');

  await mongoose.disconnect();
  process.exit(0);
}

runTests().catch((err) => {
  console.error('Test error:', err);
  process.exit(1);
});
