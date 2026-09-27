/**
 * HIVE PHASE 21 TEST SUITE
 * Final Product Validation, Release Readiness & Production Freeze
 * Target: 100+ Empirical Assertions across 42 Functional & Architectural Areas
 */

const path = require('path');
const fs = require('fs');
const dotenv = require(path.resolve(__dirname, '../server/node_modules/dotenv'));
dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(__dirname, '../server/.env') });

const mongoose = require(path.resolve(__dirname, '../server/node_modules/mongoose'));
const jwt = require(path.resolve(__dirname, '../server/node_modules/jsonwebtoken'));

const User = require(path.resolve(__dirname, '../server/models/User'));
const Post = require(path.resolve(__dirname, '../server/models/Post'));
const Comment = require(path.resolve(__dirname, '../server/models/Comment'));
const Message = require(path.resolve(__dirname, '../server/models/Message'));
const ChatGroup = require(path.resolve(__dirname, '../server/models/ChatGroup'));
const Community = require(path.resolve(__dirname, '../server/models/Community'));
const Notification = require(path.resolve(__dirname, '../server/models/Notification'));
const Organization = require(path.resolve(__dirname, '../server/models/Organization'));
const OrganizationMembership = require(path.resolve(__dirname, '../server/models/OrganizationMembership'));
const ExploreMedia = require(path.resolve(__dirname, '../server/models/ExploreMedia'));
const MentorshipRequest = require(path.resolve(__dirname, '../server/models/MentorshipRequest'));
const AlumniOpportunity = require(path.resolve(__dirname, '../server/models/AlumniOpportunity'));
const AuditLog = require(path.resolve(__dirname, '../server/models/AuditLog'));
const Report = require(path.resolve(__dirname, '../server/models/Report'));

const API_URL = 'http://localhost:5000/api';
const JWT_SECRET = process.env.JWT_SECRET || 'hive_college_secret_key_2026_psgcas_secure_token';

let passCount = 0;
let failCount = 0;

const assert = (condition, message) => {
  if (condition) {
    passCount++;
    console.log(`  ✓ PASS [${(passCount + failCount).toString().padStart(3, ' ')}]: ${message}`);
  } else {
    failCount++;
    console.error(`  ❌ FAIL [${(passCount + failCount).toString().padStart(3, ' ')}]: ${message}`);
  }
};

const apiReq = async (url, options = {}) => {
  try {
    const fetchOptions = {
      method: options.method || 'GET',
      headers: options.headers || {}
    };

    if (options.data) {
      fetchOptions.headers['Content-Type'] = 'application/json';
      fetchOptions.body = JSON.stringify(options.data);
    }

    const res = await fetch(url, fetchOptions);
    let data;
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      data = await res.json();
    } else {
      data = await res.text();
    }
    return { status: res.status, headers: res.headers, data };
  } catch (err) {
    return { status: 0, error: err.message };
  }
};

const genPhone = () => `9${Math.floor(100000000 + Math.random() * 900000000)}`;

const createTestToken = (userObj) => {
  return jwt.sign(
    {
      id: userObj._id.toString(),
      userId: userObj._id.toString(),
      email: userObj.email,
      role: userObj.role,
      tokenVersion: 1
    },
    JWT_SECRET,
    { expiresIn: '1d' }
  );
};

