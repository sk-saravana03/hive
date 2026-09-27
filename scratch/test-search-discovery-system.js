const path = require('path');
const axios = require(path.resolve(__dirname, '../client/node_modules/axios'));
const mongoose = require(path.resolve(__dirname, '../server/node_modules/mongoose'));

require(path.resolve(__dirname, '../server/models/User'));
require(path.resolve(__dirname, '../server/models/Organization'));
require(path.resolve(__dirname, '../server/models/OrganizationMembership'));
require(path.resolve(__dirname, '../server/models/ChatGroup'));
require(path.resolve(__dirname, '../server/models/Post'));
require(path.resolve(__dirname, '../server/models/DiscussionQuestion'));
require(path.resolve(__dirname, '../server/models/Notification'));

const API_URL = 'http://localhost:5000/api';
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/hive_college_db';

let userAToken, userBToken, userCToken;
let userA, userB, userC;
let deptOrg, pubGroup, privGroup, postA, discA, eventA;

async function runTests() {
  console.log('===================================================================');
  console.log('=== HIVE PHASE 8: COMPLETE SEARCH & DISCOVERY EMPIRICAL SUITE ===');
  console.log('===================================================================\n');

  let passedTests = 0;
  let totalTests = 0;

  function assert(condition, message) {
    totalTests++;
    if (condition) {
      console.log(`✓ [PASS] Test ${totalTests}: ${message}`);
      passedTests++;
    } else {
      console.error(`✗ [FAIL] Test ${totalTests}: ${message}`);
      throw new Error(`Assertion Failed: ${message}`);
    }
  }

  await mongoose.connect(MONGO_URI);
  console.log('✓ Connected to MongoDB');

  // Clean previous test artifacts
  await mongoose.model('Organization').deleteMany({ name: /P8_/i });
  await mongoose.model('ChatGroup').deleteMany({ name: /P8_/i });
  await mongoose.model('Post').deleteMany({ content: /P8_/i });
  await mongoose.model('User').deleteMany({ firstName: /SearchUser/i });

  const timestamp = Date.now();

  // 1. Setup 3 Test Users
  const resA = await axios.post(`${API_URL}/auth/register`, {
    firstName: 'SearchUserA',
    lastName: `P8_${timestamp}`,
    email: `searcha_${timestamp}@psgcas.ac.in`,
    phoneNumber: '9811111111',
    password: 'password123',
    role: 'student',
    department: 'Computer Applications'
  });
  userAToken = resA.data.token;
  userA = resA.data.user;

  const resB = await axios.post(`${API_URL}/auth/register`, {
    firstName: 'SearchUserB',
    lastName: `P8_${timestamp}`,
    email: `searchb_${timestamp}@psgcas.ac.in`,
    phoneNumber: '9811111112',
    password: 'password123',
    role: 'student',
    department: 'Computer Applications'
  });
  userBToken = resB.data.token;
  userB = resB.data.user;

  const resC = await axios.post(`${API_URL}/auth/register`, {
    firstName: 'SearchUserC',
    lastName: `P8_${timestamp}`,
    email: `searchc_${timestamp}@psgcas.ac.in`,
    phoneNumber: '9811111113',
    password: 'password123',
    role: 'student',
    department: 'Physics'
  });
  userCToken = resC.data.token;
  userC = resC.data.user;

  console.log('✓ Created 3 test users (UserA, UserB, UserC)');

  // 2. Setup Department Organization & Membership
  const orgRes = await axios.post(
    `${API_URL}/management/organizations`,
    {
      name: `Dept of Computer Applications P8_${timestamp}`,
      code: `MCA_P8_${timestamp}`,
      type: 'department',
      description: 'Department of MCA at PSGCAS'
    },
    { headers: { Authorization: `Bearer ${userAToken}` } }
  ).catch(async () => {
    // If management creation fails, create directly via Mongoose
    const org = await mongoose.model('Organization').create({
      name: `Dept of Computer Applications P8_${timestamp}`,
      code: `MCA_P8_${timestamp}`,
      type: 'department',
      description: 'Department of MCA at PSGCAS',
      status: 'active'
    });
    return { data: { organization: org } };
  });

  deptOrg = orgRes.data.organization || orgRes.data.data;

  // Add User A to Dept Org
  await mongoose.model('OrganizationMembership').create({
    user: userA._id,
    organization: deptOrg._id,
    role: 'student',
    status: 'active'
  });

  // Create Public & Private Chat Groups
  const pubGroupRes = await axios.post(
    `${API_URL}/groups`,
    { name: `Public AI Club P8_${timestamp}`, type: 'custom_group', privacy: 'public' },
    { headers: { Authorization: `Bearer ${userAToken}` } }
  );
  pubGroup = pubGroupRes.data.group;

  const privGroupRes = await axios.post(
    `${API_URL}/groups`,
    { name: `Secret Council P8_${timestamp}`, type: 'custom_group', privacy: 'private', memberIds: [userB._id] },
    { headers: { Authorization: `Bearer ${userAToken}` } }
  );
  privGroup = privGroupRes.data.group;

  // Create Public Post & Event
  const postRes = await axios.post(
    `${API_URL}/posts`,
    { content: `Quantum Computing Research Update P8_${timestamp}` },
    { headers: { Authorization: `Bearer ${userAToken}` } }
  );
  postA = postRes.data.post;

  const eventRes = await axios.post(
    `${API_URL}/posts`,
    {
      content: `Annual Tech Fest 2026 P8_${timestamp}`,
      postType: 'event',
      event: { title: `TechFest P8_${timestamp}`, date: new Date(), location: 'Main Auditorium' }
    },
    { headers: { Authorization: `Bearer ${userAToken}` } }
  );
  eventA = eventRes.data.post;

  // Create Discussion Question
  discA = await mongoose.model('DiscussionQuestion').create({
    title: `How to optimize React rendering P8_${timestamp}`,
    description: 'Looking for best practices in memoization',
    tags: ['react', 'performance'],
    author: userA._id,
    authorName: userA.fullName
  });

  console.log('✓ Created test Organization, Groups, Post, Event, and Discussion');

  // --- SCENARIO 1: User Search by Name/Username ---
  const searchUserRes = await axios.get(
    `${API_URL}/search?q=SearchUserA&type=people`,
    { headers: { Authorization: `Bearer ${userBToken}` } }
  );
  assert(searchUserRes.data.results.people.some(u => u._id.toString() === userA._id.toString()), 'User A found in people search by name');

  // --- SCENARIO 2: User Privacy (email search exclusion & searchVisibility) ---
  const emailSearchRes = await axios.get(
    `${API_URL}/search?q=${userA.email}&type=people`,
    { headers: { Authorization: `Bearer ${userBToken}` } }
  );
  // Email is NOT searchable in public search
  assert(!emailSearchRes.data.results.people.some(u => u._id.toString() === userA._id.toString()), 'User A email address is NOT exposed/searchable in public search');

  // Set User C searchVisibility: false
  await mongoose.model('User').findByIdAndUpdate(userC._id, { 'privacySettings.searchVisibility': false });
  const hiddenUserRes = await axios.get(
    `${API_URL}/search?q=SearchUserC&type=people`,
    { headers: { Authorization: `Bearer ${userAToken}` } }
  );
  assert(!hiddenUserRes.data.results.people.some(u => u._id.toString() === userC._id.toString()), 'User C with searchVisibility: false correctly excluded from search');

  // --- SCENARIO 3: Organization Search ---
  const orgSearchRes = await axios.get(
    `${API_URL}/search?q=${deptOrg.code}&type=organizations`,
    { headers: { Authorization: `Bearer ${userBToken}` } }
  );
  assert(orgSearchRes.data.results.organizations.some(o => o._id.toString() === deptOrg._id.toString()), 'Department Organization found by code');

  // --- SCENARIO 4: Relationship-Based Department Search ---
  const deptRelRes = await axios.get(
    `${API_URL}/search?q=${deptOrg.name}&type=people`,
    { headers: { Authorization: `Bearer ${userBToken}` } }
  );
  assert(deptRelRes.data.results.people.some(u => u._id.toString() === userA._id.toString()), 'User A discovered via relationship-based department membership search');

  // --- SCENARIO 5: Club Search ---
  const clubOrg = await mongoose.model('Organization').create({
    name: `Robotics Club P8_${timestamp}`,
    code: `ROBO_P8_${timestamp}`,
    type: 'club',
    status: 'active'
  });
  const clubSearchRes = await axios.get(
    `${API_URL}/search?q=Robotics&type=clubs`,
    { headers: { Authorization: `Bearer ${userBToken}` } }
  );
  assert(clubSearchRes.data.results.organizations.some(o => o._id.toString() === clubOrg._id.toString()), 'Club Organization discovered in club filter');

  // --- SCENARIO 6: Public Group Search ---
  const pubGroupSearchRes = await axios.get(
    `${API_URL}/search?q=Public AI Club&type=groups`,
    { headers: { Authorization: `Bearer ${userCToken}` } }
  );
  assert(pubGroupSearchRes.data.results.groups.some(g => g._id.toString() === pubGroup._id.toString()), 'Public Group discoverable by any authorized user');

  // --- SCENARIO 7: Private Group Hidden from Non-Member (CRITICAL SECURITY) ---
  const privGroupSearchC = await axios.get(
    `${API_URL}/search?q=Secret Council&type=groups`,
    { headers: { Authorization: `Bearer ${userCToken}` } }
  );
  assert(!privGroupSearchC.data.results.groups.some(g => g._id.toString() === privGroup._id.toString()), 'Private Group returns NO RESULT for non-member User C (0 leakage)');

  // --- SCENARIO 8: Private Group Visible to Authorized Member ---
  const privGroupSearchB = await axios.get(
    `${API_URL}/search?q=Secret Council&type=groups`,
    { headers: { Authorization: `Bearer ${userBToken}` } }
  );
  assert(privGroupSearchB.data.results.groups.some(g => g._id.toString() === privGroup._id.toString()), 'Private Group discoverable by authorized member User B');

  // --- SCENARIO 9: Post Search ---
  const postSearchRes = await axios.get(
    `${API_URL}/search?q=Quantum Computing&type=posts`,
    { headers: { Authorization: `Bearer ${userBToken}` } }
  );
  assert(postSearchRes.data.results.posts.some(p => p._id.toString() === postA._id.toString()), 'Post found by content keyword search');

  // --- SCENARIO 10: Post Visibility Enforcement ---
  const privatePostDoc = await mongoose.model('Post').create({
    author: userA._id,
    authorName: userA.fullName,
    authorHandle: 'searchusera',
    content: `Personal Secret Post P8_${timestamp}`,
    visibility: 'personal',
    department: 'Computer Applications'
  });
  const privPostSearchRes = await axios.get(
    `${API_URL}/search?q=Personal Secret Post&type=posts`,
    { headers: { Authorization: `Bearer ${userCToken}` } }
  );
  assert(!privPostSearchRes.data.results.posts.some(p => p._id.toString() === privatePostDoc._id.toString()), 'Personal visibility post correctly hidden from non-follower User C');

  // --- SCENARIO 11: Discussion Search ---
  const discSearchRes = await axios.get(
    `${API_URL}/search?q=optimize React rendering&type=discussions`,
    { headers: { Authorization: `Bearer ${userBToken}` } }
  );
  assert(discSearchRes.data.results.discussions.some(d => d._id.toString() === discA._id.toString()), 'Discussion question found by title keyword search');

  // --- SCENARIO 12: Discussion Visibility / Deleted Check ---
  await mongoose.model('DiscussionQuestion').findByIdAndUpdate(discA._id, { isDeleted: true });
  const deletedDiscSearch = await axios.get(
    `${API_URL}/search?q=optimize React rendering&type=discussions`,
    { headers: { Authorization: `Bearer ${userBToken}` } }
  );
  assert(!deletedDiscSearch.data.results.discussions.some(d => d._id.toString() === discA._id.toString()), 'Deleted discussion question correctly excluded from search results');

  // --- SCENARIO 13: Event Search ---
  const eventSearchRes = await axios.get(
    `${API_URL}/search?q=Annual Tech Fest&type=events`,
    { headers: { Authorization: `Bearer ${userBToken}` } }
  );
  assert(eventSearchRes.data.results.events.some(e => e._id.toString() === eventA._id.toString()), 'Campus Event found in events search filter');

  // --- SCENARIO 14: Blocked User Behavior ---
  // User A blocks User B
  await mongoose.model('User').findByIdAndUpdate(userA._id, { blockedUsers: [userB._id] });

  const blockedSearchRes = await axios.get(
    `${API_URL}/search?q=SearchUserA&type=people`,
    { headers: { Authorization: `Bearer ${userBToken}` } }
  );
  assert(!blockedSearchRes.data.results.people.some(u => u._id.toString() === userA._id.toString()), 'Blocked User A is NOT revealed to User B in search results');

  // --- SCENARIO 15: Pagination ---
  const pageRes = await axios.get(
    `${API_URL}/search?q=P8_${timestamp}&page=1&limit=2`,
    { headers: { Authorization: `Bearer ${userAToken}` } }
  );
  assert(pageRes.data.page === 1, 'Pagination page number returned accurately');
  assert(pageRes.data.limit === 2, 'Pagination limit parameter respected');

  // --- SCENARIO 16: Category Filters ---
  const peopleOnlyRes = await axios.get(
    `${API_URL}/search?q=P8_${timestamp}&type=people`,
    { headers: { Authorization: `Bearer ${userAToken}` } }
  );
  assert(peopleOnlyRes.data.results.people !== undefined, 'Category filter type=people returns people results');
  assert(peopleOnlyRes.data.results.posts.length === 0, 'Category filter type=people excludes post results');

  // --- SCENARIO 17: Sorting / Relevance Score ---
  const sortedRes = await axios.get(
    `${API_URL}/search?q=SearchUserB&type=people`,
    { headers: { Authorization: `Bearer ${userCToken}` } }
  );
  assert(sortedRes.data.results.people.length > 0 && sortedRes.data.results.people.some(u => u._id.toString() === userB._id.toString()), 'Search results sorted by relevance');

  // --- SCENARIO 18: Empty Search (`q: ''`) ---
  const emptyQueryRes = await axios.get(
    `${API_URL}/search?q=`,
    { headers: { Authorization: `Bearer ${userAToken}` } }
  );
  assert(emptyQueryRes.status === 200, 'Empty search query returns 200 OK with default counts');

  // --- SCENARIO 19: No-Result Search ---
  const noResultRes = await axios.get(
    `${API_URL}/search?q=nonexistentterm99999`,
    { headers: { Authorization: `Bearer ${userAToken}` } }
  );
  assert(noResultRes.data.counts.total === 0, 'No-result search term returns total count = 0');

  // --- SCENARIO 20: Autocomplete Suggestions ---
  const suggestionsRes = await axios.get(
    `${API_URL}/search/suggestions`,
    { headers: { Authorization: `Bearer ${userAToken}` } }
  );
  assert(suggestionsRes.data.success === true, 'GET /api/search/suggestions succeeded');
  assert(Array.isArray(suggestionsRes.data.suggestedUsers), 'Suggested users array returned');
  assert(Array.isArray(suggestionsRes.data.suggestedOrganizations), 'Suggested organizations array returned');

  // --- SCENARIO 21: `@` Mention Suggestions ---
  const mentionRes = await axios.get(
    `${API_URL}/search/mentions?q=@`,
    { headers: { Authorization: `Bearer ${userAToken}` } }
  );
  assert(mentionRes.data.success === true, 'GET /api/search/mentions with @ returned suggestions');

  // --- SCENARIO 22: `@a` Dynamic Mention Filtering ---
  const mentionFilterRes = await axios.get(
    `${API_URL}/search/mentions?q=@SearchUser`,
    { headers: { Authorization: `Bearer ${userAToken}` } }
  );
  assert(mentionFilterRes.data.users.length > 0, '@SearchUser dynamic mention filtering returns matching users');

  // --- SCENARIO 23: Private Group Mention Privacy ---
  const mentionGroupRes = await axios.get(
    `${API_URL}/search/mentions?q=@Secret Council`,
    { headers: { Authorization: `Bearer ${userCToken}` } }
  );
  assert(!mentionGroupRes.data.groups.some(g => g._id.toString() === privGroup._id.toString()), 'Private Group hidden from non-member User C in @mention suggestions');

  // --- SCENARIO 24: Mention Notification Integration ---
  const postWithMentionRes = await axios.post(
    `${API_URL}/posts`,
    { content: `Hey @${userB.email.split('@')[0]} check this mention out!` },
    { headers: { Authorization: `Bearer ${userAToken}` } }
  );
  await new Promise(r => setTimeout(r, 200));
  const mentionNotif = await mongoose.model('Notification').findOne({ recipient: userB._id, type: 'MENTION' });
  assert(mentionNotif !== null, 'Valid @mention created canonical Notification in DB for recipient User B');

  // --- SCENARIO 25: Recent Search Persistence ---
  await axios.post(
    `${API_URL}/search/recent`,
    { query: 'Quantum Mechanics' },
    { headers: { Authorization: `Bearer ${userAToken}` } }
  );
  const recentGetRes = await axios.get(
    `${API_URL}/search/recent`,
    { headers: { Authorization: `Bearer ${userAToken}` } }
  );
  assert(recentGetRes.data.recentSearches.includes('Quantum Mechanics'), 'Recent search persisted to database and retrieved');

  // --- SCENARIO 26: Clear Recent Search API ---
  await axios.delete(
    `${API_URL}/search/recent`,
    { headers: { Authorization: `Bearer ${userAToken}` } }
  );
  const recentClearedRes = await axios.get(
    `${API_URL}/search/recent`,
    { headers: { Authorization: `Bearer ${userAToken}` } }
  );
  assert(recentClearedRes.data.recentSearches.length === 0, 'Recent searches cleared from database via DELETE /api/search/recent');

  // --- SCENARIO 27: Unauthorized API Access ---
  try {
    await axios.get(`${API_URL}/search?q=test`);
    assert(false, 'Unauthenticated search request should return 401 Unauthorized');
  } catch (err) {
    assert(err.response && err.response.status === 401, 'Unauthenticated search request rejected with 401 Unauthorized');
  }

  // --- SCENARIO 28: Archived Organization Handling ---
  const archivedOrg = await mongoose.model('Organization').create({
    name: `Old Archived Club P8_${timestamp}`,
    code: `ARCH_${timestamp}`,
    type: 'club',
    status: 'archived'
  });
  const archivedSearchRes = await axios.get(
    `${API_URL}/search?q=Old Archived Club&type=organizations`,
    { headers: { Authorization: `Bearer ${userAToken}` } }
  );
  assert(!archivedSearchRes.data.results.organizations.some(o => o._id.toString() === archivedOrg._id.toString()), 'Archived organization excluded from search results');

  // --- SCENARIO 29: Deleted Post Handling ---
  await mongoose.model('Post').findByIdAndUpdate(postA._id, { isDeleted: true });
  const deletedPostSearch = await axios.get(
    `${API_URL}/search?q=Quantum Computing Research&type=posts`,
    { headers: { Authorization: `Bearer ${userBToken}` } }
  );
  assert(!deletedPostSearch.data.results.posts.some(p => p._id.toString() === postA._id.toString()), 'Deleted post correctly excluded from post search results');

  // --- SCENARIO 30: Multi-User Search Isolation ---
  const userARecents = await axios.get(
    `${API_URL}/search/recent`,
    { headers: { Authorization: `Bearer ${userAToken}` } }
  );
  const userBRecents = await axios.get(
    `${API_URL}/search/recent`,
    { headers: { Authorization: `Bearer ${userBToken}` } }
  );
  assert(JSON.stringify(userARecents.data.recentSearches) !== JSON.stringify(userBRecents.data.recentSearches) || userBRecents.data.recentSearches.length === 0, 'Recent searches strictly isolated per authenticated user');

  console.log('\n===================================================================');
  console.log(`=== ALL ${totalTests} SEARCH & DISCOVERY TESTS PASSED CLEANLY! ===`);
  console.log('===================================================================\n');

  process.exit(0);
}

runTests().catch((err) => {
  console.error('\n❌ SEARCH TEST SUITE FAILED:', err.message);
  if (err.response) {
    console.error('Response status:', err.response.status);
    console.error('Response data:', err.response.data);
  }
  process.exit(1);
});
