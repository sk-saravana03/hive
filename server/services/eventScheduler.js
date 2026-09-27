const Post = require('../models/Post');
const Event = require('../models/Event');
const EventReminder = require('../models/EventReminder');
const User = require('../models/User');
const { createAppNotification } = require('./notificationService');

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Extracts date and hour info in the specified or application timezone (defaults to Asia/Kolkata).
 */
const getLocalDateInfo = (date, tz = process.env.APP_TIMEZONE || 'Asia/Kolkata') => {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).formatToParts(date);
    const m = {};
    parts.forEach(p => {
      m[p.type] = p.value;
    });
    return {
      dateStr: `${m.year}-${m.month}-${m.day}`,
      hour: parseInt(m.hour, 10),
      minute: parseInt(m.minute, 10)
    };
  } catch {
    return {
      dateStr: date.toISOString().split('T')[0],
      hour: date.getHours(),
      minute: date.getMinutes()
    };
  }
};

/**
 * Parses user-provided date & time strings into a reliable Date object.
 * Supports ISO strings, YYYY-MM-DD, and 12h/24h time strings (e.g., '10:00 AM', '16:30').
 */
const parseEventDateTime = (dateStr, timeStr) => {
  if (!dateStr) return null;

  // If already a valid ISO / date string that includes time
  const directDate = new Date(dateStr);
  if (!isNaN(directDate.getTime()) && dateStr.includes('T')) {
    return directDate;
  }

  // Normalize date string
  const cleanDateStr = String(dateStr).trim();
  let baseDate = new Date(cleanDateStr);
  if (isNaN(baseDate.getTime())) {
    baseDate = new Date();
  }

  const year = baseDate.getFullYear();
  const month = baseDate.getMonth();
  const day = baseDate.getDate();

  let hours = 9;
  let minutes = 0;

  if (timeStr && typeof timeStr === 'string') {
    const rawTime = timeStr.trim();
    const match12 = rawTime.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
    if (match12) {
      let h = parseInt(match12[1], 10);
      const m = parseInt(match12[2], 10);
      const meridiem = (match12[3] || '').toUpperCase();

      if (meridiem === 'PM' && h < 12) h += 12;
      if (meridiem === 'AM' && h === 12) h = 0;

      hours = h;
      minutes = m;
    }
  }

  return new Date(year, month, day, hours, minutes, 0, 0);
};

/**
 * Job A: Event Lifecycle Management & 7-Day Automatic Archival
 * Lifecycle: upcoming -> started -> ended -> archived
 * Archived after exactly 7 days from event.endDate (NOT post creation time).
 */
const runEventLifecycleCheck = async () => {
  try {
    const now = new Date();

    // Query active, non-archived event posts
    const eventPosts = await Post.find({
      $or: [{ postType: 'event' }, { 'event.title': { $exists: true, $ne: '' } }],
      isArchived: { $ne: true },
      isDeleted: { $ne: true }
    });

    for (const post of eventPosts) {
      if (!post.event) continue;

      let startDate = post.event.startDate;
      let endDate = post.event.endDate;

      // Fallback parse if startDate / endDate not yet populated on legacy posts
      if (!startDate && (post.event.date || post.event.startTime)) {
        startDate = parseEventDateTime(post.event.date, post.event.startTime) || post.createdAt;
        post.event.startDate = startDate;
      }
      if (!endDate && (post.event.date || post.event.endTime)) {
        endDate = parseEventDateTime(post.event.date, post.event.endTime) || new Date(startDate.getTime() + 2 * 60 * 60 * 1000);
        post.event.endDate = endDate;
      }

      if (!endDate) continue;

      let isModified = false;

      // Check 7-day retention after event end time
      const timeSinceEnd = now.getTime() - new Date(endDate).getTime();
      if (timeSinceEnd >= SEVEN_DAYS_MS) {
        post.isArchived = true;
        post.archivedAt = now;
        post.event.status = 'archived';
        isModified = true;

        // Also update associated standalone Event document if any
        await Event.updateMany(
          { $or: [{ associatedPost: post._id }, { title: post.event.title, createdBy: post.author }] },
          { $set: { status: 'archived' } }
        ).catch(() => {});
      } else if (post.event.status !== 'cancelled') {
        // Update operational status based on event dates
        let newStatus = post.event.status || 'upcoming';
        if (now < startDate) {
          newStatus = 'upcoming';
        } else if (now >= startDate && now < endDate) {
          newStatus = 'started';
        } else if (now >= endDate) {
          newStatus = 'ended';
        }

        if (post.event.status !== newStatus) {
          post.event.status = newStatus;
          isModified = true;

          // Also keep standalone Event document operational status synchronized
          await Event.updateMany(
            { $or: [{ associatedPost: post._id }, { title: post.event.title, createdBy: post.author }] },
            { $set: { status: newStatus === 'ended' ? 'completed' : newStatus === 'started' ? 'published' : 'published' } }
          ).catch(() => {});
        }
      }

      if (isModified) {
        await post.save();
      }
    }
  } catch (err) {
    console.error('Error during event lifecycle check:', err.message);
  }
};

/**
 * Job B: Event Reminders Check (4 exact stages)
 * 1. 1 day before ("Event starts tomorrow")
 * 2. Event-day morning ("Your interested event is happening today")
 * 3. 2 hours before ("Your event starts in 2 hours")
 * 4. 30 minutes before ("Your event starts in 30 minutes")
 */
