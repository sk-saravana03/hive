// In-Memory Sliding Window Rate Limiter for Hive Network

class MemoryStore {
  constructor() {
    this.hits = new Map();
    // Cleanup expired entries every 5 minutes
    setInterval(() => this.cleanup(), 5 * 60 * 1000);
  }

  increment(key, windowMs) {
    const now = Date.now();
    let record = this.hits.get(key);

    if (!record || now > record.resetTime) {
      record = {
        count: 1,
        resetTime: now + windowMs
      };
    } else {
      record.count += 1;
    }

    this.hits.set(key, record);
    return record;
  }

  cleanup() {
    const now = Date.now();
    for (const [key, record] of this.hits.entries()) {
      if (now > record.resetTime) {
        this.hits.delete(key);
      }
    }
  }

  clear() {
    this.hits.clear();
  }
}

const store = new MemoryStore();

/**
 * Creates a rate limiting Express middleware
 * @param {Object} options
 * @param {number} options.windowMs - Time window in milliseconds
 * @param {number} options.max - Max allowed requests in windowMs
 * @param {string} options.message - Error message to return on 429
 * @param {Function} [options.keyGenerator] - Custom key generator function
 */
const createRateLimiter = (options) => {
  const windowMs = options.windowMs || 15 * 60 * 1000;
  const max = options.max || 100;
  const message = options.message || 'Too many requests. Please try again later.';
  const keyGenerator = options.keyGenerator || ((req) => req.ip || req.connection?.remoteAddress || 'unknown');

  return (req, res, next) => {
    // Enable rate limiting in production OR when explicitly enabled via process.env.ENABLE_RATE_LIMITING === 'true'
    const isEnabled = process.env.NODE_ENV === 'production' || process.env.ENABLE_RATE_LIMITING === 'true';
    if (!isEnabled) {
      return next();
    }

    const key = keyGenerator(req);
    const record = store.increment(key, windowMs);

    res.setHeader('X-RateLimit-Limit', max);
    res.setHeader('X-RateLimit-Remaining', Math.max(0, max - record.count));
    res.setHeader('X-RateLimit-Reset', Math.ceil(record.resetTime / 1000));

    if (record.count > max) {
      const retryAfterSec = Math.ceil((record.resetTime - Date.now()) / 1000);
      res.setHeader('Retry-After', retryAfterSec);

      return res.status(429).json({
        success: false,
        message: `${message} (Try again in ${Math.ceil(retryAfterSec / 60)} minutes)`,
        retryAfter: retryAfterSec
      });
    }

    next();
  };
};

// 1. Strict Auth Limiter (Login, OTP, Password Reset: Max 10 in prod, 100 in dev)
const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'production' ? 10 : 100,
  message: 'Security Alert: Too many authentication attempts.',
  keyGenerator: (req) => {
    const ip = req.ip || 'ip';
    const email = req.body?.email ? req.body.email.toLowerCase().trim() : '';
    return `auth_${ip}_${email}`;
  }
});

// 2. Post Creation Limiter (Max 15 posts / 10 min)
const postCreationLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 15,
  message: 'Slow down: You have reached the publication limit for this time window.',
  keyGenerator: (req) => `post_${req.user?._id || req.ip}`
});

// 3. Messaging Rate Limiter (Max 60 messages / 1 min)
const messagingLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 60,
  message: 'Messaging rate limit exceeded. Please slow down.',
  keyGenerator: (req) => `msg_${req.user?._id || req.ip}`
});

// 4. Call Creation & Join Limiter (Max 15 call attempts / 5 min)
const callLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  max: 15,
  message: 'Call initiation limit reached. Please wait before starting another call.',
  keyGenerator: (req) => `call_${req.user?._id || req.ip}`
});

// 5. Search Rate Limiter (Max 30 search queries / 1 min)
const searchLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 30,
  message: 'Search query rate limit exceeded. Please slow down.',
  keyGenerator: (req) => `search_${req.user?._id || req.ip}`
});

// 6. Media Upload Rate Limiter (Max 10 uploads / 5 min)
const uploadLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  max: 10,
  message: 'Media upload rate limit reached.',
  keyGenerator: (req) => `upload_${req.user?._id || req.ip}`
});

// 7. Report Generation Rate Limiter (Max 20 reports / 5 min)
const reportLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  max: 20,
  message: 'Report generation rate limit reached.',
  keyGenerator: (req) => `report_${req.user?._id || req.ip}`
});

// 8. General API Limiter (Max 500 requests / 15 min)
const apiLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 500,
  message: 'Too many API requests from this client.'
});

module.exports = {
  store,
  createRateLimiter,
  authLimiter,
  postCreationLimiter,
  messagingLimiter,
  callLimiter,
  searchLimiter,
  uploadLimiter,
  reportLimiter,
  apiLimiter
};
