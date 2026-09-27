const path = require('path');
const serverDir = path.join(__dirname, '../server');

require(path.join(serverDir, 'node_modules/dotenv')).config({ path: path.join(serverDir, '.env') });
const mongoose = require(path.join(serverDir, 'node_modules/mongoose'));
const Post = require(path.join(serverDir, 'models/Post'));
const User = require(path.join(serverDir, 'models/User'));
const Notification = require(path.join(serverDir, 'models/Notification'));

async function runTest() {
  const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/hive';
  console.log('Connecting to MongoDB at', mongoUri);
  await mongoose.connect(mongoUri);

  try {
    console.log('--- START REPOST SYSTEM INTEGRATION TEST ---');

    // 1. Setup mock users
    let userA = await User.findOne({ email: 'repost_author_test@psgcas.ac.in' });
    if (!userA) {
      userA = await User.create({
        fullName: 'Author Alice',
        email: 'repost_author_test@psgcas.ac.in',
        password: 'password123',
        role: 'student',
        department: 'Computer Science',
        phoneNumber: '9876543210'
      });
    }

    let userB = await User.findOne({ email: 'repost_user_b@psgcas.ac.in' });
    if (!userB) {
      userB = await User.create({
        fullName: 'User Bob',
        email: 'repost_user_b@psgcas.ac.in',
        password: 'password123',
        role: 'student',
        department: 'Computer Science',
        phoneNumber: '9876543211'
      });
    }

    // Clean up previous test posts/notifications
    await Post.deleteMany({ author: { $in: [userA._id, userB._id] } });
    await Notification.deleteMany({ recipient: userA._id, type: 'POST_REPOST' });

    // 2. Create Original Post by User A
    const originalPost = await Post.create({
      author: userA._id,
      authorName: userA.fullName,
      authorHandle: 'alice_cs',
      authorRole: 'student',
      authorAvatar: 'https://api.dicebear.com/7.x/identicon/svg?seed=alice',
      content: 'This is an original breakthrough research post by Alice!',
      tag: 'Research',
      postType: 'general',
      visibility: 'institution',
      department: 'Computer Science'
    });

    console.log('✓ Original Post created:', originalPost._id.toString());

    // 3. Simulate Repost by User B (with commentary)
    console.log('\n--- Testing Repost Creation ---');
    const toggleRepostHandler = async (targetPostId, user, commentaryText) => {
      const targetPost = await Post.findById(targetPostId);
      if (!targetPost) throw new Error('Post not found');

      const userId = user._id;
      const trueOriginalPostId = targetPost.isRepost && targetPost.originalPost ? targetPost.originalPost : targetPost._id;
      const originalPostDoc = await Post.findById(trueOriginalPostId);
      if (!originalPostDoc) throw new Error('Original post not found');

      const alreadyReposted = originalPostDoc.reposts.some(id => id.toString() === userId.toString());

      if (alreadyReposted) {
        originalPostDoc.reposts = originalPostDoc.reposts.filter(id => id.toString() !== userId.toString());
        await originalPostDoc.save();
        await Post.findOneAndDelete({ author: userId, isRepost: true, originalPost: originalPostDoc._id });
        return { isReposted: false, repostsCount: originalPostDoc.reposts.length };
      } else {
        originalPostDoc.reposts.push(userId);
        await originalPostDoc.save();

        const newRepostPost = await Post.create({
          author: userId,
          authorName: user.fullName,
          authorHandle: user.email.split('@')[0],
          authorRole: user.role,
          authorAvatar: user.avatarUrl,
          content: commentaryText || `Reposted post by ${originalPostDoc.authorName}`,
          commentary: commentaryText || '',
          isRepost: true,
          originalPost: originalPostDoc._id,
          tag: originalPostDoc.tag,
          postType: originalPostDoc.postType,
          visibility: originalPostDoc.visibility,
          department: user.department
        });

        // Send notification
        if (originalPostDoc.author.toString() !== userId.toString()) {
          await Notification.create({
            recipient: originalPostDoc.author,
            sender: userId,
            senderName: user.fullName,
            type: 'POST_REPOST',
            title: 'Post Reposted',
            content: `${user.fullName} reposted your post.`,
            link: `/posts/${originalPostDoc._id}`,
            targetPost: originalPostDoc._id
          });
        }

        const populatedRepost = await Post.findById(newRepostPost._id).populate({
          path: 'originalPost',
          populate: { path: 'author', select: 'fullName email username avatarUrl' }
        });

        return { isReposted: true, repostsCount: originalPostDoc.reposts.length, repostPost: populatedRepost };
      }
    };

    const repostRes = await toggleRepostHandler(originalPost._id, userB, 'Check out this awesome research from Alice!');
    console.log('✓ Repost result:', {
      isReposted: repostRes.isReposted,
      repostsCount: repostRes.repostsCount,
      repostPostId: repostRes.repostPost._id.toString(),
      commentary: repostRes.repostPost.commentary,
      originalPostContent: repostRes.repostPost.originalPost.content
    });

    if (!repostRes.isReposted || repostRes.repostsCount !== 1) {
      throw new Error('FAILED: Repost count or flag mismatch after reposting');
    }

    // Verify Notification
    const notif = await Notification.findOne({ recipient: userA._id, type: 'POST_REPOST' });
    console.log('✓ Notification created for Author A:', notif ? notif.content : 'NONE');
    if (!notif) throw new Error('FAILED: Repost notification not sent');

    // 4. Test Feed Population & Structure
    console.log('\n--- Testing Feed Fetch & Repost Population ---');
    const feedPosts = await Post.find({
      $or: [{ _id: originalPost._id }, { _id: repostRes.repostPost._id }]
    }).populate({
      path: 'originalPost',
      populate: { path: 'author', select: 'fullName email' }
    });

    const repostCardInFeed = feedPosts.find(p => p.isRepost);
    console.log('✓ Repost Card in Feed:', {
      isRepost: repostCardInFeed.isRepost,
      commentary: repostCardInFeed.commentary,
      originalAuthorName: repostCardInFeed.originalPost.author.fullName,
      originalContent: repostCardInFeed.originalPost.content
    });

    if (!repostCardInFeed || !repostCardInFeed.originalPost || repostCardInFeed.originalPost.content !== originalPost.content) {
      throw new Error('FAILED: Embedded original post structure invalid in feed query');
    }

    // 5. Test Un-reposting
    console.log('\n--- Testing Un-repost ---');
    const unrepostRes = await toggleRepostHandler(originalPost._id, userB, '');
    console.log('✓ Un-repost result:', unrepostRes);

    if (unrepostRes.isReposted !== false || unrepostRes.repostsCount !== 0) {
      throw new Error('FAILED: Un-repost count or flag mismatch');
    }

    const deletedRepostDoc = await Post.findOne({ author: userB._id, isRepost: true, originalPost: originalPost._id });
    console.log('✓ Repost Document status after un-repost:', deletedRepostDoc === null ? 'DELETED' : 'STILL EXISTS');
    if (deletedRepostDoc !== null) throw new Error('FAILED: Repost document was not deleted on un-repost');

    // Verify Original Post preserved
    const preservedOriginal = await Post.findById(originalPost._id);
    console.log('✓ Original Post preserved:', preservedOriginal !== null);
    if (!preservedOriginal) throw new Error('FAILED: Original post was deleted');

    // Clean up
    await Post.deleteMany({ author: { $in: [userA._id, userB._id] } });
    await Notification.deleteMany({ recipient: userA._id, type: 'POST_REPOST' });
    await User.deleteMany({ email: { $in: ['repost_author_test@psgcas.ac.in', 'repost_user_b@psgcas.ac.in'] } });

    console.log('\n========================================');
    console.log('🎉 ALL REPOST SYSTEM TESTS PASSED SUCCESSFULLY!');
    console.log('========================================');
  } catch (err) {
    console.error('❌ REPOST TEST FAILED:', err);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

runTest();
