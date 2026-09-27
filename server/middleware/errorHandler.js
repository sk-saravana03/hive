// Centralized Global Error Handler Middleware

const errorTrackingService = require('../services/errorTrackingService');
const logger = require('../services/logger');

const errorHandler = (err, req, res, next) => {
  const requestId = req.id || req.requestId || req.headers?.['x-request-id'] || `req_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
  try {
    if (!res.headersSent) {
      res.setHeader('X-Request-ID', requestId);
    }
  } catch (e) {}

  // 1. CORS Policy Violation
  if (err.message && err.message.includes('CORS Policy Violation')) {
    errorTrackingService.trackError(err, req);
    return res.status(403).json({
      success: false,
      message: err.message,
      error: {
        code: 'CORS_VIOLATION',
        message: err.message,
        requestId
      }
    });
  }

  // 2. Mongoose CastError (Invalid ObjectId)
  if (err.name === 'CastError' && err.kind === 'ObjectId') {
    const safeMsg = `Invalid identifier provided: ${err.value}`;
    errorTrackingService.trackError(err, req);
    return res.status(400).json({
      success: false,
      message: safeMsg,
      error: {
        code: 'INVALID_ID_FORMAT',
        message: safeMsg,
        requestId
      }
    });
  }

  // 3. Mongoose ValidationError
  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors || {}).map(e => e.message);
    const safeMsg = `Validation Error: ${messages.join(', ')}`;
    errorTrackingService.trackError(err, req);
    return res.status(400).json({
      success: false,
      message: safeMsg,
      error: {
        code: 'VALIDATION_ERROR',
        message: safeMsg,
        details: messages,
        requestId
      }
    });
  }

  // 4. Mongoose Duplicate Key Error (Code 11000)
  if (err.code === 11000) {
    const fields = Object.keys(err.keyValue || {}).join(', ');
    const safeMsg = `Duplicate resource error: A record with that ${fields || 'value'} already exists.`;
    errorTrackingService.trackError(err, req);
    return res.status(400).json({
      success: false,
      message: safeMsg,
      error: {
        code: 'DUPLICATE_KEY_ERROR',
        message: safeMsg,
        requestId
      }
    });
  }

  // 5. JWT Authentication Errors
  if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    const safeMsg = 'Invalid or expired authentication token.';
    errorTrackingService.trackError(err, req);
    return res.status(401).json({
      success: false,
      message: safeMsg,
      error: {
        code: 'AUTH_TOKEN_INVALID',
        message: safeMsg,
        requestId
      }
    });
  }

  // 6. Generic or Uncaught Application Error
  const statusCode = err.statusCode || (res.statusCode && res.statusCode !== 200 ? res.statusCode : 500);
  const isProduction = process.env.NODE_ENV === 'production';

  const defaultMessage = statusCode >= 500
    ? (isProduction ? 'An internal server error occurred. Please try again later.' : (err.message || 'Internal Server Error'))
    : (err.message || 'Request failed');

  // Track error in circular buffer
  errorTrackingService.trackError({ ...err, statusCode, message: defaultMessage }, req);

  // Structured Log
  logger.error(err.message || 'Unhandled application error', {
    requestId,
    route: req.originalUrl || req.url,
    method: req.method,
    statusCode,
    errorType: err.name || 'Error'
  });

  const errorResponse = {
    success: false,
    message: defaultMessage,
    error: {
      code: err.code || (statusCode >= 500 ? 'INTERNAL_SERVER_ERROR' : 'BAD_REQUEST'),
      message: defaultMessage,
      requestId
    }
  };

  // Stack trace strictly hidden in client responses unless explicitly requested in debug mode
  if (process.env.SHOW_DEBUG_STACK === 'true' && err.stack) {
    errorResponse.error.stack = err.stack;
  }

  return res.status(statusCode).json(errorResponse);
};

module.exports = errorHandler;
