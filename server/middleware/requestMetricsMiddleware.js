// Request Observability Middleware & Bounded Metrics Aggregator

const crypto = require('crypto');

class MetricsStore {
  constructor(maxBuffer = 1000) {
    this.maxBuffer = maxBuffer;
    this.records = [];
    this.totalRequests = 0;
    this.total4xx = 0;
    this.total5xx = 0;
    this.routeStats = new Map(); // routeKey -> { count, totalDuration, maxDuration, minDuration, errors }
  }

  record(reqRecord) {
    if (!reqRecord.timestamp) reqRecord.timestamp = new Date();
    this.totalRequests++;
    if (reqRecord.statusCode >= 400 && reqRecord.statusCode < 500) {
      this.total4xx++;
    } else if (reqRecord.statusCode >= 500) {
      this.total5xx++;
    }

    this.records.push(reqRecord);
    if (this.records.length > this.maxBuffer) {
      this.records.shift();
    }

    // Route-level aggregation
    const routeKey = `${reqRecord.method} ${reqRecord.route}`;
    let rStat = this.routeStats.get(routeKey);
    if (!rStat) {
      rStat = {
        route: reqRecord.route,
        method: reqRecord.method,
        count: 0,
        totalDuration: 0,
        maxDuration: 0,
        minDuration: Infinity,
        errors: 0
      };
      this.routeStats.set(routeKey, rStat);
    }

    rStat.count++;
    rStat.totalDuration += reqRecord.durationMs;
    if (reqRecord.durationMs > rStat.maxDuration) rStat.maxDuration = reqRecord.durationMs;
    if (reqRecord.durationMs < rStat.minDuration) rStat.minDuration = reqRecord.durationMs;
    if (reqRecord.statusCode >= 400) rStat.errors++;
  }

  recordRequest(reqRecord) {
    this.record({
      method: reqRecord.method || 'GET',
      route: reqRecord.route || reqRecord.originalUrl || '/',
      statusCode: reqRecord.statusCode || reqRecord.status || 200,
      durationMs: reqRecord.durationMs || 0,
      timestamp: reqRecord.timestamp || new Date()
    });
  }

  getMetrics(windowMinutes = 15) {
    const now = Date.now();
    const windowMs = windowMinutes * 60 * 1000;
    const windowRecords = this.records.filter(r => now - r.timestamp.getTime() <= windowMs);

    const count = windowRecords.length;
    const requestsPerMinute = windowMinutes > 0 ? parseFloat((count / windowMinutes).toFixed(2)) : count;

    if (count === 0) {
      return {
        windowMinutes,
        requestsCount: 0,
        requestsPerMinute: 0,
        latency: {
          avgMs: 0,
          p50Ms: 0,
          p95Ms: 0,
          p99Ms: 0
        },
        errorRates: {
          rate4xx: 0,
          rate5xx: 0,
          totalErrorRate: 0
        },
        totalLifetimeRequests: this.totalRequests,
        slowEndpoints: [],
        topEndpoints: []
      };
    }

    // Latency Percentiles
    const durations = windowRecords.map(r => r.durationMs).sort((a, b) => a - b);
    const avgDuration = Math.round(durations.reduce((a, b) => a + b, 0) / count);
    const p50 = durations[Math.floor(count * 0.5)] || 0;
    const p95 = durations[Math.floor(count * 0.95)] || durations[count - 1] || 0;
    const p99 = durations[Math.floor(count * 0.99)] || durations[count - 1] || 0;

    // Error Rates in Window
    const err4xxInWindow = windowRecords.filter(r => r.statusCode >= 400 && r.statusCode < 500).length;
    const err5xxInWindow = windowRecords.filter(r => r.statusCode >= 500).length;

    const rate4xx = parseFloat(((err4xxInWindow / count) * 100).toFixed(2));
    const rate5xx = parseFloat(((err5xxInWindow / count) * 100).toFixed(2));
    const totalErrorRate = parseFloat((((err4xxInWindow + err5xxInWindow) / count) * 100).toFixed(2));

    // Route Rankings
    const allRoutes = Array.from(this.routeStats.values()).map(r => ({
      route: r.route,
      method: r.method,
      requestCount: r.count,
      avgLatencyMs: Math.round(r.totalDuration / r.count),
      maxLatencyMs: r.maxDuration,
      errorCount: r.errors,
      errorRate: parseFloat(((r.errors / r.count) * 100).toFixed(1))
    }));

    const slowEndpoints = [...allRoutes].sort((a, b) => b.avgLatencyMs - a.avgLatencyMs).slice(0, 5);
    const topEndpoints = [...allRoutes].sort((a, b) => b.requestCount - a.requestCount).slice(0, 5);

    return {
      windowMinutes,
      requestsCount: count,
      requestsPerMinute,
      latency: {
        avgMs: avgDuration,
        p50Ms: p50,
        p95Ms: p95,
        p99Ms: p99
      },
      errorRates: {
        rate4xx,
        rate5xx,
        totalErrorRate
      },
      totalLifetimeRequests: this.totalRequests,
      slowEndpoints,
      topEndpoints
    };
  }

  clear() {
    this.records = [];
    this.totalRequests = 0;
    this.total4xx = 0;
    this.total5xx = 0;
    this.routeStats.clear();
  }
}

const metricsStore = new MetricsStore(1000);

/**
 * Normalizes route path by replacing MongoDB ObjectIds or UUIDs with :id parameter
 */
const normalizeRoutePath = (path) => {
  if (!path) return '/';
  return path
    .replace(/[0-9a-fA-F]{24}/g, ':id')
    .replace(/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/g, ':uuid');
};

const requestMetricsMiddleware = (req, res, next) => {
  // 1. Correlation ID Generation or Propagation
  const incomingId = req.headers['x-request-id'];
  const requestId = incomingId && typeof incomingId === 'string' && incomingId.trim().length > 0
    ? incomingId.trim()
    : crypto.randomUUID();

  req.id = requestId;
  req.requestId = requestId;
  res.setHeader('X-Request-ID', requestId);

  const startTime = process.hrtime();
  const reqTimestamp = new Date();

  // 2. Intercept response finish to compute metrics
  res.on('finish', () => {
    const diff = process.hrtime(startTime);
    const durationMs = Math.round((diff[0] * 1e3) + (diff[1] * 1e-6));

    const rawPath = req.baseUrl ? `${req.baseUrl}${req.path || ''}` : (req.originalUrl || req.url || '/').split('?')[0];
    const route = normalizeRoutePath(rawPath);

    metricsStore.record({
      requestId,
      method: req.method,
      route,
      statusCode: res.statusCode,
      durationMs,
      timestamp: reqTimestamp
    });
  });

  next();
};

module.exports = {
  requestMetricsMiddleware,
  metricsStore,
  normalizeRoutePath
};
