// Centralized Application Error Tracking Service

class ErrorTrackingService {
  constructor(maxErrors = 200) {
    this.maxErrors = maxErrors;
    this.errors = [];
  }

  /**
   * Tracks an error event with safe sanitized metadata and correlation ID
   */
  trackError(err, req = null) {
    const timestamp = new Date();
    const errorType = err.name || 'Error';
    const safeMessage = err.message || 'Unknown application error';
    const status = err.status || err.statusCode || 500;

    let route = 'internal';
    let method = 'internal';
    let requestId = null;
    let userId = null;
    let organizationId = null;

    if (req) {
      route = req.baseUrl ? `${req.baseUrl}${req.path || ''}` : req.originalUrl || req.url || 'unknown';
      method = req.method || 'GET';
      requestId = req.id || req.requestId || req.headers?.['x-request-id'] || null;
      userId = req.user?._id?.toString() || null;
      organizationId = req.organization?._id?.toString() || req.body?.organization || null;
    }

    const errorEvent = {
      id: `err_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
      timestamp,
      route,
      method,
      status,
      errorType,
      safeMessage,
      requestId,
      userId,
      organizationId
    };

    this.errors.unshift(errorEvent);
    if (this.errors.length > this.maxErrors) {
      this.errors.pop();
    }

    return errorEvent;
  }

  /**
   * Retrieves recent error events with optional filtering
   */
  getRecentErrors(limit = 50, filter = {}) {
    let result = [...this.errors];

    if (filter.status) {
      result = result.filter(e => e.status === parseInt(filter.status));
    }
    if (filter.errorType) {
      result = result.filter(e => e.errorType.toLowerCase() === filter.errorType.toLowerCase());
    }
    if (filter.route) {
      result = result.filter(e => e.route.toLowerCase().includes(filter.route.toLowerCase()));
    }

    return result.slice(0, Math.min(parseInt(limit) || 50, this.maxErrors));
  }

  /**
   * Aggregates error statistics
   */
  getErrorStats() {
    const total = this.errors.length;
    const byStatus = {};
    const byType = {};
    const byRoute = {};

    for (const e of this.errors) {
      byStatus[e.status] = (byStatus[e.status] || 0) + 1;
      byType[e.errorType] = (byType[e.errorType] || 0) + 1;
      byRoute[e.route] = (byRoute[e.route] || 0) + 1;
    }

    // Top error routes
    const topRoutes = Object.entries(byRoute)
      .map(([route, count]) => ({ route, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    return {
      totalRecorded: total,
      byStatus,
      byType,
      topRoutes
    };
  }

  clearErrors() {
    this.errors = [];
  }
}

const errorTrackingService = new ErrorTrackingService();

module.exports = errorTrackingService;

