const BASE_URL = 'http://localhost:5000/api';

async function runTests() {
  console.log('====================================================');
  console.log('🧪 RUNNING HIVE ADVANCED SEARCH VERIFICATION SUITE');
  console.log('====================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(`  ✅ PASS: ${message}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL: ${message}`);
      failed++;
    }
  }

  let authToken = '';

  // Setup test user
  const ts = Date.now();
  const regRes = await fetch(`${BASE_URL}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      firstName: 'AdvSearch',
      lastName: `Tester_${ts}`,
      email: `advsearch_${ts}@psgcas.ac.in`,
      phoneNumber: '9888888888',
      password: 'password123',
      role: 'student',
      department: 'Computer Applications'
    })
  });
  const regData = await regRes.json();
  if (regData.token) {
    authToken = regData.token;
    console.log('✓ Registered test user and obtained auth token\n');
  } else {
    console.error('Failed to register user:', regData);
  }

  async function apiGet(endpoint, params = {}) {
    const url = new URL(`${BASE_URL}${endpoint}`);
    Object.keys(params).forEach(k => {
      if (params[k] !== undefined && params[k] !== null) {
        url.searchParams.append(k, params[k]);
      }
    });
    const headers = {};
    if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
    const res = await fetch(url.toString(), { headers });
    const data = await res.json();
    return { status: res.status, data };
  }

  try {
    // 1. Unfiltered search: People, Communities, Posts returned, NO discussions
    console.log('Test 1: Global Search (Category: All) - Returns People, Communities, Posts; 0 Discussions');
    const resAll = await apiGet('/search', { q: 'a' });
    assert(resAll.data.success === true, 'Response success is true');
    assert(resAll.data.category === 'all', 'Default category normalized to all');
    assert(Array.isArray(resAll.data.results.people), 'Results contain people array');
    assert(Array.isArray(resAll.data.results.communities), 'Results contain communities array');
    assert(Array.isArray(resAll.data.results.posts), 'Results contain posts array');
    assert(
      !resAll.data.results.discussions || resAll.data.results.discussions.length === 0,
      'Discussions array is empty in global search'
    );
    assert(resAll.data.counts.discussions === 0, 'Discussions count is 0 in global search');

    // 2. Category: Posts - only posts returned, post filters work
    console.log('\nTest 2: Category: Posts and Sub-filters');
    const resPosts = await apiGet('/search', { q: 'a', category: 'posts' });
    assert(resPosts.data.category === 'posts', 'Category is posts');
    assert(resPosts.data.results.posts.length >= 0, 'Posts list returned');
    assert(resPosts.data.results.people.length === 0, 'People list empty when category is posts');
    assert(resPosts.data.results.communities.length === 0, 'Communities list empty when category is posts');

    // Post filter: video
    const resVideo = await apiGet('/search', { category: 'posts', postType: 'video' });
    assert(resVideo.data.success === true, 'Video post filter request succeeds');
    const allVideo = resVideo.data.results.posts.every(p => p.postType === 'video' || p.videoUrl);
    assert(allVideo, 'All returned posts are video posts or have videoUrl');

    // Post filter: event
    const resEvent = await apiGet('/search', { category: 'posts', postType: 'event' });
    assert(resEvent.data.success === true, 'Event post filter request succeeds');
    const allEvent = resEvent.data.results.posts.every(p => p.postType === 'event' || (p.event && p.event.title));
    assert(allEvent, 'All returned posts are events under Posts');

    // 3. Category: People and Role filters
    console.log('\nTest 3: Category: People and Role filters');
    const resPeople = await apiGet('/search', { category: 'people', role: 'student' });
    assert(resPeople.data.category === 'people', 'Category is people');
    const allStudents = resPeople.data.results.people.every(u => u.role === 'student');
    assert(allStudents, 'All returned users have student role');

    const resFaculty = await apiGet('/search', { category: 'people', role: 'staff_faculty' });
    assert(resFaculty.data.success === true, 'Staff/Faculty role filter succeeds');
    const allFaculty = resFaculty.data.results.people.every(u => ['faculty', 'staff', 'admin', 'moderator'].includes(u.role));
    assert(allFaculty, 'All returned users belong to staff / faculty roles');

    // 4. Category: Communities and Type filters
    console.log('\nTest 4: Category: Communities and Type filters');
    const resCommDept = await apiGet('/search', { category: 'communities', communityType: 'department' });
    assert(resCommDept.data.category === 'communities', 'Category is communities');
    const allDepts = resCommDept.data.results.communities.every(c => c.type === 'department');
    assert(allDepts, 'All returned communities have department type');

    const resCommClub = await apiGet('/search', { category: 'communities', communityType: 'club' });
    assert(resCommClub.data.success === true, 'Club community filter succeeds');
    const allClubs = resCommClub.data.results.communities.every(c => c.type === 'club');
    assert(allClubs, 'All returned communities have club type');

    // 5. Dynamic Sorting
    console.log('\nTest 5: Category-Aware Dynamic Sorting');
    const resPostNewest = await apiGet('/search', { category: 'posts', sort: 'newest' });
    const resPostOldest = await apiGet('/search', { category: 'posts', sort: 'oldest' });
    assert(resPostNewest.data.sort === 'newest', 'Sort newest applied to posts');
    assert(resPostOldest.data.sort === 'oldest', 'Sort oldest applied to posts');
    if (resPostNewest.data.results.posts.length > 1) {
      const d1 = new Date(resPostNewest.data.results.posts[0].createdAt).getTime();
      const d2 = new Date(resPostNewest.data.results.posts[1].createdAt).getTime();
      assert(d1 >= d2, 'Newest posts sort orders chronologically descending');
    }

    const resPeopleAsc = await apiGet('/search', { category: 'people', sort: 'name_asc' });
    assert(resPeopleAsc.data.sort === 'name_asc', 'Sort name_asc applied to people');
    if (resPeopleAsc.data.results.people.length > 1) {
      const n1 = resPeopleAsc.data.results.people[0].fullName || '';
      const n2 = resPeopleAsc.data.results.people[1].fullName || '';
      assert(n1.localeCompare(n2) <= 0, 'People sort orders A to Z');
    }

    // 6. Pagination
    console.log('\nTest 6: Pagination (Page & Limit)');
    const resPage1 = await apiGet('/search', { q: 'a', page: 1, limit: 2 });
    assert(resPage1.data.page === 1, 'Page 1 returned');
    assert(resPage1.data.limit === 2, 'Limit 2 applied');

    // 7. Suggestions (Zero discussions in discovery suggestions)
    console.log('\nTest 7: Discovery Suggestions');
    const resSug = await apiGet('/search/suggestions');
    assert(resSug.data.success === true, 'Discovery suggestions succeeds');
    assert(Array.isArray(resSug.data.suggestedUsers), 'Suggested users array exists');
    assert(Array.isArray(resSug.data.suggestedOrganizations), 'Suggested organizations array exists');
    assert(!resSug.data.suggestedDiscussions, 'Zero discussions returned in suggestions');

  } catch (err) {
    console.error('Test execution error:', err.message);
    failed++;
  }

  console.log('\n====================================================');
  console.log(`TOTAL RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('====================================================');
  process.exit(failed > 0 ? 1 : 0);
}

runTests();

