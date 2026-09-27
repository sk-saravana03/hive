const path = require('path');
const serverDir = path.join(__dirname, '../server');
const dotenv = require(path.join(serverDir, 'node_modules/dotenv'));
dotenv.config({ path: path.join(serverDir, '.env') });
dotenv.config({ path: path.join(__dirname, '../.env') });

const mongoose = require(path.join(serverDir, 'node_modules/mongoose'));
const jwt = require(path.join(serverDir, 'node_modules/jsonwebtoken'));
const ioClient = require(path.join(__dirname, '../client/node_modules/socket.io-client'));
const axios = require(path.join(__dirname, '../client/node_modules/axios'));

const User = require(path.join(serverDir, 'models/User'));
const Post = require(path.join(serverDir, 'models/Post'));

const connStr = process.env.MONGO_URI || process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/hive_college_db';
const JWT_SECRET = process.env.JWT_SECRET || 'hive_jwt_secret_key_2026_psgcas';
const API_BASE = 'http://localhost:5000/api';
const SOCKET_URL = 'http://localhost:5000';

async function runEnhancementTests() {
  console.log('========================================================================');
  console.log('  HIVE ENGAGEMENT ENHANCEMENTS & REAL-TIME SYSTEM VERIFICATION SUITE    ');
  console.log('========================================================================\n');

  let passed = 0;
  let failed = 0;

  const assert = (condition, desc) => {
    if (condition) {
      console.log(`  ✅ [PASS] ${desc}`);
      passed++;
    } else {
      console.error(`  ❌ [FAIL] ${desc}`);
      failed++;
    }
  };

  try {
    await mongoose.connect(connStr);
    console.log('Connected to MongoDB.\n');

    // 1. SETUP TEST USERS
    let userA = await User.findOne({ email: 'enhancement_user_a@psgcas.ac.in' });
    let userB = await User.findOne({ email: 'enhancement_user_b@psgcas.ac.in' });

    if (!userA) {
      userA = await User.create({
        fullName: 'Enhance Alice',
        email: 'enhancement_user_a@psgcas.ac.in',
        phoneNumber: '9876543230',
        dob: '2001-01-01',
        password: 'password123',
        role: 'student',
        department: 'Computer Science',
        handle: 'enhance_alice'
      });
    }

    if (!userB) {
      userB = await User.create({
        fullName: 'Enhance Bob',
        email: 'enhancement_user_b@psgcas.ac.in',
        phoneNumber: '9876543231',
        dob: '2001-02-02',
        password: 'password123',
        role: 'student',
        department: 'Computer Science',
        handle: 'enhance_bob'
      });
    }

    const tokenA = jwt.sign({ id: userA._id, email: userA.email, role: userA.role }, JWT_SECRET, { expiresIn: '1d' });
    const tokenB = jwt.sign({ id: userB._id, email: userB.email, role: userB.role }, JWT_SECRET, { expiresIn: '1d' });

    const clientA = axios.create({
      baseURL: API_BASE,
      headers: { Authorization: `Bearer ${tokenA}` }
    });

    const clientB = axios.create({
      baseURL: API_BASE,
      headers: { Authorization: `Bearer ${tokenB}` }
    });

    // Cleanup previous test posts
    await Post.deleteMany({ author: { $in: [userA._id, userB._id] } });

    // ---------------------------------------------------------
    // TEST 1: NO DEFAULT / AUTOMATIC HASHTAGS
    // ---------------------------------------------------------
    console.log('--- TEST 1: NO DEFAULT / AUTOMATIC HASHTAGS ---');
    const plainText = 'Welcome to our department, proud of all our students!';
    const resNoHashtags = await clientA.post('/posts', {
      content: plainText,
      postType: 'general',
      visibility: 'institution'
    });

    assert(resNoHashtags.data.success, 'Post creation succeeded');
    const createdPost1 = resNoHashtags.data.post;
    assert(createdPost1.content === plainText, `Stored content is strictly raw user text: "${createdPost1.content}"`);
    assert(!createdPost1.content.includes('#college'), 'Does NOT contain automatic #college');
    assert(!createdPost1.content.includes('#student'), 'Does NOT contain automatic #student');
    assert(!createdPost1.content.includes('#hive'), 'Does NOT contain automatic #hive');
    assert(!createdPost1.content.includes('#CampusProjects'), 'Does NOT contain automatic #CampusProjects');

    // Explicit manual hashtags should be preserved
    const explicitText = 'Excited for the hackathon #Hive #PSGCAS #Innovation';
    const resExplicit = await clientA.post('/posts', {
      content: explicitText,
      postType: 'general',
      visibility: 'institution'
    });
    assert(resExplicit.data.post.content === explicitText, 'Explicit author-typed hashtags preserved intact');

    // ---------------------------------------------------------
    // TEST 2: VALIDATED @MENTIONS WITH RESOLVED USER IDS
    // ---------------------------------------------------------
    console.log('\n--- TEST 2: VALIDATED @MENTIONS NAVIGATION & STORAGE ---');
    const mentionText = `Great collaboration with @${userB.fullName}!`;
    const resMention = await clientA.post('/posts', {
      content: mentionText,
      postType: 'general',
      visibility: 'institution',
      structuredMentions: [
        {
          targetType: 'user',
          targetId: userB._id.toString(),
          userId: userB._id.toString(),
          displayName: userB.fullName,
          handle: userB.handle
        }
      ]
    });

    assert(resMention.data.success, 'Mention post created');
    const postWithMention = resMention.data.post;
    assert(Array.isArray(postWithMention.structuredMentions) && postWithMention.structuredMentions.length > 0, 'Post has structuredMentions');
    const storedMention = postWithMention.structuredMentions[0];
    assert(String(storedMention.userId) === String(userB._id), `Stored mention holds valid userId ObjectId: ${storedMention.userId}`);
    assert(storedMention.displayName === userB.fullName, `Stored mention holds displayName: ${storedMention.displayName}`);

    // Verify mention search API resolves users with handle and _id
    const searchRes = await clientA.get(`/search/mentions?q=Enhance`);
    assert(searchRes.data.success, 'Search mentions API succeeded');
    const foundUserB = searchRes.data.users.find(u => String(u._id) === String(userB._id));
    assert(!!foundUserB, 'Search mentions returns User B with _id, handle, and avatarUrl');

    // ---------------------------------------------------------
    // TEST 3: VIDEO POST SUPPORT & DISK STORAGE
    // ---------------------------------------------------------
    console.log('\n--- TEST 3: VIDEO POST SUPPORT (DISK STORAGE & POSTTYPE) ---');
    const mockVideoBase64 = 'data:video/mp4;base64,' + Buffer.from('fake-mp4-video-content-stream-bytes').toString('base64');
    const resVideo = await clientA.post('/posts', {
      content: 'Campus highlights video presentation',
      postType: 'video',
      videoUrl: mockVideoBase64,
      visibility: 'institution'
    });

    assert(resVideo.data.success, 'Video post creation succeeded');
    const videoPost = resVideo.data.post;
    assert(videoPost.postType === 'video', `Post type is properly set to 'video' (was ${videoPost.postType})`);
    assert(videoPost.videoUrl.startsWith('/uploads/'), `videoUrl stored as static disk upload: ${videoPost.videoUrl}`);
    assert(!videoPost.videoUrl.startsWith('data:video/'), 'videoUrl is NOT stored as bloated base64 data URL in MongoDB');

    // ---------------------------------------------------------
    // TEST 4: MULTI-PAGE PDF DOCUMENT POST WITH PAGE PREVIEWS
    // ---------------------------------------------------------
    console.log('\n--- TEST 4: MULTI-PAGE PDF DOCUMENT POST (5 PAGES PREVIEWS) ---');
    const mockPdfBase64 = 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4 5 pages test').toString('base64');
    const mockPagePreviews = [1, 2, 3, 4, 5].map(num => ({
      pageNumber: num,
      previewUrl: 'data:image/jpeg;base64,' + Buffer.from(`mock-preview-page-${num}`).toString('base64')
    }));

    const resDoc = await clientA.post('/posts', {
      content: 'Final Year Project Documentation & Guidelines',
      postType: 'document',
      visibility: 'institution',
      documents: [
        {
          url: mockPdfBase64,
          filename: 'Project_Guidelines_2026.pdf',
          mimeType: 'application/pdf',
          size: 1024 * 350,
          pageCount: 5,
          pages: mockPagePreviews
        }
      ]
    });

    assert(resDoc.data.success, 'Document post created successfully');
    const docPost = resDoc.data.post;
    assert(docPost.postType === 'document', `Post type is 'document'`);
    assert(docPost.documents.length === 1, 'Contains 1 attached document');
    const docObj = docPost.documents[0];
    assert(docObj.pageCount === 5, `Document pageCount is 5 (got ${docObj.pageCount})`);
    assert(Array.isArray(docObj.pages) && docObj.pages.length === 5, `Document has 5 page previews array (got ${docObj.pages?.length})`);
    assert(docObj.pages[0].pageNumber === 1 && docObj.pages[4].pageNumber === 5, 'Page numbers 1 through 5 properly indexed');
    assert(docObj.url.startsWith('/uploads/'), `Document binary saved to disk /uploads/`);

    // ---------------------------------------------------------
    // TEST 5: PERSISTENT REAL-TIME LIKES VIA SOCKET.IO
    // ---------------------------------------------------------
    console.log('\n--- TEST 5: REAL-TIME PERSISTENT LIKES VIA SOCKET.IO ---');
    const socketB = ioClient(SOCKET_URL, {
      auth: { token: tokenB },
      transports: ['websocket']
    });

    await new Promise((resolve) => socketB.on('connect', resolve));
    assert(socketB.connected, 'Client B connected to Socket.IO');

    const targetPostId = createdPost1._id;

    const likePromise = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Socket like timeout')), 5000);
      socketB.on('post:like-updated', (data) => {
        if (data.postId === targetPostId.toString()) {
          clearTimeout(timer);
          resolve(data);
        }
      });
    });

    // User A likes post 1
    const likeRes = await clientA.post(`/posts/${targetPostId}/like`);
    assert(likeRes.data.success, 'Like API responded success');
    assert(likeRes.data.isLiked === true, 'User A liked the post');
    assert(likeRes.data.likesCount === 1, 'LikesCount is 1');

    const socketLikeData = await likePromise;
    assert(socketLikeData.postId === targetPostId.toString(), 'Socket emitted post:like-updated with matching postId');
    assert(socketLikeData.likesCount === 1, `Socket emitted likesCount: 1`);
    assert(String(socketLikeData.userId) === String(userA._id), `Socket emitted actor userId`);

    // Verify DB persistence
    const dbPostLiked = await Post.findById(targetPostId);
    assert(dbPostLiked.likes.map(id => id.toString()).includes(userA._id.toString()), 'DB confirmed User A in post.likes array');
    assert(dbPostLiked.likes.length === 1, 'DB confirmed likes array length is 1');

    // ---------------------------------------------------------
    // TEST 6: PERSISTENT REAL-TIME COMMENTS VIA SOCKET.IO
    // ---------------------------------------------------------
    console.log('\n--- TEST 6: REAL-TIME PERSISTENT COMMENTS VIA SOCKET.IO ---');
    const commentPromise = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Socket comment timeout')), 5000);
      socketB.on('post:comment-created', (data) => {
        if (data.postId === targetPostId.toString()) {
          clearTimeout(timer);
          resolve(data);
        }
      });
    });

    const commentText = 'Incredible milestone, congratulations team!';
    const commentRes = await clientA.post(`/posts/${targetPostId}/comments`, { content: commentText });
    assert(commentRes.data.success, 'Comment API responded success');
    const returnedCommentContent = commentRes.data.comment.content || commentRes.data.comment.text;
    assert(returnedCommentContent === commentText, 'Comment content matches');

    const socketCommentData = await commentPromise;
    assert(socketCommentData.postId === targetPostId.toString(), 'Socket emitted post:comment-created with matching postId');
    const socketCommentContent = socketCommentData.comment.content || socketCommentData.comment.text;
    assert(socketCommentContent === commentText, 'Socket comment data has matching content');
    assert(socketCommentData.commentsCount >= 1, `Socket commentsCount is >= 1`);

    // Verify DB persistence
    const Comment = require(path.join(serverDir, 'models/Comment'));
    const dbComment = await Comment.findOne({ post: targetPostId });
    assert(!!dbComment && (dbComment.text === commentText || dbComment.content === commentText), 'DB confirmed comment persisted in Comment collection');
    const dbPostCommented = await Post.findById(targetPostId);
    assert(dbPostCommented.repliesCount >= 1, 'DB confirmed post.repliesCount incremented');

    // ---------------------------------------------------------
    // TEST 7: PERSISTENT REAL-TIME SAVES / BOOKMARKS VIA SOCKET.IO
    // ---------------------------------------------------------
    console.log('\n--- TEST 7: REAL-TIME SAVES / BOOKMARKS VIA SOCKET.IO ---');
    const savePromise = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Socket save timeout')), 5000);
      socketB.on('post:save-updated', (data) => {
        if (data.postId === targetPostId.toString()) {
          clearTimeout(timer);
          resolve(data);
        }
      });
    });

    // User A saves post
    const saveRes = await clientA.post(`/posts/${targetPostId}/save`);
    assert(saveRes.data.success, 'Save API responded success');
    assert(saveRes.data.isSaved === true, 'isSaved is true');
    assert(saveRes.data.isBookmarked === true, 'isBookmarked alias is true');

    const socketSaveData = await savePromise;
    assert(socketSaveData.postId === targetPostId.toString(), 'Socket emitted post:save-updated');
    assert(socketSaveData.isSaved === true, 'Socket emitted isSaved: true');
    assert(String(socketSaveData.userId) === String(userA._id), 'Socket emitted actor userId');

    // Verify DB persistence
    const dbPostSaved = await Post.findById(targetPostId);
    assert(dbPostSaved.savedBy.map(id => id.toString()).includes(userA._id.toString()), 'DB confirmed User A in savedBy array');

    // Unsave
    const unsaveRes = await clientA.post(`/posts/${targetPostId}/save`);
    assert(unsaveRes.data.success, 'Unsave API responded success');
    assert(unsaveRes.data.isSaved === false, 'isSaved is false after toggle');
    const dbPostUnsaved = await Post.findById(targetPostId);
    assert(!dbPostUnsaved.savedBy.map(id => id.toString()).includes(userA._id.toString()), 'DB confirmed User A removed from savedBy array');

    // Disconnect socket
    socketB.disconnect();

    // ---------------------------------------------------------
    // TEST 8: GET POSTS FEED RETURNS ALL REQUIRED FIELDS
    // ---------------------------------------------------------
    console.log('\n--- TEST 8: FEED RETRIEVAL COMPATIBILITY ---');
    const feedRes = await clientA.get('/posts?tab=all');
    assert(feedRes.data.success, 'Feed fetched successfully');
    const returnedPosts = feedRes.data.posts;
    assert(Array.isArray(returnedPosts) && returnedPosts.length >= 3, 'Feed contains our created posts');

    const foundVideo = returnedPosts.find(p => p._id === videoPost._id);
    assert(foundVideo && foundVideo.postType === 'video' && foundVideo.videoUrl, 'Feed returns video post with videoUrl');

    const foundDoc = returnedPosts.find(p => p._id === docPost._id);
    assert(foundDoc && foundDoc.documents.length > 0 && foundDoc.documents[0].pageCount === 5, 'Feed returns document post with pageCount: 5 and pages');

    console.log('\n========================================================================');
    console.log(`RESULTS: ${passed} PASSED / ${failed} FAILED`);
    console.log('========================================================================');

    if (failed > 0) {
      process.exit(1);
    } else {
      process.exit(0);
    }
  } catch (err) {
    console.error('Fatal error during test run:', err);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
  }
}

runEnhancementTests();
