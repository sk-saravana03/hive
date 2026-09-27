// Security Sanitizer Middleware for Hive Network (NoSQL Injection & XSS Defense)

/**
 * Recursively sanitizes an object against MongoDB query injection operators ($gt, $ne, $where, etc.)
 * @param {any} target
 * @returns {any}
 */
const sanitizeNoSql = (target) => {
  if (target === null || typeof target !== 'object') {
    return target;
  }

  if (Array.isArray(target)) {
    return target.map(sanitizeNoSql);
  }

  const cleaned = {};
  for (const key of Object.keys(target)) {
    // Strip keys starting with $ or containing . (Mongo operator/traversal keys)
    if (key.startsWith('$') || key.includes('.')) {
      continue;
    }
    cleaned[key] = sanitizeNoSql(target[key]);
  }
  return cleaned;
};

/**
 * Neutralizes XSS script tags and inline event handler payloads
 * @param {string} str
 * @returns {string}
 */
const sanitizeXssString = (str) => {
  if (typeof str !== 'string') return str;
  return str
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/on\w+\s*=/gi, '');
};

const sanitizeXss = (target) => {
  if (typeof target === 'string') {
    return sanitizeXssString(target);
  }
  if (target === null || typeof target !== 'object') {
    return target;
  }
  if (Array.isArray(target)) {
    return target.map(sanitizeXss);
  }

  const cleaned = {};
  for (const [k, v] of Object.entries(target)) {
    cleaned[k] = sanitizeXss(v);
  }
  return cleaned;
};

/**
 * Express middleware to sanitize incoming request bodies and query parameters
 */
const securitySanitizer = (req, res, next) => {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeNoSql(req.body);
    req.body = sanitizeXss(req.body);
  }

  if (req.query && typeof req.query === 'object') {
    req.query = sanitizeNoSql(req.query);
    req.query = sanitizeXss(req.query);
  }

  if (req.params && typeof req.params === 'object') {
    req.params = sanitizeNoSql(req.params);
  }

  next();
};

module.exports = {
  securitySanitizer,
  sanitizeNoSql,
  sanitizeXss
};
