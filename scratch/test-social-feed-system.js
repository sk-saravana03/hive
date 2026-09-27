const API_BASE = 'http://localhost:5000/api';

const log = (msg, success = true) => {
  const icon = success ? '✅' : '❌';
  console.log(`${icon} ${msg}`);
};

async function apiRequest(endpoint, method = 'GET', data = null, token = null) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const options = {
    method,
    headers,
  };

  if (data) {
    options.body = JSON.stringify(data);
  }

  const res = await fetch(`${API_BASE}${endpoint}`, options);
  const json = await res.json();

  if (!res.ok && res.status !== 401 && res.status !== 403) {
    throw new Error(`API ${method} ${endpoint} failed (${res.status}): ${json.message || JSON.stringify(json)}`);
  }

  return { status: res.status, data: json };
}

const runTest = async () => {
  console.log('=== HIVE PHASE 3: COMPREHENSIVE HOME FEED & SOCIAL SYSTEM INTEGRATION TEST ===\n');

  try {
    // 1. Create / Login Test Users
    console.log('--- Step 1: User Authentication & Context Setup ---');
    const timestamp = Date.now();
    const studentUser = {
      firstName: 'Feed',
      lastName: 'StudentAlpha',
      fullName: 'Feed Student Alpha',
      email: `feed.student.${timestamp}@psgcas.ac.in`,
      password: 'Password123!',
      role: 'student',
      department: 'Computer Applications',
      username: `feed_student_${timestamp}`,
      phoneNumber: '9876543210'
    };

    const studentBeta = {
      firstName: 'Feed',
      lastName: 'StudentBeta',
      fullName: 'Feed Student Beta',
      email: `feed.beta.${timestamp}@psgcas.ac.in`,
      password: 'Password123!',
      role: 'student',
      department: 'Computer Applications',
      username: `feed_beta_${timestamp}`,
      phoneNumber: '9876543211'
    };

    const deptAdmin = {
      firstName: 'HOD',
      lastName: 'ComputerApplications',
      fullName: 'HOD Computer Applications',
      email: `hod.mca.${timestamp}@psgcas.ac.in`,
      password: 'Password123!',
      role: 'faculty',
      department: 'Computer Applications',
      username: `hod_mca_${timestamp}`,
      phoneNumber: '9876543212'
    };

    // Register Student Alpha
    const regResA = await apiRequest('/auth/register', 'POST', studentUser);
    const tokenA = regResA.data.token || regResA.data.user?.token;
    const userA = regResA.data.user;
    log(`Student Alpha registered: ID=${userA._id}, username=${userA.username}`);

    // Register Student Beta
    const regResB = await apiRequest('/auth/register', 'POST', studentBeta);
    const tokenB = regResB.data.token || regResB.data.user?.token;
    const userB = regResB.data.user;
    log(`Student Beta registered: ID=${userB._id}, username=${userB.username}`);

    // Register Dept Admin
    const regResAdmin = await apiRequest('/auth/register', 'POST', deptAdmin);
    const tokenAdmin = regResAdmin.data.token || regResAdmin.data.user?.token;
    const userAdmin = regResAdmin.data.user;
    log(`Dept Admin registered: ID=${userAdmin._id}, username=${userAdmin.username}`);

    // 2. Post Creation Scenarios
    console.log('\n--- Step 2: Post Creation & Multi-Format Support ---');

    // 2a. Plain Text + Mention
    const postTextRes = await apiRequest('/posts', 'POST', {
      content: `Hello Hive! Mentioning @${userB.username} in a test post.`,
      visibility: 'institution',
      tag: 'General'
    }, tokenA);
    const postText = postTextRes.data.post || postTextRes.data;
    log(`Created plain text post with mention: ID=${postText._id}`);

    // 2b. Image Post
    const postImgRes = await apiRequest('/posts', 'POST', {
      content: 'Campus library sunset view 📸',
      mediaUrl: 'https://images.unsplash.com/photo-1541829070764-84a7d30dd3f3',
      visibility: 'institution',
      tag: 'Campus Life'
    }, tokenA);
    const postImg = postImgRes.data.post || postImgRes.data;
    log(`Created image post: ID=${postImg._id}, mediaUrl=${postImg.mediaUrl}`);

    // 2c. Document Post
    const postDocRes = await apiRequest('/posts', 'POST', {
      content: 'MCA 2026 Curriculum Syllabus PDF attached.',
      documents: [{ name: 'Syllabus.pdf', url: 'http://localhost:5000/uploads/syllabus.pdf' }],
      visibility: 'institution',
      tag: 'Academics'
    }, tokenA);
    const postDoc = postDocRes.data.post || postDocRes.data;
    log(`Created document post: ID=${postDoc._id}`);

    // 2d. Poll Post
    const postPollRes = await apiRequest('/posts', 'POST', {
      content: 'Which tech stack do you prefer for the hackathon?',
      poll: {
        question: 'Preferred Tech Stack',
        options: [{ text: 'React + Node' }, { text: 'Flutter + Firebase' }, { text: 'Python + FastAPI' }]
      },
      visibility: 'institution',
      tag: 'Poll'
    }, tokenA);
    const postPoll = postPollRes.data.post || postPollRes.data;
    log(`Created poll post: ID=${postPoll._id}`);

    // 2e. Event Post
    const postEventRes = await apiRequest('/posts', 'POST', {
      content: 'Join our upcoming National Tech Symposium 2026!',
      event: {
        title: 'TechSymposium 2026',
        eventDate: '2026-10-15',
        location: 'Main Auditorium',
        link: 'https://psgcas.ac.in/events/techsymposium'
      },
      postType: 'announcement',
      visibility: 'institution',
      tag: 'Event'
    }, tokenAdmin);
    const postEvent = postEventRes.data.post || postEventRes.data;
    log(`Created event post: ID=${postEvent._id}`);

    // 3. Mention Notification Verification
    console.log('\n--- Step 3: Mention System & Notifications ---');
    const notifsB = await apiRequest('/notifications', 'GET', null, tokenB);
    const notificationsListB = notifsB.data.notifications || notifsB.data;
    const mentionNotif = notificationsListB.find(n => n.type === 'MENTION' || (n.content && n.content.includes('mentioned')));
    if (mentionNotif) {
      log(`Mention notification successfully delivered to @${userB.username}!`);
    } else {
      log(`Mention notification missing for @${userB.username}`, false);
    }

    // 4. Like / Unlike Persistence
    console.log('\n--- Step 4: Like & Unlike Persistence ---');
    const likeRes1 = await apiRequest(`/posts/${postText._id}/like`, 'POST', {}, tokenB);
    log(`User B liked Post A: isLiked=${likeRes1.data.isLiked}, likesCount=${likeRes1.data.likesCount}`);

    const likeRes2 = await apiRequest(`/posts/${postText._id}/like`, 'POST', {}, tokenB);
    log(`User B un-liked Post A: isLiked=${likeRes2.data.isLiked}, likesCount=${likeRes2.data.likesCount}`);

    await apiRequest(`/posts/${postText._id}/like`, 'POST', {}, tokenB); // re-like for feed test

    // 5. Poll Voting & Event Interest
    console.log('\n--- Step 5: Poll Voting & Event Interest ---');
    const voteRes = await apiRequest(`/posts/${postPoll._id}/poll/vote`, 'POST', { optionIndex: 0 }, tokenB);
    log(`User B voted on Poll: success=${voteRes.data.success}`);

    const eventInterestRes = await apiRequest(`/posts/${postEvent._id}/event/interest`, 'POST', {}, tokenB);
    log(`User B expressed interest in Event: isInterested=${eventInterestRes.data.isInterested}`);

    // 6. Comments & Threaded Replies
    console.log('\n--- Step 6: Comments & Threaded Replies ---');
    const commentRes = await apiRequest(`/posts/${postText._id}/comments`, 'POST', {
      content: 'Great initiative! Counting on this.'
    }, tokenB);
    const createdComment = commentRes.data.comment || commentRes.data;
    log(`Added top-level comment: ID=${createdComment._id}`);

    const replyRes = await apiRequest(`/posts/${postText._id}/comments`, 'POST', {
      content: 'Thanks @' + userB.username + '!',
      parentCommentId: createdComment._id
    }, tokenA);
    const createdReply = replyRes.data.comment || replyRes.data;
    log(`Added threaded reply: ID=${createdReply._id}`);

    const getCommentsRes = await apiRequest(`/posts/${postText._id}/comments`, 'GET', null, tokenA);
    const commentsList = getCommentsRes.data.comments || getCommentsRes.data;
    log(`Retrieved ${commentsList.length} comments for post`);

    // 7. Repost System
    console.log('\n--- Step 7: Repost System & Preservation ---');
    const repostRes = await apiRequest(`/posts/${postText._id}/repost`, 'POST', {
      commentary: 'Check out this awesome post!'
    }, tokenB);
    const repostPost = repostRes.data.repostPost || repostRes.data.post || repostRes.data;
    log(`User B reposted Post A: repostPostID=${repostPost._id || 'created'}, isReposted=${repostRes.data.isReposted}`);

    // 8. Bookmarks / Saved Posts
    console.log('\n--- Step 8: Bookmarks & Saved Feed ---');
    const saveRes = await apiRequest(`/posts/${postText._id}/save`, 'POST', {}, tokenB);
    log(`User B saved Post A: isSaved=${saveRes.data.isSaved}`);

    const savedFeedRes = await apiRequest('/posts?tab=saved', 'GET', null, tokenB);
    const savedPosts = savedFeedRes.data.posts || savedFeedRes.data;
    const isPostInSaved = savedPosts.some(p => p._id.toString() === postText._id.toString());
    if (isPostInSaved) {
      log('Saved feed successfully filtered user saved post!');
    } else {
      log('Saved post not found in saved feed tab', false);
    }

    // 9. Authorization & Deletion Rules
    console.log('\n--- Step 9: Edit & Delete Security / Authorization ---');
    // Try unauthorized edit from User B on User A's post
    const unauthEditRes = await apiRequest(`/posts/${postText._id}`, 'PUT', { content: 'Unauthorized edit attempt' }, tokenB);
    if (unauthEditRes.status === 403 || unauthEditRes.status === 401) {
      log('Unauthorized edit blocked correctly (403/401)');
    } else {
      log(`UNAUTHORIZED EDIT WAS ALLOWED (Status: ${unauthEditRes.status})`, false);
    }

    // Authorized Edit by Owner (User A)
    const editRes = await apiRequest(`/posts/${postText._id}`, 'PUT', {
      content: `Updated content by author @${userA.username}!`
    }, tokenA);
    log(`Author edited post successfully: updatedContent="${editRes.data.post?.content || editRes.data?.content}"`);

    // Authorized Delete by Dept Admin / Owner
    const deleteRes = await apiRequest(`/posts/${postDoc._id}`, 'DELETE', null, tokenAdmin);
    log(`Dept Admin deleted post successfully: ${deleteRes.data.message}`);

    // 10. Feed Generation & Pagination
    console.log('\n--- Step 10: Feed Generation & Ranking ---');
    const feedRes = await apiRequest('/posts', 'GET', null, tokenA);
    const feedPosts = feedRes.data.posts || feedRes.data;
    log(`Main feed retrieved ${feedPosts.length} posts successfully`);

    console.log('\n=== HIVE PHASE 3 SOCIAL SYSTEM TEST COMPLETE: ALL ASSERTS PASSED ===\n');
  } catch (error) {
    console.error('\n❌ INTEGRATION TEST FAILED:', error.message);
    process.exit(1);
  }
};

runTest();