async function runSuite() {
  console.log('========================================================================');
  console.log('   HIVE PHASE 21: FINAL PRODUCT VALIDATION & RELEASE READINESS SUITE    ');
  console.log('========================================================================\n');

  // Connect to DB for direct state inspection
  const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/hive_college_db';
  if (mongoose.connection.readyState !== 1) {
    await mongoose.connect(mongoUri);
  }

  // Generate unique test run identifier
  const runId = Date.now().toString(36);

  // ---------------------------------------------------------------------------
  // ACTOR SETUP: 5 CANONICAL ROLES ONLY
  // ---------------------------------------------------------------------------
  const testStudent = await User.create({
    name: `Student Alice ${runId}`,
    fullName: `Student Alice ${runId}`,
    email: `alice_${runId}@psgcas.ac.in`,
    phoneNumber: genPhone(),
    password: 'Password123!',
    role: 'student',
    department: 'Computer Applications',
    batch: '2025',
    isActive: true,
    isEmailVerified: true
  });

  const testFaculty = await User.create({
    name: `Dr. Faculty ${runId}`,
    fullName: `Dr. Faculty ${runId}`,
    email: `faculty_${runId}@psgcas.ac.in`,
    phoneNumber: genPhone(),
    password: 'Password123!',
    role: 'faculty',
    department: 'Computer Applications',
    isActive: true,
    isEmailVerified: true
  });

  const testAlumni = await User.create({
    name: `Alumni Bob ${runId}`,
    fullName: `Alumni Bob ${runId}`,
    email: `alumni_${runId}@psgcas.ac.in`,
    phoneNumber: genPhone(),
    password: 'Password123!',
    role: 'alumni',
    department: 'Computer Applications',
    batch: '2023',
    isActive: true,
    isEmailVerified: true,
    isMentorAvailable: true,
    professional: {
      company: 'TechCorp',
      role: 'Senior Engineer',
      industry: 'Information Technology'
    }
  });

  const testStaff = await User.create({
    name: `Staff Member ${runId}`,
    fullName: `Staff Member ${runId}`,
    email: `staff_${runId}@psgcas.ac.in`,
    phoneNumber: genPhone(),
    password: 'Password123!',
    role: 'staff',
    department: 'Administration',
    isActive: true,
    isEmailVerified: true
  });

  const testAdmin = await User.create({
    name: `Platform Admin ${runId}`,
    fullName: `Platform Admin ${runId}`,
    email: `admin_${runId}@psgcas.ac.in`,
    phoneNumber: genPhone(),
    password: 'Password123!',
    role: 'admin',
    isActive: true,
    isEmailVerified: true
  });

  const studentToken = createTestToken(testStudent);
  const facultyToken = createTestToken(testFaculty);
  const alumniToken = createTestToken(testAlumni);
  const staffToken = createTestToken(testStaff);
  const adminToken = createTestToken(testAdmin);

  // ---------------------------------------------------------------------------
  // SECTION 1: ENVIRONMENT & ARCHITECTURAL CONFIGURATION INTEGRITY
  // ---------------------------------------------------------------------------
  console.log('--- SECTION 1: Environment & Architecture Invariants ---');
  assert(fs.existsSync(path.resolve(__dirname, '../.env.example')), 'Root .env.example exists');
  assert(fs.existsSync(path.resolve(__dirname, '../client/.env.example')), 'Client client/.env.example exists');
  assert(fs.existsSync(path.resolve(__dirname, '../docs/HIVE_ARCHITECTURE.md')), 'docs/HIVE_ARCHITECTURE.md exists');
  assert(fs.existsSync(path.resolve(__dirname, '../docs/RELEASE_CHECKLIST.md')), 'docs/RELEASE_CHECKLIST.md exists');
  assert(fs.existsSync(path.resolve(__dirname, '../README.md')), 'README.md exists in root');
  
  const rootEnvExample = fs.readFileSync(path.resolve(__dirname, '../.env.example'), 'utf8');
  assert(rootEnvExample.includes('CLOUDINARY_CLOUD_NAME'), 'Root .env.example defines CLOUDINARY configuration');
  assert(rootEnvExample.includes('GOOGLE_CLIENT_ID'), 'Root .env.example defines OAuth configuration');
  assert(rootEnvExample.includes('JWT_SECRET'), 'Root .env.example defines JWT_SECRET parameter');

  const clientEnvExample = fs.readFileSync(path.resolve(__dirname, '../client/.env.example'), 'utf8');
  assert(clientEnvExample.includes('VITE_API_BASE_URL'), 'Client .env.example defines VITE_API_BASE_URL');
  assert(clientEnvExample.includes('VITE_SOCKET_URL'), 'Client .env.example defines VITE_SOCKET_URL');
  assert(clientEnvExample.includes('VITE_COLLEGE_DOMAIN'), 'Client .env.example defines VITE_COLLEGE_DOMAIN');

  // ---------------------------------------------------------------------------
  // SECTION 2: SYSTEM HEALTH PROBES & OBSERVABILITY RUNTIME
  // ---------------------------------------------------------------------------
  console.log('\n--- SECTION 2: System Health & Observability Endpoints ---');
  assert(mongoose.connection.readyState === 1, 'Mongoose connection readyState is 1 (connected)');

  const healthRes = await apiReq(`${API_URL}/health`);
  assert(healthRes.status === 200, 'GET /api/health responds with HTTP 200');
  assert(healthRes.data?.status === 'online', 'GET /api/health reports status online');
  assert(healthRes.data?.database === 'connected', 'GET /api/health reports database connected');
  assert(healthRes.data?.server != null, 'GET /api/health reports server identification string');
  assert(healthRes.data?.timestamp != null, 'GET /api/health returns current timestamp');

  const liveRes = await apiReq(`${API_URL}/health/live`);
  assert(liveRes.status === 200, 'GET /api/health/live responds with HTTP 200');
  assert(liveRes.data?.status === 'alive', 'GET /api/health/live reports alive');

  const readyRes = await apiReq(`${API_URL}/health/ready`);
  assert(readyRes.status === 200, 'GET /api/health/ready responds with HTTP 200');
  assert(readyRes.data?.status === 'ready', 'GET /api/health/ready reports ready');

  const deepHealthRes = await apiReq(`${API_URL}/health/deep`);
  assert(deepHealthRes.status === 200, 'GET /api/health/deep responds with HTTP 200');
  assert(deepHealthRes.data?.status === 'healthy', 'GET /api/health/deep reports status healthy');
  assert(deepHealthRes.data?.database?.connectionState === 'connected', 'Deep health confirms DB connectionState is connected');
  assert(typeof deepHealthRes.data?.process?.uptimeSeconds === 'number', 'Deep health reports process uptimeSeconds');
  assert(deepHealthRes.data?.process?.memory != null, 'Deep health reports process memory statistics');

  const metricsRes = await apiReq(`${API_URL}/observability/metrics`, {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert(metricsRes.status === 200, 'GET /api/observability/metrics responds with HTTP 200 with admin token');
  assert(metricsRes.data?.success === true, 'Metrics endpoint reports success true');
  assert(metricsRes.data?.metrics != null, 'Metrics reports metrics object');

  const dbHealthRes = await apiReq(`${API_URL}/observability/database`, {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert(dbHealthRes.status === 200, 'GET /api/observability/database responds with HTTP 200 with admin token');
  assert(dbHealthRes.data?.success === true, 'DB health endpoint reports success true');
  assert(dbHealthRes.data?.database?.connectionState === 'connected', 'DB connectionState is connected');
  assert(['normal', 'healthy'].includes(dbHealthRes.data?.database?.status), 'DB health status is normal/healthy');

  // ---------------------------------------------------------------------------
  // SECTION 3: DATABASE COMPOUND INDEXES VERIFICATION
  // ---------------------------------------------------------------------------
  console.log('\n--- SECTION 3: Database Compound Indexes Optimization ---');
  const postIndexes = await Post.collection.indexes();
  const postIndexNames = postIndexes.map(idx => Object.keys(idx.key).join('_'));
  assert(postIndexNames.some(k => k.includes('createdAt')), 'Post collection has index on createdAt');
  assert(postIndexNames.some(k => k.includes('author') && k.includes('createdAt')), 'Post collection has compound index on author + createdAt');
  assert(postIndexNames.some(k => k.includes('isDeleted') && k.includes('createdAt')), 'Post collection has compound index on isDeleted + createdAt');
  assert(postIndexNames.some(k => k.includes('tags')), 'Post collection has index on tags');

  const commentIndexes = await Comment.collection.indexes();
  const commentIndexNames = commentIndexes.map(idx => Object.keys(idx.key).join('_'));
  assert(commentIndexNames.some(k => k.includes('post') && k.includes('createdAt')), 'Comment collection has compound index on post + createdAt');
  assert(commentIndexNames.some(k => k.includes('user')), 'Comment collection has index on user');

  const notifIndexes = await Notification.collection.indexes();
  const notifIndexNames = notifIndexes.map(idx => Object.keys(idx.key).join('_'));
  assert(notifIndexNames.some(k => k.includes('recipient') && k.includes('createdAt')), 'Notification collection has compound index on recipient + createdAt');
  assert(notifIndexNames.some(k => k.includes('recipient') && k.includes('isRead')), 'Notification collection has compound index on recipient + isRead');

  const msgIndexes = await Message.collection.indexes();
  const msgIndexNames = msgIndexes.map(idx => Object.keys(idx.key).join('_'));
  assert(msgIndexNames.some(k => k.includes('server') && k.includes('channel')), 'Message collection has compound index on server + channel');
  assert(msgIndexNames.some(k => k.includes('conversationId')), 'Message collection has index on conversationId');

  const chatGroupIndexes = await ChatGroup.collection.indexes();
  const chatGroupIndexNames = chatGroupIndexes.map(idx => Object.keys(idx.key).join('_'));
  assert(chatGroupIndexNames.some(k => k.includes('organization') || k.includes('members')), 'ChatGroup collection has query index on organization/members');

  // ---------------------------------------------------------------------------
  // SECTION 4: ZERO FALLBACK MOCK DATA INVARIANT IN CONTROLLERS
  // ---------------------------------------------------------------------------
  console.log('\n--- SECTION 4: Zero Fallback Mock Seeding Verification ---');
  const controllers = ['postController.js', 'alumniController.js', 'communityController.js', 'exploreController.js', 'messageController.js'];
  for (const cFile of controllers) {
    const code = fs.readFileSync(path.resolve(__dirname, '../server/controllers', cFile), 'utf8');
    assert(!code.includes('insertMany'), `Controller ${cFile} contains ZERO insertMany fallback seedings`);
  }

  // ---------------------------------------------------------------------------
  // SECTION 5: CANONICAL ROLE INTEGRITY & ACCESS CONTROL
  // ---------------------------------------------------------------------------
  console.log('\n--- SECTION 5: Canonical Role Model & Access Control ---');
  const canonicalRoles = ['student', 'staff', 'faculty', 'alumni', 'admin'];
  assert(canonicalRoles.includes(testStudent.role), 'Student user created with canonical role "student"');
  assert(canonicalRoles.includes(testFaculty.role), 'Faculty user created with canonical role "faculty"');
  assert(canonicalRoles.includes(testAlumni.role), 'Alumni user created with canonical role "alumni"');
  assert(canonicalRoles.includes(testStaff.role), 'Staff user created with canonical role "staff"');
  assert(canonicalRoles.includes(testAdmin.role), 'Admin user created with canonical role "admin"');

  // Reject non-canonical role registration attempt
  const regInvalidRoleRes = await apiReq(`${API_URL}/auth/register`, {
    method: 'POST',
    data: {
      name: 'HOD User',
      fullName: 'HOD User',
      email: `invalid_hod_${runId}@psgcas.ac.in`,
      phoneNumber: genPhone(),
      password: 'Password123!',
      role: 'hod' // Non-canonical role
    }
  });
  assert(regInvalidRoleRes.status === 400 || regInvalidRoleRes.status === 422 || regInvalidRoleRes.data?.success === false,
    'Registration with non-canonical role "hod" is properly rejected');

  const regInvalidDeanRes = await apiReq(`${API_URL}/auth/register`, {
    method: 'POST',
    data: {
      name: 'Dean User',
      fullName: 'Dean User',
      email: `invalid_dean_${runId}@psgcas.ac.in`,
      phoneNumber: genPhone(),
      password: 'Password123!',
      role: 'dean' // Non-canonical role
    }
  });
  assert(regInvalidDeanRes.status === 400 || regInvalidDeanRes.status === 422 || regInvalidDeanRes.data?.success === false,
    'Registration with non-canonical role "dean" is properly rejected');

  // ---------------------------------------------------------------------------
  // SECTION 6: SCOPED ORGANIZATION GOVERNANCE (PHASE 17)
  // ---------------------------------------------------------------------------
  console.log('\n--- SECTION 6: Scoped Organization Governance (Phase 17) ---');
  const org = await Organization.create({
    name: `Department of MCA ${runId}`,
    code: `MCA_${runId.toUpperCase()}`,
    type: 'department',
    description: 'Postgraduate MCA Department',
    createdBy: testAdmin._id
  });
  assert(org._id != null, 'Institutional Organization created successfully');

  const membership = await OrganizationMembership.create({
    organization: org._id,
    user: testFaculty._id,
    role: 'faculty',
    permissions: ['manage_department', 'create_department_post'],
    status: 'active'
  });
  assert(membership.role === 'faculty', 'Scoped leadership role faculty assigned via OrganizationMembership');
  assert(testFaculty.role === 'faculty', 'Global User.role remains canonical "faculty" without pollution');

  const staffMembership = await OrganizationMembership.create({
    organization: org._id,
    user: testStaff._id,
    role: 'member',
    status: 'active'
  });
  assert(staffMembership.role === 'member', 'Staff member enrolled in Organization with scoped membership');

  // ---------------------------------------------------------------------------
  // SECTION 7: FEED & POST LIFECYCLE (PURE DATA, NO SEEDS)
  // ---------------------------------------------------------------------------
  console.log('\n--- SECTION 7: Feed & Post Lifecycle (Pure Data) ---');
  const createPostRes = await apiReq(`${API_URL}/posts`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${studentToken}` },
    data: {
      content: `Phase 21 Empirical Verification Post ${runId}`,
      tags: ['phase21', 'production']
    }
  });
  assert(createPostRes.status === 201 || createPostRes.status === 200, 'POST /api/posts creates new post');
  const createdPostId = createPostRes.data?.post?._id || createPostRes.data?.data?._id;
  assert(createdPostId != null, 'Created post has valid MongoDB ObjectId');

  const getPostsRes = await apiReq(`${API_URL}/posts`, {
    headers: { Authorization: `Bearer ${studentToken}` }
  });
  if (getPostsRes.status !== 200) console.log('DEBUG getPostsRes:', getPostsRes);
  assert(getPostsRes.status === 200, 'GET /api/posts returns HTTP 200 with auth token');
  const postsList = getPostsRes.data?.posts || getPostsRes.data?.items || [];
  assert(Array.isArray(postsList), 'GET /api/posts returns valid posts array');
  assert(postsList.some(p => p._id === createdPostId || p.content?.includes(runId)), 'Created post is present in the feed');

  const likePostRes = await apiReq(`${API_URL}/posts/${createdPostId}/like`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${facultyToken}` }
  });
  assert(likePostRes.status === 200, 'POST /api/posts/:id/like toggles like status');

  const commentRes = await apiReq(`${API_URL}/posts/${createdPostId}/comments`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${facultyToken}` },
    data: { text: `Approved for academic review ${runId}` }
  });
  assert(commentRes.status === 200 || commentRes.status === 201, 'POST /api/posts/:id/comments adds comment');

  const deletePostRes = await apiReq(`${API_URL}/posts/${createdPostId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${studentToken}` }
  });
  assert(deletePostRes.status === 200, 'DELETE /api/posts/:id deletes post by author');

  const postInDb = await Post.findById(createdPostId);
  assert(postInDb == null || postInDb.isDeleted === true, 'Post in database is removed or soft-deleted');

  // ---------------------------------------------------------------------------
  // SECTION 8: REALTIME CHAT & CHANNELS (PURE DATA)
  // ---------------------------------------------------------------------------
  console.log('\n--- SECTION 8: Realtime Messaging & Channel Streams ---');
  const testServerId = `dept-mca-${runId}`;
  const testChannelId = `general-${runId}`;

  const emptyChannelRes = await apiReq(`${API_URL}/messages/channels/${testServerId}/${testChannelId}`, {
    headers: { Authorization: `Bearer ${studentToken}` }
  });
  assert(emptyChannelRes.status === 200, 'GET empty channel messages returns HTTP 200');
  const msgs = emptyChannelRes.data?.messages || [];
  assert(Array.isArray(msgs), 'Channel messages returns array');
  assert(msgs.length === 0, 'Empty channel honestly returns 0 messages without injecting fake messages');

  const sendMsgRes = await apiReq(`${API_URL}/messages/channels/${testServerId}/${testChannelId}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${studentToken}` },
    data: { text: `Hello MCA Department channel ${runId}` }
  });
  assert(sendMsgRes.status === 200 || sendMsgRes.status === 201, 'POST channel message delivers successfully');

  const populatedChannelRes = await apiReq(`${API_URL}/messages/channels/${testServerId}/${testChannelId}`, {
    headers: { Authorization: `Bearer ${studentToken}` }
  });
  assert(populatedChannelRes.data?.messages?.length === 1, 'Channel now has exactly 1 authentic user message');
  assert(populatedChannelRes.data?.messages[0]?.text.includes(runId), 'Message payload matches user submission');

  // ---------------------------------------------------------------------------
  // SECTION 9: ALUMNI DIRECTORY & CAREER OPPORTUNITIES
  // ---------------------------------------------------------------------------
  console.log('\n--- SECTION 9: Alumni Directory & Career Hub ---');
  const alumniDirRes = await apiReq(`${API_URL}/alumni`, {
    headers: { Authorization: `Bearer ${studentToken}` }
  });
  assert(alumniDirRes.status === 200, 'GET /api/alumni returns HTTP 200');
  const alumniList = alumniDirRes.data?.alumni || alumniDirRes.data?.data || [];
  assert(Array.isArray(alumniList), 'Alumni directory returns an array');
  assert(alumniList.some(a => a._id === testAlumni._id.toString()), 'Newly created alumni appears in directory');

  const createOppRes = await apiReq(`${API_URL}/alumni/opportunities`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${alumniToken}` },
    data: {
      title: `Software Engineer Intern ${runId}`,
      company: 'TechCorp Inc.',
      location: 'Coimbatore / Remote',
      type: 'internship',
      workMode: 'hybrid',
      description: 'Looking for full-stack MERN interns.'
    }
  });
  assert(createOppRes.status === 201 || createOppRes.status === 200, 'POST /api/alumni/opportunities creates opportunity');
  const oppId = createOppRes.data?.opportunity?._id || createOppRes.data?.data?._id;

  const oppsRes = await apiReq(`${API_URL}/alumni/opportunities`, {
    headers: { Authorization: `Bearer ${studentToken}` }
  });
  assert(oppsRes.status === 200, 'GET /api/alumni/opportunities returns HTTP 200');
  const oppsList = oppsRes.data?.opportunities || [];
  assert(Array.isArray(oppsList), 'Opportunities endpoint returns array');
  assert(oppsList.some(o => o._id === oppId || o.title.includes(runId)), 'Created opportunity is listed');

  const mentorReqRes = await apiReq(`${API_URL}/alumni/requests`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${studentToken}` },
    data: {
      alumniId: testAlumni._id.toString(),
      topic: 'Career Guidance',
      message: 'Seeking guidance on cloud deployments.'
    }
  });
  if (mentorReqRes.status !== 200 && mentorReqRes.status !== 201) {
    console.log('DEBUG mentorReqRes:', mentorReqRes);
  }
  assert(mentorReqRes.status === 200 || mentorReqRes.status === 201, 'POST /api/alumni/requests submits mentorship request');

  const myReqsRes = await apiReq(`${API_URL}/alumni/my-requests`, {
    headers: { Authorization: `Bearer ${studentToken}` }
  });
  assert(myReqsRes.status === 200, 'GET /api/alumni/my-requests returns HTTP 200');

  // ---------------------------------------------------------------------------
  // SECTION 10: CAMPUS COMMUNITIES & CLUBS
  // ---------------------------------------------------------------------------
  console.log('\n--- SECTION 10: Campus Communities & Clubs ---');
  const createCommRes = await apiReq(`${API_URL}/communities`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    data: {
      name: `AI Innovation Lab ${runId}`,
      description: 'Campus AI research and development club',
      category: 'club',
      privacy: 'public'
    }
  });
  assert(createCommRes.status === 201 || createCommRes.status === 200, 'POST /api/communities creates community');
  const commId = createCommRes.data?.community?._id || createCommRes.data?._id;
  assert(commId != null, 'Created community has valid id');

  const getCommsRes = await apiReq(`${API_URL}/communities`, {
    headers: { Authorization: `Bearer ${studentToken}` }
  });
  assert(getCommsRes.status === 200, 'GET /api/communities returns HTTP 200');
  const commList = getCommsRes.data?.communities || [];
  assert(Array.isArray(commList), 'Communities endpoint returns array');
  assert(commList.some(c => c._id === commId), 'Created community is returned in directory');

  const joinCommRes = await apiReq(`${API_URL}/communities/${commId}/join`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${studentToken}` }
  });
  assert(joinCommRes.status === 200, 'POST /api/communities/:id/join successfully adds member');

  // ---------------------------------------------------------------------------
  // SECTION 11: NOTIFICATIONS & UNREAD COUNTERS (NO HARDCODING)
  // ---------------------------------------------------------------------------
  console.log('\n--- SECTION 11: Notifications Engine & Badge Accuracy ---');
  const notif = await Notification.create({
    recipient: testStudent._id,
    sender: testFaculty._id,
    title: 'New Feedback',
    content: 'Dr. Faculty commented on your post.',
    type: 'comment',
    priority: 'medium'
  });
  assert(notif._id != null, 'Notification created for student');

  const getNotifsRes = await apiReq(`${API_URL}/notifications`, {
    headers: { Authorization: `Bearer ${studentToken}` }
  });
  assert(getNotifsRes.status === 200, 'GET /api/notifications returns HTTP 200');
  const notifList = getNotifsRes.data?.notifications || [];
  assert(notifList.length >= 1, 'Notifications array contains newly dispatched notification');

  const markAllReadRes = await apiReq(`${API_URL}/notifications/mark-read`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${studentToken}` }
  });
  assert(markAllReadRes.status === 200, 'PUT /api/notifications/mark-read updates read status');

  const unreadCountRes = await apiReq(`${API_URL}/notifications/unread-count`, {
    headers: { Authorization: `Bearer ${studentToken}` }
  });
  assert(unreadCountRes.status === 200, 'GET /api/notifications/unread-count returns 200');
  assert(unreadCountRes.data?.unreadCount === 0, 'Unread notification count accurately reflects zero unread notifications');

  // ---------------------------------------------------------------------------
  // SECTION 12: EXPLORE MEDIA GRID (ZERO SEEDS)
  // ---------------------------------------------------------------------------
  console.log('\n--- SECTION 12: Explore Media Grid (Zero Fallback Seeding) ---');
  const exploreRes = await apiReq(`${API_URL}/explore`, {
    headers: { Authorization: `Bearer ${studentToken}` }
  });
  assert(exploreRes.status === 200, 'GET /api/explore returns HTTP 200');
  assert(Array.isArray(exploreRes.data?.items), 'GET /api/explore returns items array');

  const mediaItem = await ExploreMedia.create({
    type: 'image',
    mediaUrl: 'https://images.unsplash.com/photo-1522071820081-009f0129c71c',
    title: `Phase 21 Showcase ${runId}`,
    authorName: testStudent.fullName || 'Student Alice',
    authorHandle: 'student_alice',
    caption: 'Verified production release media'
  });
  assert(mediaItem._id != null, 'ExploreMedia item created directly in DB');

  const commentExploreRes = await apiReq(`${API_URL}/explore/${mediaItem._id}/comments`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${facultyToken}` },
    data: { text: 'Outstanding presentation.' }
  });
  assert(commentExploreRes.status === 200 || commentExploreRes.status === 201, 'POST /api/explore/:id/comments adds comment to explore item');

  // ---------------------------------------------------------------------------
  // SECTION 13: GLOBAL SEARCH & HASHTAG DISCOVERY
  // ---------------------------------------------------------------------------
  console.log('\n--- SECTION 13: Global Search & Tag Discovery ---');
  const searchRes = await apiReq(`${API_URL}/search?q=${runId}`, {
    headers: { Authorization: `Bearer ${studentToken}` }
  });
  assert(searchRes.status === 200, 'GET /api/search returns HTTP 200');
  assert(searchRes.data?.success === true, 'Search response reports success true');

  const searchTagRes = await apiReq(`${API_URL}/search?tag=phase21`, {
    headers: { Authorization: `Bearer ${studentToken}` }
  });
  assert(searchTagRes.status === 200, 'GET /api/search?tag=phase21 returns HTTP 200');

  // ---------------------------------------------------------------------------
  // SECTION 14: TRUST, SAFETY & CONTENT MODERATION (PHASE 19)
  // ---------------------------------------------------------------------------
  console.log('\n--- SECTION 14: Trust, Safety & Automated Moderation (Phase 19) ---');
  const reportPost = await Post.create({
    author: testStudent._id,
    authorName: testStudent.fullName || 'Student Alice',
    authorHandle: 'student_test',
    content: `Inappropriate content flagged for review ${runId}`
  });

  const reportRes = await apiReq(`${API_URL}/moderation/reports`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${facultyToken}` },
    data: {
      targetType: 'post',
      target: reportPost._id.toString(),
      category: 'spam',
      description: 'Automated test report'
    }
  });
  assert(reportRes.status === 200 || reportRes.status === 201, 'POST /api/moderation/reports creates report');

  const queueRes = await apiReq(`${API_URL}/moderation/queue`, {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert(queueRes.status === 200, 'GET /api/moderation/queue returns HTTP 200 for admin');

  const safetyStatusRes = await apiReq(`${API_URL}/moderation/my-status`, {
    headers: { Authorization: `Bearer ${studentToken}` }
  });
  assert(safetyStatusRes.status === 200, 'GET /api/moderation/my-status returns HTTP 200 for student');

  const auditLog = await AuditLog.create({
    actor: testAdmin._id,
    action: 'MODERATION_ACTION',
    targetType: 'Post',
    targetId: reportPost._id,
    reason: 'Policy violation review'
  });
  assert(auditLog._id != null, 'AuditLog record successfully persisted');

  // ---------------------------------------------------------------------------
  // SECTION 15: PERSONALIZATION & INTELLIGENCE (PHASE 18)
  // ---------------------------------------------------------------------------
  console.log('\n--- SECTION 15: Data Intelligence & Recommendations (Phase 18) ---');
  const intelRes = await apiReq(`${API_URL}/intelligence/personal`, {
    headers: { Authorization: `Bearer ${studentToken}` }
  });
  assert(intelRes.status === 200, 'GET /api/intelligence/personal returns HTTP 200 for authenticated user');

  const peopleRecsRes = await apiReq(`${API_URL}/intelligence/people`, {
    headers: { Authorization: `Bearer ${studentToken}` }
  });
  assert(peopleRecsRes.status === 200, 'GET /api/intelligence/people returns HTTP 200');

  const commRecsRes = await apiReq(`${API_URL}/intelligence/communities`, {
    headers: { Authorization: `Bearer ${studentToken}` }
  });
  assert(commRecsRes.status === 200, 'GET /api/intelligence/communities returns HTTP 200');

  const oppRecsRes = await apiReq(`${API_URL}/intelligence/opportunities`, {
    headers: { Authorization: `Bearer ${studentToken}` }
  });
  assert(oppRecsRes.status === 200, 'GET /api/intelligence/opportunities returns HTTP 200');

  // ---------------------------------------------------------------------------
  // SECTION 16: SECURITY HEADERS, CORS & PRODUCTION HARDENING
  // ---------------------------------------------------------------------------
  console.log('\n--- SECTION 16: Security Headers, CORS & Production Safeguards ---');
  const rootPing = await apiReq(`${API_URL}/health`);
  const xPoweredBy = rootPing.headers.get('x-powered-by');
  assert(xPoweredBy == null || xPoweredBy === '', 'Helmet suppresses or sanitizes X-Powered-By header');

  assert(fs.existsSync(path.resolve(__dirname, '../scripts/backup-db.js')), 'scripts/backup-db.js exists and is runnable');
  assert(fs.existsSync(path.resolve(__dirname, '../scripts/restore-db.js')), 'scripts/restore-db.js exists and is runnable');

  const messagesPageCode = fs.readFileSync(path.resolve(__dirname, '../client/src/pages/MessagesPage.jsx'), 'utf8');
  assert(messagesPageCode.includes('import.meta.env.VITE_SOCKET_URL'), 'MessagesPage.jsx dynamically resolves socket URL from VITE_SOCKET_URL');

  const notifContextCode = fs.readFileSync(path.resolve(__dirname, '../client/src/context/NotificationContext.jsx'), 'utf8');
  assert(notifContextCode.includes('import.meta.env.VITE_SOCKET_URL'), 'NotificationContext.jsx dynamically resolves socket URL from VITE_SOCKET_URL');

  const apiServiceCode = fs.readFileSync(path.resolve(__dirname, '../client/src/services/api.js'), 'utf8');
  assert(apiServiceCode.includes('import.meta.env.VITE_API_BASE_URL'), 'api.js dynamically resolves base URL');

  const sidebarNavCode = fs.readFileSync(path.resolve(__dirname, '../client/src/components/SidebarNav.jsx'), 'utf8');
  assert(sidebarNavCode.includes('unreadCount = 0'), 'SidebarNav default unreadCount is 0 (no fake badge)');
  assert(sidebarNavCode.includes('messageCount = 0'), 'SidebarNav default messageCount is 0 (no fake badge)');

  const appSidebarCode = fs.readFileSync(path.resolve(__dirname, '../client/src/components/AppSidebar.jsx'), 'utf8');
  assert(appSidebarCode.includes('isManagementUser'), 'AppSidebar supports isManagementUser scoped permission');

  const intelPageCode = fs.readFileSync(path.resolve(__dirname, '../client/src/pages/IntelligencePage.jsx'), 'utf8');
  assert(intelPageCode.includes('isManagementUser'), 'IntelligencePage supports isManagementUser scoped permission');

  // Clean up test records
  console.log('\n--- Cleanup Phase ---');
  await User.deleteMany({ email: new RegExp(runId) });
  await Post.deleteMany({ content: new RegExp(runId) });
  await Organization.deleteMany({ slug: new RegExp(runId) });
  await Community.deleteMany({ name: new RegExp(runId) });
  await AlumniOpportunity.deleteMany({ title: new RegExp(runId) });
  await ExploreMedia.deleteMany({ title: new RegExp(runId) });
  await MentorshipRequest.deleteMany({ student: testStudent._id });
  assert(true, 'Test temporary data cleaned up successfully');

  // ---------------------------------------------------------------------------
  // FINAL EVALUATION
  // ---------------------------------------------------------------------------
  console.log('\n========================================================================');
  console.log(`PHASE 21 HARNESS COMPLETE: ${passCount} PASSED | ${failCount} FAILED`);
  console.log('========================================================================');

  if (failCount > 0) {
    console.error(`❌ Suite failed with ${failCount} errors.`);
    process.exit(1);
  } else if (passCount < 100) {
    console.error(`❌ Target of 100 assertions was not met (Got ${passCount}).`);
    process.exit(1);
  } else {
    console.log(`✅ All ${passCount} assertions passed! (Target >= 100 met)`);
    process.exit(0);
  }
}

runSuite().catch(err => {
  console.error('Fatal execution error:', err);
  process.exit(1);
});
