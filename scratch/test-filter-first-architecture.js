const path = require('path');
const axios = require(path.resolve(__dirname, '../client/node_modules/axios'));
const mongoose = require(path.resolve(__dirname, '../server/node_modules/mongoose'));
const jwt = require(path.resolve(__dirname, '../server/node_modules/jsonwebtoken'));

require(path.resolve(__dirname, '../server/models/User'));
require(path.resolve(__dirname, '../server/models/Organization'));
require(path.resolve(__dirname, '../server/models/Post'));
require(path.resolve(__dirname, '../server/models/DiscussionQuestion'));

const MONGO_URI = 'mongodb://127.0.0.1:27017/hive_college_db';
const API_URL = 'http://localhost:5000/api';
const JWT_SECRET = process.env.JWT_SECRET || 'hive_jwt_secret_dev_key_2026_super_secure';

const assert = (condition, msg) => {
  if (!condition) {
    console.error(`\n❌ ASSERTION FAILED: ${msg}`);
    throw new Error(msg);
  }
  console.log(`✓ [PASS] ${msg}`);
};

async function runFilterFirstTests() {
  console.log('===================================================================');
  console.log('=== HIVE: SEARCH FILTER-FIRST ARCHITECTURE VERIFICATION SUITE ===');
  console.log('===================================================================\n');

  await mongoose.connect(MONGO_URI);
  console.log('✓ Connected to MongoDB');

  const timestamp = Date.now();

  // Create a test user for auth via API
  const regRes = await axios.post(`${API_URL}/auth/register`, {
    firstName: 'Filter',
    lastName: `Tester_${timestamp}`,
    email: `filteruser_${timestamp}@psgcas.ac.in`,
    phoneNumber: '9876543210',
    password: 'Password123!',
    role: 'student',
    department: 'Computer Science'
  });

  const authToken = regRes.data.token;
  const testUser = regRes.data.user || regRes.data.data?.user;
  const authHeaders = { headers: { Authorization: `Bearer ${authToken}` } };

  // Seed data across categories and types:
  // 1. People: Alumni and Student
  const alumniUser = await mongoose.model('User').create({
    fullName: `Alumni Alice_${timestamp}`,
    username: `alice_alum_${timestamp}`,
    email: `alice_${timestamp}@hive.edu`,
    phoneNumber: '9876543211',
    password: 'Password123!',
    role: 'alumni',
    isActive: true,
    'privacySettings.searchVisibility': true
  });

  const studentUser = await mongoose.model('User').create({
    fullName: `Student Bob_${timestamp}`,
    username: `bob_student_${timestamp}`,
    email: `bob_${timestamp}@hive.edu`,
    phoneNumber: '9876543212',
    password: 'Password123!',
    role: 'student',
    isActive: true,
    'privacySettings.searchVisibility': true
  });

  // 2. Communities: Department and Club
  const deptOrg = await mongoose.model('Organization').create({
    name: `Dept of Astronomy_${timestamp}`,
    code: `ASTRO_${timestamp}`,
    type: 'department',
    status: 'active'
  });

  const clubOrg = await mongoose.model('Organization').create({
    name: `Astronomy Stargazers Club_${timestamp}`,
    code: `STAR_${timestamp}`,
    type: 'club',
    status: 'active'
  });

  // 3. Posts: Video post, Text post, Event post
  const videoPost = await mongoose.model('Post').create({
    author: testUser._id,
    authorName: testUser.fullName,
    authorHandle: testUser.username,
    content: `Observing the Lunar Eclipse video tutorial_${timestamp}`,
    postType: 'video',
    videoUrl: 'https://hive.storage/video/eclipse.mp4',
    isDeleted: false,
    isArchived: false
  });

  const textPost = await mongoose.model('Post').create({
    author: testUser._id,
    authorName: testUser.fullName,
    authorHandle: testUser.username,
    content: `Stargazing theoretical notes and physics concepts_${timestamp}`,
    postType: 'general',
    isDeleted: false,
    isArchived: false
  });

  const eventPost = await mongoose.model('Post').create({
    author: testUser._id,
    authorName: testUser.fullName,
    authorHandle: testUser.username,
    content: `Annual Astronomy Night 2026_${timestamp}`,
    postType: 'event',
    event: {
      title: `StarParty_${timestamp}`,
      startDateTime: new Date(Date.now() + 86400000),
      endDateTime: new Date(Date.now() + 172800000),
      status: 'upcoming'
    },
    isDeleted: false,
    isArchived: false
  });

  // 4. Discussion Question (MUST BE EXCLUDED from normal search)
  const discQuestion = await mongoose.model('DiscussionQuestion').create({
    title: `Astronomy telescope questions_${timestamp}`,
    description: 'Which lens is best for lunar observation?',
    tags: ['astronomy', 'telescope'],
    author: testUser._id,
    authorName: testUser.fullName
  });

  console.log('✓ Seeded comprehensive test entities across People, Communities, Posts (including Events), and Discussions\n');

  try {
    // -------------------------------------------------------------------------
    // TEST 1: Filter-only Communities -> Department (Empty query)
    // -------------------------------------------------------------------------
    const deptFilterRes = await axios.get(
      `${API_URL}/search?q=&category=communities&type=department&limit=50`,
      authHeaders
    );
    assert(deptFilterRes.status === 200, 'Communities -> Department with empty query returns 200 OK');
    assert(deptFilterRes.data.success === true, 'Success flag is true');
    assert(Array.isArray(deptFilterRes.data.results.communities), 'communities results is an array');
    assert(
      deptFilterRes.data.results.communities.length > 0 &&
      deptFilterRes.data.results.communities.every(c => c.type === 'department'),
      'Filter-only: 100% of returned items under Department filter are departments'
    );
    assert(
      deptFilterRes.data.results.communities.some(c => c._id.toString() === deptOrg._id.toString()),
      'Seeded Department organization is found under Communities -> Department filter'
    );
    assert(
      !deptFilterRes.data.results.communities.some(c => c._id.toString() === clubOrg._id.toString()),
      'Club organization is strictly excluded from Communities -> Department filter'
    );
    assert(
      deptFilterRes.data.results.posts.length === 0,
      'Posts are NOT returned when category=communities'
    );
    assert(
      deptFilterRes.data.results.people.length === 0,
      'People are NOT returned when category=communities'
    );

    // -------------------------------------------------------------------------
    // TEST 2: Filter-only Communities -> Club (Empty query)
    // -------------------------------------------------------------------------
    const clubFilterRes = await axios.get(
      `${API_URL}/search?q=&category=communities&type=club&limit=50`,
      authHeaders
    );
    assert(
      clubFilterRes.data.results.communities.length > 0 &&
      clubFilterRes.data.results.communities.every(c => c.type === 'club'),
      'Filter-only: 100% of returned items under Club filter are clubs'
    );
    assert(
      clubFilterRes.data.results.communities.some(c => c._id.toString() === clubOrg._id.toString()),
      'Club organization is found under Communities -> Club filter'
    );
    assert(
      !clubFilterRes.data.results.communities.some(c => c._id.toString() === deptOrg._id.toString()),
      'Department organization is strictly excluded from Communities -> Club filter'
    );

    // -------------------------------------------------------------------------
    // TEST 3: Filter-only Posts -> Video (Empty query)
    // -------------------------------------------------------------------------
    const videoFilterRes = await axios.get(
      `${API_URL}/search?q=&category=posts&type=video&limit=50`,
      authHeaders
    );
    assert(
      videoFilterRes.data.results.posts.length > 0 &&
      videoFilterRes.data.results.posts.every(p => p.postType === 'video' || p.videoUrl),
      'Filter-only: 100% of returned items under Video filter are video posts'
    );
    assert(
      videoFilterRes.data.results.posts.some(p => p._id.toString() === videoPost._id.toString()),
      'Video post is returned under Posts -> Video filter'
    );
    assert(
      !videoFilterRes.data.results.posts.some(p => p._id.toString() === textPost._id.toString()),
      'Text post is strictly excluded under Posts -> Video filter'
    );

    // -------------------------------------------------------------------------
    // TEST 4: Filter-only Posts -> Event (Empty query)
    // -------------------------------------------------------------------------
    const eventFilterRes = await axios.get(
      `${API_URL}/search?q=&category=posts&type=event&limit=50`,
      authHeaders
    );
    assert(
      eventFilterRes.data.results.posts.length > 0 &&
      eventFilterRes.data.results.posts.every(p => p.postType === 'event' || p.event?.title),
      'Filter-only: 100% of returned items under Event filter are event posts'
    );
    assert(
      eventFilterRes.data.results.posts.some(p => p._id.toString() === eventPost._id.toString()),
      'Event post is returned under Posts -> Event filter'
    );
    assert(
      !eventFilterRes.data.results.posts.some(p => p._id.toString() === textPost._id.toString()),
      'Text post is strictly excluded under Posts -> Event filter'
    );

    // -------------------------------------------------------------------------
    // TEST 5: Filter-only People -> Alumni (Empty query)
    // -------------------------------------------------------------------------
    const alumniFilterRes = await axios.get(
      `${API_URL}/search?q=&category=people&role=alumni&limit=50`,
      authHeaders
    );
    assert(
      alumniFilterRes.data.results.people.length > 0 &&
      alumniFilterRes.data.results.people.every(u => u.role === 'alumni'),
      'Filter-only: 100% of returned items under Alumni filter are alumni'
    );
    assert(
      alumniFilterRes.data.results.people.some(u => u._id.toString() === alumniUser._id.toString()),
      'Alumni user is returned under People -> Alumni filter'
    );
    assert(
      !alumniFilterRes.data.results.people.some(u => u._id.toString() === studentUser._id.toString()),
      'Student user is strictly excluded under People -> Alumni filter'
    );

    // -------------------------------------------------------------------------
    // TEST 6: Search + Filter combined in one backend query
    // -------------------------------------------------------------------------
    const searchAndFilterRes = await axios.get(
      `${API_URL}/search?q=Astronomy&category=communities&type=club`,
      authHeaders
    );
    assert(
      searchAndFilterRes.data.results.communities.some(c => c._id.toString() === clubOrg._id.toString()),
      'Search + Filter: Astronomy Club found matching both query and club filter'
    );
    assert(
      !searchAndFilterRes.data.results.communities.some(c => c._id.toString() === deptOrg._id.toString()),
      'Search + Filter: Astronomy Dept excluded because type is club'
    );

    // -------------------------------------------------------------------------
    // TEST 7: Accurate Result Counts for Filtered Data
    // -------------------------------------------------------------------------
    assert(
      typeof searchAndFilterRes.data.counts.communities === 'number' && searchAndFilterRes.data.counts.communities > 0,
      'counts.communities represents filtered count'
    );
    assert(
      searchAndFilterRes.data.counts.total === searchAndFilterRes.data.counts.communities,
      'counts.total equals active category count when filtered'
    );

    // -------------------------------------------------------------------------
    // TEST 8: Server-side Sorting
    // -------------------------------------------------------------------------
    const newestPeopleRes = await axios.get(
      `${API_URL}/search?category=people&sort=newest`,
      authHeaders
    );
    const newestPeople = newestPeopleRes.data.results.people;
    if (newestPeople.length >= 2) {
      const isNewestSorted = new Date(newestPeople[0].createdAt) >= new Date(newestPeople[1].createdAt);
      assert(isNewestSorted, 'People results correctly sorted newest-first by server');
    }

    const nameAscPeopleRes = await axios.get(
      `${API_URL}/search?category=people&sort=name_asc`,
      authHeaders
    );
    const nameAscPeople = nameAscPeopleRes.data.results.people;
    if (nameAscPeople.length >= 2) {
      const isNameAscSorted = nameAscPeople[0].fullName.localeCompare(nameAscPeople[1].fullName) <= 0;
      assert(isNameAscSorted, 'People results correctly sorted A-Z by server');
    }

    // -------------------------------------------------------------------------
    // TEST 9: Server-side Pagination After Filtering
    // -------------------------------------------------------------------------
    const page1Res = await axios.get(
      `${API_URL}/search?category=communities&type=department&page=1&limit=1`,
      authHeaders
    );
    assert(page1Res.data.results.communities.length === 1, 'Page 1 limit 1 returns exactly 1 item');
    assert(page1Res.data.page === 1, 'Page 1 metadata returned accurately');

    // -------------------------------------------------------------------------
    // TEST 10: Strict Exclusion of Discussions from Generic Search
    // -------------------------------------------------------------------------
    const allSearchRes = await axios.get(
      `${API_URL}/search?q=Astronomy&category=all`,
      authHeaders
    );
    const allItems = allSearchRes.data.results.all || [];
    assert(
      !allItems.some(item => item._id.toString() === discQuestion._id.toString() || item.tags?.includes('telescope')),
      'Discussions are NEVER returned in generic search (All category)'
    );

    const postSearchRes = await axios.get(
      `${API_URL}/search?q=Astronomy&category=posts`,
      authHeaders
    );
    assert(
      !postSearchRes.data.results.posts.some(item => item._id.toString() === discQuestion._id.toString()),
      'Discussions are NEVER returned in Posts search category'
    );

    console.log('\n===================================================================');
    console.log('=== ALL FILTER-FIRST ARCHITECTURE TESTS PASSED SUCCESSFULLY! ===');
    console.log('===================================================================\n');
  } finally {
    // Cleanup seeded records
    await mongoose.model('User').deleteMany({ _id: { $in: [testUser._id, alumniUser._id, studentUser._id] } });
    await mongoose.model('Organization').deleteMany({ _id: { $in: [deptOrg._id, clubOrg._id] } });
    await mongoose.model('Post').deleteMany({ _id: { $in: [videoPost._id, textPost._id, eventPost._id] } });
    await mongoose.model('DiscussionQuestion').deleteMany({ _id: discQuestion._id });
    await mongoose.disconnect();
  }
}

runFilterFirstTests().catch((err) => {
  console.error('Test Suite Failed:', err);
  process.exit(1);
});