const runEventRemindersCheck = async () => {
  try {
    const now = new Date();

    // Query active event posts with interested users that have not started yet
    const eventPosts = await Post.find({
      $or: [{ postType: 'event' }, { 'event.title': { $exists: true, $ne: '' } }],
      isArchived: { $ne: true },
      isDeleted: { $ne: true },
      'event.status': { $nin: ['cancelled', 'archived', 'ended'] },
      'event.startDate': { $gt: now },
      'event.interestedUsers.0': { $exists: true }
    });

    for (const post of eventPosts) {
      const { event } = post;
      if (!event || !event.startDate) continue;

      const startDate = new Date(event.startDate);
      const diffMs = startDate.getTime() - now.getTime();

      // Guard: Event has not already started
      if (diffMs <= 0) continue;

      // Guard: Event is not cancelled or archived
      if (['cancelled', 'archived', 'ended'].includes(event.status)) continue;

      const interestedUsers = Array.isArray(event.interestedUsers) ? event.interestedUsers : [];
      if (interestedUsers.length === 0) continue;

      const nowInfo = getLocalDateInfo(now);
      const startInfo = getLocalDateInfo(startDate);
      const isSameDay = nowInfo.dateStr === startInfo.dateStr;

      // Determine applicable reminder stages
      const activeStages = [];

      // 1. One day before (within 24 hours to 2 hours before start)
      if (diffMs <= 24 * 60 * 60 * 1000 && diffMs >= 2 * 60 * 60 * 1000) {
        activeStages.push({
          key: 'one_day_before',
          title: 'Event Tomorrow',
          content: `"${event.title}" starts tomorrow at ${event.startTime || 'scheduled time'}.`
        });
      }

      // 2. Event-day morning (same day, and hour >= 8 or within 12 hours)
      if (isSameDay && (nowInfo.hour >= 8 || diffMs <= 12 * 60 * 60 * 1000)) {
        activeStages.push({
          key: 'event_day_morning',
          title: 'Event Today',
          content: `"${event.title}" is happening today at ${event.startTime || 'scheduled time'}.`
        });
      }

      // 3. Two hours before
      if (diffMs <= 2 * 60 * 60 * 1000) {
        activeStages.push({
          key: 'two_hours_before',
          title: 'Starting Soon',
          content: `"${event.title}" starts in 2 hours.`
        });
      }

      // 4. Thirty minutes before
      if (diffMs <= 30 * 60 * 1000) {
        activeStages.push({
          key: 'thirty_minutes_before',
          title: 'Starting Soon',
          content: `"${event.title}" starts in 30 minutes.`
        });
      }

      // Dispatch to interested users
      for (const userId of interestedUsers) {
        const userIdStr = (userId._id || userId).toString();

        // Verification check before sending:
        // 1. Event still exists (post is not deleted)
        if (post.isDeleted) break;
        // 2. Event is not cancelled
        if (post.event.status === 'cancelled') break;
        // 3. Event has not already started
        if (new Date(post.event.startDate) <= now) break;
        // 4. User is still interested
        const isStillInterested = (post.event.interestedUsers || []).some(
          id => (id._id || id).toString() === userIdStr
        );
        if (!isStillInterested) continue;

        // 5. User is allowed to receive notifications (active and hasn't muted events)
        const recipientUser = await User.findById(userId).select('isActive notificationSettings');
        if (!recipientUser || recipientUser.isActive === false) continue;
        if (recipientUser.notificationSettings && recipientUser.notificationSettings.events === false) continue;

        for (const stage of activeStages) {
          try {
            // Idempotency check via EventReminder collection
            const existing = await EventReminder.findOne({
              post: post._id,
              user: userId,
              reminderType: stage.key
            });

            if (existing) continue;

            // Record reminder dispatch
            await EventReminder.create({
              post: post._id,
              event: post.event?._id || null,
              user: userId,
              reminderType: stage.key,
              sentAt: now
            });

            // Send notification via canonical notification service
            await createAppNotification({
              recipient: userId,
              sender: post.author,
              type: 'EVENT_REMINDER',
              priority: 'high',
              title: stage.title,
              content: stage.content,
              link: `/posts/${post._id}`,
              entityType: 'post',
              entityId: post._id.toString(),
              eventKey: `event-reminder-${post._id}-${userIdStr}-${stage.key}`
            });
          } catch (dispatchErr) {
            // Duplicate key error from compound index is safe to ignore (concurrency protection)
            if (dispatchErr.code !== 11000) {
              console.warn(`Reminder dispatch error (${stage.key}):`, dispatchErr.message);
            }
          }
        }
      }
    }
  } catch (err) {
    console.error('Error during event reminders check:', err.message);
  }
};

let schedulerInterval = null;

const startEventScheduler = () => {
  if (schedulerInterval) return;

  // Run initial pass after brief boot delay
  setTimeout(() => {
    runEventLifecycleCheck();
    runEventRemindersCheck();
  }, 5000);

  // Run every 60 seconds
  schedulerInterval = setInterval(() => {
    runEventLifecycleCheck();
    runEventRemindersCheck();
  }, 60 * 1000);

  console.log('⏰ Hive Event Lifecycle & Reminder Scheduler started (60s tick).');
};

const stopEventScheduler = () => {
  if (schedulerInterval) {
    clearInterval(schedulerInterval);
    schedulerInterval = null;
  }
};

module.exports = {
  parseEventDateTime,
  runEventLifecycleCheck,
  runEventRemindersCheck,
  startEventScheduler,
  stopEventScheduler
};
