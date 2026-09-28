const Hashtag = require('../models/Hashtag');
const Post = require('../models/Post');
const { getIO } = require('../socket');

/**
 * Extract hashtags from string content
 * Normalizes to canonical lowercase while preserving display format
 * @param {string} text
 * @returns {Array<{ canonical: string, displayName: string }>}
 */
const extractHashtags = (text) => {
  if (!text || typeof text !== 'string') return [];
  const matches = text.match(/([#＃][a-zA-Z0-9_\u0900-\u097F]+)/g);
  if (!matches) return [];

  const tagMap = new Map();
  matches.forEach((raw) => {
    let clean = raw.replace('＃', '#').trim();
    if (!clean.startsWith('#')) clean = `#${clean}`;
    const canonical = clean.toLowerCase();
    if (canonical.length > 1) {
      if (!tagMap.has(canonical)) {
        tagMap.set(canonical, clean);
      } else {
        // Prefer capitalized/CamelCase representation over all-lowercase
        const existing = tagMap.get(canonical);
        if (existing === canonical && clean !== canonical) {
          tagMap.set(canonical, clean);
        }
      }
    }
  });

  return Array.from(tagMap.entries()).map(([canonical, displayName]) => ({
    canonical,
    displayName
  }));
};

/**
 * Recalculate trending hashtags across all active Hive posts, update Hashtag collection,
 * and broadcast real-time update via Socket.IO.
 */
const recalculateAndBroadcastTrending = async (customIo = null) => {
  try {
    const posts = await Post.find({
      isDeleted: { $ne: true },
      isArchived: { $ne: true }
    })
      .select('content commentary tag tags hashtags createdAt likes repliesCount')
      .lean();

    const now = Date.now();
    const recentWindowMs = 7 * 24 * 60 * 60 * 1000; // 7 days recent window for campus context
    const statsMap = new Map();

    posts.forEach((p) => {
      const combinedText = [
        p.content || '',
        p.commentary || '',
        p.tag && p.tag.startsWith('#') ? p.tag : '',
        Array.isArray(p.tags) ? p.tags.join(' ') : '',
        Array.isArray(p.hashtags) ? p.hashtags.join(' ') : ''
      ].join(' ');

      const extracted = extractHashtags(combinedText);
      const isRecent = p.createdAt && (now - new Date(p.createdAt).getTime() <= recentWindowMs);
      const likes = (p.likes && p.likes.length) || 0;
      const replies = p.repliesCount || 0;
      const postDate = p.createdAt ? new Date(p.createdAt) : new Date();

      extracted.forEach(({ canonical, displayName }) => {
        if (!statsMap.has(canonical)) {
          statsMap.set(canonical, {
            tag: canonical,
            displayName,
            postCount: 0,
            recentCount: 0,
            likesCount: 0,
            repliesCount: 0,
            lastUsedAt: postDate
          });
        }

        const stat = statsMap.get(canonical);
        stat.postCount += 1;
        if (isRecent) stat.recentCount += 1;
        stat.likesCount += likes;
        stat.repliesCount += replies;
        if (postDate > stat.lastUsedAt) {
          stat.lastUsedAt = postDate;
        }
        // Upgrade displayName if capitalized
        if (stat.displayName === canonical && displayName !== canonical) {
          stat.displayName = displayName;
        }
      });
    });

    const activeList = Array.from(statsMap.values()).map((stat) => {
      // Score algorithm: recent usage (x5) + total posts (x2) + engagement (likes x 1.5, replies x 2.5)
      const score = Math.round(
        stat.recentCount * 5 +
        stat.postCount * 2 +
        stat.likesCount * 1.5 +
        stat.repliesCount * 2.5
      );
      return {
        ...stat,
        score
      };
    });

    // Update Hashtag collection
    const bulkOps = activeList.map((item) => ({
      updateOne: {
        filter: { tag: item.tag },
        update: {
          $set: {
            displayName: item.displayName,
            postCount: item.postCount,
            recentCount: item.recentCount,
            score: item.score,
            lastUsedAt: item.lastUsedAt
          }
        },
        upsert: true
      }
    }));

    if (bulkOps.length > 0) {
      await Hashtag.bulkWrite(bulkOps);
    }

    // Sort activeList by score descending, then postCount descending
    activeList.sort((a, b) => b.score - a.score || b.postCount - a.postCount || b.lastUsedAt - a.lastUsedAt);

    const trending = activeList.slice(0, 10).map((t) => ({
      hashtag: t.displayName || t.tag,
      canonical: t.tag,
      count: `${t.postCount.toLocaleString()} ${t.postCount === 1 ? 'Post' : 'Posts'}`,
      countNum: t.postCount,
      recentCount: t.recentCount,
      category: 'CAMPUS TRENDING',
      score: t.score
    }));

    // Real-time broadcast to all connected clients
    const io = customIo || getIO();
    if (io) {
      io.emit('hashtags:trending-updated', { trending });
    }

    return trending;
  } catch (error) {
    console.error('Error recalculating trending hashtags:', error);
    return [];
  }
};

module.exports = {
  extractHashtags,
  recalculateAndBroadcastTrending
};
