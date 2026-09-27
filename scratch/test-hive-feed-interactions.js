const path = require('path');
const serverDir = path.join(__dirname, '../server');
require(path.join(serverDir, 'node_modules/dotenv')).config({ path: path.join(serverDir, '.env') });
const mongoose = require(path.join(serverDir, 'node_modules/mongoose'));
const jwt = require(path.join(serverDir, 'node_modules/jsonwebtoken'));

const User = require(path.join(serverDir, 'models/User'));
const Post = require(path.join(serverDir, 'models/Post'));
const Comment = require(path.join(serverDir, 'models/Comment'));

const API_BASE = 'http://localhost:5000/api';
const JWT_SECRET = process.env.JWT_SECRET || 'hive_college_secret_key_2026_psgcas_secure_token';

async function req(url, options = {}, token = null) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${url}`, {
    ...options,
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, data };
}

async function runTests() {
  console.log('🧪 Starting Hive Home Feed & Interactions Verification Tests...\n');
  let failures = 0;

  try {
    const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/hive_college_db';
    await mongoose.connect(mongoUri);

    // 1. Setup test users
    console.log('1. Setting up test users & tokens...');
    let user1 = await User.findOne({ email: 'test_feed_user1@psgcas.ac.in' });
    if (!user1) {
      user1 = await User.create({
        fullName: 'Arun Kumar',
        email: 'test_feed_user1@psgcas.ac.in',
        password: 'password123',
        role: 'student',
        department: 'Computer Science',
        phoneNumber: '9876543201'
      });
    }
    const token1 = jwt.sign({ id: user1._id }, JWT_SECRET, { expiresIn: '1d' });

    let user2 = await User.findOne({ email: 'test_feed_user2@psgcas.ac.in' });
    if (!user2) {
      user2 = await User.create({
        fullName: 'Priya Sharma',
        email: 'test_feed_user2@psgcas.ac.in',
        password: 'password123',
        role: 'student',
        department: 'Computer Science',
        phoneNumber: '9876543202'
      });
    }
    const token2 = jwt.sign({ id: user2._id }, JWT_SECRET, { expiresIn: '1d' });
    console.log(`   ✓ Tokens issued for ${user1.fullName} and ${user2.fullName}\n`);

    // 2. Test Trending Hashtags
    console.log('2. Testing Trending Hashtags (Dynamic DB extraction)...');
    const trendingRes = await req('/posts/trending', { method: 'GET' }, token1);
    if (trendingRes.data?.success && Array.isArray(trendingRes.data.tags)) {
      console.log(`   ✓ /posts/trending returned ${trendingRes.data.tags.length} trending hashtags:`,
        trendingRes.data.tags.slice(0, 3).map(t => `${t.tag} (${t.count})`).join(', ') || 'No tags yet'
      );
    } else {
      console.error('   ❌ /posts/trending failed or invalid format:', trendingRes.data);
      failures++;
    }

    // 3. Test Real Upcoming Events
    console.log('\n3. Testing Upcoming Events from database...');
    const eventsRes = await req('/events?tab=upcoming', { method: 'GET' }, token1);
    if (eventsRes.data?.success && Array.isArray(eventsRes.data.events)) {
      console.log(`   ✓ /events?tab=upcoming returned ${eventsRes.data.events.length} real events.`);
    } else {
      console.error('   ❌ /events?tab=upcoming failed:', eventsRes.data);
      failures++;
    }

    // 4. Test Multiple Photo Post Creation
    console.log('\n4. Testing Multiple Photo Post Creation...');
    const postPayload = {
      content: 'Testing multi-photo uploads and real-time nested replies! #HiveUpdate #CampusTech',
      postType: 'general',
      visibility: 'institution',
      mediaUrl: 'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?w=600',
      mediaUrls: [
        'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?w=600',
        'https://images.unsplash.com/photo-1522071820081-009f0129c71c?w=600',
        'https://images.unsplash.com/photo-1523240795612-9a054b0db644?w=600'
      ],
      tag: 'Campus Update'
    };
    const createPostRes = await req('/posts', { method: 'POST', body: postPayload }, token1);
    const createdPost = createPostRes.data.post;
    if (createdPost && Array.isArray(createdPost.mediaUrls) && createdPost.mediaUrls.length === 3) {
      console.log(`   ✓ Post created with ${createdPost.mediaUrls.length} mediaUrls successfully (ID: ${createdPost._id})`);
    } else {
      console.error('   ❌ Multi-photo post creation failed:', createPostRes.data);
      failures++;
    }

    // 5. Test 2-Tier Comments & Replies
    console.log('\n5. Testing 2-Tier Nested Comment Hierarchy (Post -> Comment -> Reply)...');
    // Top-level comment by user 2
    const commentRes = await req(`/posts/${createdPost._id}/comments`, {
      method: 'POST',
      body: {
        content: 'This is a great update, Arun! @Arun Kumar',
        structuredMentions: [{ targetType: 'user', userId: user1._id, displayName: 'Arun Kumar' }]
      }
    }, token2);
    const parentComment = commentRes.data.comment;
    if (parentComment && !parentComment.parentComment) {
      console.log(`   ✓ Top-level comment added by ${user2.fullName} (ID: ${parentComment._id})`);
    } else {
      console.error('   ❌ Top-level comment failed:', commentRes.data);
      failures++;
    }

    // Reply by user 1 to user 2's comment
    const replyRes = await req(`/posts/${createdPost._id}/comments`, {
      method: 'POST',
      body: {
        content: 'Thanks Priya! Really appreciate your feedback.',
        parentComment: parentComment._id
      }
    }, token1);
    const replyComment = replyRes.data.comment;
    if (replyComment && replyComment.parentComment) {
      console.log(`   ✓ Reply added by ${user1.fullName} under parent ${parentComment._id} (Reply ID: ${replyComment._id})`);
    } else {
      console.error('   ❌ Reply failed:', replyRes.data);
      failures++;
    }

    // Fetch comments and verify 2-tier tree structure
    const getCommentsRes = await req(`/posts/${createdPost._id}/comments`, { method: 'GET' }, token1);
    const fetchedComments = getCommentsRes.data.comments;
    const targetParent = fetchedComments?.find(c => c._id === parentComment._id);
    if (targetParent && Array.isArray(targetParent.replies) && targetParent.replies.length > 0) {
      console.log(`   ✓ Comments fetched in 2-tier hierarchy: Parent has ${targetParent.replies.length} nested reply(ies).`);
    } else {
      console.error('   ❌ Comment tree verification failed:', fetchedComments);
      failures++;
    }

    // 6. Test Single Post Retrieval (/posts/:id)
    console.log('\n6. Testing Single Post Retrieval (GET /api/posts/:id)...');
    const getPostRes = await req(`/posts/${createdPost._id}`, { method: 'GET' }, token1);
    if (getPostRes.data?.success && getPostRes.data.post?._id === createdPost._id) {
      console.log(`   ✓ Single post fetched successfully (Comments: ${getPostRes.data.post.commentsCount}, Likes: ${getPostRes.data.post.likesCount})`);
    } else {
      console.error('   ❌ GET /api/posts/:id failed:', getPostRes.data);
      failures++;
    }

    // 7. Test In-App Sharing (/posts/:id/share)
    console.log('\n7. Testing Post Sharing (POST /api/posts/:id/share)...');
    const shareRes = await req(`/posts/${createdPost._id}/share`, {
      method: 'POST',
      body: {
        targetUserIds: [user2._id],
        message: 'Check out this post on the campus feed!'
      }
    }, token1);
    if (shareRes.data?.success && shareRes.data.sharesCount >= 1) {
      console.log(`   ✓ Post shared in-app successfully (Shares count: ${shareRes.data.sharesCount})`);
    } else {
      console.error('   ❌ POST /api/posts/:id/share failed:', shareRes.data);
      failures++;
    }

    // Clean up created post and comments
    await req(`/posts/${createdPost._id}`, { method: 'DELETE' }, token1);
    await Comment.deleteMany({ post: createdPost._id });
    console.log('\n🧹 Cleaned up test post.');

  } catch (err) {
    console.error('❌ Test suite threw an unhandled error:', err.message);
    failures++;
  } finally {
    await mongoose.disconnect();
  }

  console.log(`\n====================================================`);
  if (failures === 0) {
    console.log('🎉 ALL HIVE FEED & INTERACTION TESTS PASSED (0 FAILURES)!');
  } else {
    console.log(`❌ TEST SUITE FINISHED WITH ${failures} FAILURE(S).`);
    process.exit(1);
  }
}

runTests();

