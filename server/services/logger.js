// Structured JSON Logger with Sensitive Data Redaction

const SENSITIVE_PATTERNS = [
  /password/i,
  /token/i,
  /authorization/i,
  /jwt/i,
  /secret/i,
  /cookie/i,
  /mongo_uri/i,
  /key/i,
  /credential/i
];

/**
 * Deeply redacts sensitive keys from objects before serialization
 */
const redactSensitive = (obj, depth = 0) => {
  if (depth > 5 || !obj || typeof obj !== 'object') return obj;

  if (Array.isArray(obj)) {
    return obj.map(item => redactSensitive(item, depth + 1));
  }

  const sanitized = {};
  for (const [k, v] of Object.entries(obj)) {
    const isSensitive = SENSITIVE_PATTERNS.some(pattern => pattern.test(k));
    if (isSensitive) {
      sanitized[k] = '[REDACTED]';
    } else if (v && typeof v === 'object') {
      sanitized[k] = redactSensitive(v, depth + 1);
    } else {
      sanitized[k] = v;
    }
  }
  return sanitized;
};

const LOG_LEVELS = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
  critical: 50
};

const currentLevel = process.env.LOG_LEVEL ? process.env.LOG_LEVEL.toLowerCase() : 'info';
const minLevelValue = LOG_LEVELS[currentLevel] || 20;

const formatLog = (level, message, meta = {}) => {
  const cleanMeta = redactSensitive(meta);
  return {
    timestamp: new Date().toISOString(),
    level,
    message,
    ...(cleanMeta.requestId && { requestId: cleanMeta.requestId }),
    ...(cleanMeta.route && { route: cleanMeta.route }),
    ...(cleanMeta.method && { method: cleanMeta.method }),
    ...(cleanMeta.statusCode !== undefined && { statusCode: cleanMeta.statusCode }),
    ...(cleanMeta.duration !== undefined && { duration: cleanMeta.duration }),
    ...cleanMeta
  };
};

const output = (level, formatted) => {
  const jsonStr = JSON.stringify(formatted);
  if (level === 'error' || level === 'critical') {
    console.error(jsonStr);
  } else if (level === 'warn') {
    console.warn(jsonStr);
  } else {
    console.log(jsonStr);
  }
};

const logger = {
  debug: (message, meta = {}) => {
    if (minLevelValue <= LOG_LEVELS.debug) {
      output('debug', formatLog('debug', message, meta));
    }
  },
  info: (message, meta = {}) => {
    if (minLevelValue <= LOG_LEVELS.info) {
      output('info', formatLog('info', message, meta));
    }
  },
  warn: (message, meta = {}) => {
    if (minLevelValue <= LOG_LEVELS.warn) {
      output('warn', formatLog('warn', message, meta));
    }
  },
  error: (message, meta = {}) => {
    if (minLevelValue <= LOG_LEVELS.error) {
      output('error', formatLog('error', message, meta));
    }
  },
  critical: (message, meta = {}) => {
    if (minLevelValue <= LOG_LEVELS.critical) {
      output('critical', formatLog('critical', message, meta));
    }
  },
  redactSensitive
};

module.exports = logger;

