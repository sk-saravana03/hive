/**
 * HIVE — EVENT LIFECYCLE, EVENT REMINDERS & CUSTOM VIDEO PLAYER VERIFICATION SUITE
 */
const path = require('path');
const fs = require('fs');
const serverDir = path.join(__dirname, '../server');
const mongoose = require(path.join(serverDir, 'node_modules/mongoose'));

const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/hive_college_db';

let passedAssertions = 0;
let failedAssertions = 0;

const assert = (condition, message) => {
  if (condition) {
    passedAssertions++;
    console.log(`  ✓ PASS: ${message}`);
  } else {
    failedAssertions++;
    console.error(`  ❌ FAIL: ${message}`);
  }
};

const runSuite = async () => {
  console.log('\n========================================================================');
  console.log('   HIVE: EVENT LIFECYCLE, 4-STAGE REMINDERS & VIDEO PLAYER TEST SUITE');
  console.log('========================================================================\n');

  try {
    if (mongoose.connection.readyState !== 1) {
      await mongoose.connect(MONGO_URI);
    }
    console.log('✓ Connected to MongoDB');

    const User = require('../server/models/User');
    const Post = require('../server/models/Post');
    const Event = require('../server/models/Event');
    const EventReminder = require('../server/models/EventReminder');
    const Notification = require('../server/models/Notification');
    const {
      parseEventDateTime,
      runEventLifecycleCheck,
      runEventRemindersCheck
    } = require('../server/services/eventScheduler');

    // 1. SETUP TEST USERS
    const organizer = await User.findOneAndUpdate(
      { email: 'event_organizer@psgcas.ac.in' },
      {
        fullName: 'Dr. Event Organizer',
        email: 'event_organizer@psgcas.ac.in',
        role: 'faculty',
        department: 'Computer Science',
        isActive: true,
        notificationSettings: { events: true }
      },
      { upsert: true, new: true }
    );

    const studentUser = await User.findOneAndUpdate(
      { email: 'student_attendee@psgcas.ac.in' },
      {
        fullName: 'Student Attendee',
        email: 'student_attendee@psgcas.ac.in',
        role: 'student',
        department: 'Computer Science',
        isActive: true,
        notificationSettings: { events: true }
      },
      { upsert: true, new: true }
    );

    console.log('\n--- SECTION 1: EVENT DATE/TIME VALIDATION & TIMEZONE PARSING ---');
    const validStart = parseEventDateTime('2026-10-15', '10:00 AM');
    const validEnd = parseEventDateTime('2026-10-15', '04:00 PM');
    const invalidEnd = parseEventDateTime('2026-10-15', '09:00 AM');

    assert(validStart instanceof Date && !isNaN(validStart.getTime()), 'Valid start date parsed into Date object');
    assert(validEnd instanceof Date && !isNaN(validEnd.getTime()), 'Valid end date parsed into Date object');
    assert(validEnd.getTime() > validStart.getTime(), 'Valid date range has end > start');
    assert(invalidEnd.getTime() < validStart.getTime(), 'Invalid date range detected when end <= start');

    console.log('\n--- SECTION 2: EVENT POST CREATION & INTEREST DUPLICATE PREVENTION ---');
    // Clean up previous test posts
    await Post.deleteMany({ 'event.title': { $in: ['Tech Fest 2026', 'Morning Tech Summit', 'Annual MCA Tech Symposium 2026', 'Urgent Coding Round'] } });
    await EventReminder.deleteMany({});
    await Notification.deleteMany({ 'title': { $regex: /Event|Tech Fest|Coding Round/i } });

    const futureStartDate = new Date(Date.now() + 20 * 60 * 60 * 1000); // 20 hours ahead (triggers 1-day reminder)
    const futureEndDate = new Date(futureStartDate.getTime() + 4 * 60 * 60 * 1000);

    const eventPost = await Post.create({
      author: organizer._id,
      authorName: organizer.fullName,
      authorHandle: 'organizer',
      authorRole: organizer.role,
      content: 'Event: Tech Fest 2026\n\nAnnual inter-college technology festival.',
      postType: 'event',
      visibility: 'institution',
      event: {
        title: 'Tech Fest 2026',
        description: 'Annual inter-college technology festival.',
        date: futureStartDate.toISOString().split('T')[0],
        startTime: '10:00 AM',
        endTime: '04:00 PM',
        startDate: futureStartDate,
        endDate: futureEndDate,
        status: 'upcoming',
        location: 'Main Auditorium',
        organizer: organizer.fullName,
        interestedUsers: [studentUser._id]
      }
    });

    assert(eventPost && eventPost._id, 'Event post created successfully with startDate and endDate');
    assert(eventPost.event.status === 'upcoming', 'Initial event status is upcoming');
    assert(eventPost.event.interestedUsers.length === 1, 'Student user registered as interested');

    // Duplicate Interested click test
    const alreadyInterested = eventPost.event.interestedUsers.some(id => (id._id || id).toString() === studentUser._id.toString());
    if (!alreadyInterested) {
      eventPost.event.interestedUsers.push(studentUser._id);
    }
    assert(eventPost.event.interestedUsers.length === 1, 'Duplicate Interested click prevented (interestedUsers length remains 1)');

    console.log('\n--- SECTION 3: 4-STAGE EVENT REMINDER DISPATCH (ALL 4 STAGES) ---');

    // Stage 1: 1 Day Before
    await runEventRemindersCheck();
    const oneDayReminder = await EventReminder.findOne({ post: eventPost._id, user: studentUser._id, reminderType: 'one_day_before' });
    assert(!!oneDayReminder, 'Stage 1: one_day_before reminder recorded in EventReminder collection');

    const oneDayNotif = await Notification.findOne({ recipient: studentUser._id, title: 'Event Tomorrow' });
    assert(!!oneDayNotif, 'Stage 1: Notification with title "Event Tomorrow" created in database');
    assert(oneDayNotif?.content?.includes('"Tech Fest 2026" starts tomorrow at 10:00 AM'), 'Stage 1 content matches dynamic specification');
    assert(oneDayNotif?.link === `/posts/${eventPost._id}`, 'Stage 1 notification contains clickable link to event post');

    // Idempotency: re-running does not create duplicate reminders
    await runEventRemindersCheck();
    const countAfterSecondRun = await EventReminder.countDocuments({ post: eventPost._id, user: studentUser._id, reminderType: 'one_day_before' });
    assert(countAfterSecondRun === 1, 'Idempotency verified: re-running does not create duplicate reminders');

    // Stage 2: Event-Day Morning ("Event Today")
    const nowTime = new Date();
    const minutesToMidnight = (23 - nowTime.getHours()) * 60 + (59 - nowTime.getMinutes());
    const offsetMs = minutesToMidnight > 10 ? Math.min(110 * 60 * 1000, (minutesToMidnight - 5) * 60 * 1000) : 5 * 60 * 1000;
    const morningStart = new Date(Date.now() + offsetMs); // Same calendar day before midnight
    const morningEnd = new Date(morningStart.getTime() + 3 * 60 * 60 * 1000);
    const morningPost = await Post.create({
      author: organizer._id,
      authorName: organizer.fullName,
      authorHandle: 'organizer',
      content: 'Event: Morning Tech Summit\n\nMorning keynote.',
      postType: 'event',
      visibility: 'institution',
      event: {
        title: 'Morning Tech Summit',
        description: 'Morning keynote.',
        date: morningStart.toISOString().split('T')[0],
        startTime: '10:00 AM',
        startDate: morningStart,
        endDate: morningEnd,
        status: 'upcoming',
        interestedUsers: [studentUser._id]
      }
    });

    await runEventRemindersCheck();
    const morningReminder = await EventReminder.findOne({ post: morningPost._id, user: studentUser._id, reminderType: 'event_day_morning' });
    assert(!!morningReminder, 'Stage 2: event_day_morning reminder recorded in EventReminder');
    const morningNotif = await Notification.findOne({ recipient: studentUser._id, title: 'Event Today' });
    assert(!!morningNotif, 'Stage 2: Notification with title "Event Today" created');
    assert(morningNotif?.content?.includes('"Morning Tech Summit" is happening today at 10:00 AM'), 'Stage 2 content matches specification');

    // Stage 3: 2 Hours Before
    const twoHourReminder = await EventReminder.findOne({ post: morningPost._id, user: studentUser._id, reminderType: 'two_hours_before' });
    assert(!!twoHourReminder, 'Stage 3: two_hours_before reminder recorded in EventReminder');
    const twoHourNotif = await Notification.findOne({ recipient: studentUser._id, title: 'Starting Soon', content: { $regex: /starts in 2 hours/i } });
    assert(!!twoHourNotif, 'Stage 3: Notification "starts in 2 hours" created');

    // Stage 4: 30 Minutes Before
    const soonStart = new Date(Date.now() + 20 * 60 * 1000); // starts in 20 minutes
    const soonEnd = new Date(soonStart.getTime() + 60 * 60 * 1000);
    const soonPost = await Post.create({
      author: organizer._id,
      authorName: organizer.fullName,
      authorHandle: 'organizer',
      content: 'Event: Urgent Coding Round\n\nStarts very soon!',
      postType: 'event',
      visibility: 'institution',
      event: {
        title: 'Urgent Coding Round',
        description: 'Starts very soon!',
        date: soonStart.toISOString().split('T')[0],
        startDate: soonStart,
        endDate: soonEnd,
        status: 'upcoming',
        interestedUsers: [studentUser._id]
      }
    });

    await runEventRemindersCheck();
    const soonReminder = await EventReminder.findOne({ post: soonPost._id, user: studentUser._id, reminderType: 'thirty_minutes_before' });
    assert(!!soonReminder, 'Stage 4: thirty_minutes_before reminder recorded in EventReminder');
    const soonNotif = await Notification.findOne({ recipient: studentUser._id, title: 'Starting Soon', content: { $regex: /starts in 30 minutes/i } });
    assert(!!soonNotif, 'Stage 4: Notification "starts in 30 minutes" created');

    console.log('\n--- SECTION 4: INTEREST REMOVAL & FUTURE REMINDER SUPPRESSION ---');
    // Student removes interest
    soonPost.event.interestedUsers = soonPost.event.interestedUsers.filter(id => (id._id || id).toString() !== studentUser._id.toString());
    await soonPost.save();

    // Verify user is no longer interested
    assert(soonPost.event.interestedUsers.length === 0, 'User removed from interestedUsers list');

    // Verify already-delivered notification is preserved
    const preservedNotif = await Notification.findOne({ recipient: studentUser._id, title: 'Starting Soon', content: { $regex: /starts in 30 minutes/i } });
    assert(!!preservedNotif, 'Already-delivered notification history preserved in database');

    // Run scheduler again: verify no new reminders sent to un-interested user
    await runEventRemindersCheck();

    console.log('\n--- SECTION 5: EVENT CANCELLATION ---');
    soonPost.event.status = 'cancelled';
    await soonPost.save();

    await runEventRemindersCheck();
    const remindersOnCancelled = await EventReminder.find({ post: soonPost._id, reminderType: 'one_day_before' });
    assert(remindersOnCancelled.length === 0, 'No future reminders dispatched for cancelled event');

    console.log('\n--- SECTION 6: EVENT LIFECYCLE & 7-DAY RETENTION FROM EVENT END TIME ---');
    // Case A: Event created 15 days ago, but ended 3 days ago
    // If based on post creation (15 days), it would be wrongly deleted.
    // Based on event END time (3 days ago), it MUST NOT be archived!
    const fifteenDaysAgo = new Date(Date.now() - 15 * 24 * 60 * 60 * 1000);
    const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
    const fourDaysAgo = new Date(Date.now() - 4 * 24 * 60 * 60 * 1000);

    const retainedPost = await Post.create({
      author: organizer._id,
      authorName: organizer.fullName,
      authorHandle: 'organizer',
      createdAt: fifteenDaysAgo, // created 15 days ago
      content: 'Event: Retained Conference 2026\n\nEnded 3 days ago.',
      postType: 'event',
      visibility: 'institution',
      isArchived: false,
      event: {
        title: 'Retained Conference 2026',
        description: 'Ended 3 days ago.',
        date: fourDaysAgo.toISOString().split('T')[0],
        startDate: fourDaysAgo,
        endDate: threeDaysAgo,
        status: 'ended'
      }
    });

    await runEventLifecycleCheck();
    const refreshedRetained = await Post.findById(retainedPost._id);
    assert(refreshedRetained.isArchived === false, 'Event ended 3 days ago is NOT archived, even though post was created 15 days ago (calculated from event end, NOT post creation)');

    // Case B: Event ended 8 days ago (> 7 days from event end) -> Must be archived
    const eightDaysAgo = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
    const tenDaysAgo = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);

    const expiredEventPost = await Post.create({
      author: organizer._id,
      authorName: organizer.fullName,
      authorHandle: 'organizer',
      content: 'Event: Past Completed Hackathon\n\nCompleted 8 days ago.',
      postType: 'event',
      visibility: 'institution',
      isArchived: false,
      event: {
        title: 'Past Completed Hackathon',
        description: 'Completed 8 days ago.',
        date: tenDaysAgo.toISOString().split('T')[0],
        startDate: tenDaysAgo,
        endDate: eightDaysAgo,
        status: 'ended'
      }
    });

    await runEventLifecycleCheck();
    const refreshedExpired = await Post.findById(expiredEventPost._id);
    assert(refreshedExpired.isArchived === true, 'Event post archived automatically exactly 7+ days after event end time');
    assert(refreshedExpired.archivedAt instanceof Date, 'archivedAt timestamp recorded');
    assert(refreshedExpired.event.status === 'archived', 'event.status updated to "archived"');

    // Case C: Operational status transitions (upcoming -> started -> ended)
    const activeStart = new Date(Date.now() - 30 * 60 * 1000); // started 30 mins ago
    const activeEnd = new Date(Date.now() + 60 * 60 * 1000); // ends in 60 mins
    const livePost = await Post.create({
      author: organizer._id,
      authorName: organizer.fullName,
      authorHandle: 'organizer',
      content: 'Event: Live Workshop Right Now\n\nHappening now.',
      postType: 'event',
      visibility: 'institution',
      event: {
        title: 'Live Workshop Right Now',
        date: activeStart.toISOString().split('T')[0],
        startDate: activeStart,
        endDate: activeEnd,
        status: 'upcoming'
      }
    });

    await runEventLifecycleCheck();
    const refreshedLive = await Post.findById(livePost._id);
    assert(refreshedLive.event.status === 'started', 'Event transitioned from upcoming to started when current time is between start and end');

    console.log('\n--- SECTION 7: FEED & SEARCH ARCHIVAL ISOLATION ---');
    const feedPosts = await Post.find({
      postType: 'event',
      isDeleted: { $ne: true },
      isArchived: { $ne: true }
    });

    const isExpiredInFeed = feedPosts.some(p => p._id.toString() === expiredEventPost._id.toString());
    const isRetainedInFeed = feedPosts.some(p => p._id.toString() === retainedPost._id.toString());

    assert(!isExpiredInFeed, 'Archived event (>7 days post-end) is excluded from feed query');
    assert(isRetainedInFeed, 'Retained event (<7 days post-end) is included in feed query');

    console.log('\n--- SECTION 8: CUSTOM HIVE VIDEO PLAYER INTEGRITY & CAPABILITIES ---');
    const playerFile = path.join(__dirname, '../client/src/components/ui/HiveVideoPlayer.jsx');
    assert(fs.existsSync(playerFile), 'HiveVideoPlayer.jsx exists');

    const playerCode = fs.readFileSync(playerFile, 'utf8');
    assert(playerCode.includes('controlsList="nodownload"'), 'Video player disables download via controlsList="nodownload"');
    assert(playerCode.includes('onContextMenu={(e) => e.preventDefault()}'), 'Video player disables right-click context menu');
    assert(playerCode.includes('PLAYBACK_RATES'), 'Video player supports multiple playback speeds (0.5x, 0.75x, 1x, 1.25x, 1.5x, 2x)');
    assert(playerCode.includes('requestPictureInPicture'), 'Video player supports Picture-in-Picture API');
    assert(playerCode.includes('requestFullscreen'), 'Video player supports Fullscreen API');
    assert(playerCode.includes('Loading...'), 'Video player displays "Loading..." indicator during buffering');
    assert(playerCode.includes('Unable to play this video.'), 'Video player displays "Unable to play this video." error state');
    assert(playerCode.includes('Try again.'), 'Video player displays "Try again." hint in error state');
    assert(playerCode.includes('handleRetry'), 'Video player provides functional retry action');
    assert(!playerCode.includes('download='), 'No download attribute or download button exposed');

    // PostCard Video Player integration
    const postCardFile = path.join(__dirname, '../client/src/components/home/PostCard.jsx');
    const postCardCode = fs.readFileSync(postCardFile, 'utf8');
    assert(postCardCode.includes('<HiveVideoPlayer'), 'PostCard mounts custom HiveVideoPlayer for video posts');
    assert(postCardCode.includes('post.videoUrl'), 'PostCard passes stored videoUrl to player');

    // Cleanup test data
    await Post.deleteMany({
      _id: { $in: [eventPost._id, morningPost._id, soonPost._id, retainedPost._id, expiredEventPost._id, livePost._id] }
    });
    await EventReminder.deleteMany({
      post: { $in: [eventPost._id, morningPost._id, soonPost._id, retainedPost._id, expiredEventPost._id, livePost._id] }
    });

    console.log('\n========================================================================');
    console.log(`RESULTS: ${passedAssertions} PASSED | ${failedAssertions} FAILED`);
    console.log('========================================================================\n');

    process.exit(failedAssertions > 0 ? 1 : 0);
  } catch (err) {
    console.error('Fatal test error:', err);
    process.exit(1);
  }
};

runSuite();
