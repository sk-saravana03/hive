const express = require('express');
const cors = require('cors');
const path = require('path');
const dotenv = require('dotenv');
const mongoose = require('mongoose');

// Load central root .env file
dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config(); // fallback

// --- 1. SECRETS & PRODUCTION HARDENING VALIDATION ---
const INSECURE_DEFAULT_SECRETS = [
  'hive_college_secret_key_2026',
  'secret',
  'secretkey',
  '12345',
  'your_production_secure_jwt_secret_key_minimum_32_chars_long'
];

if (process.env.NODE_ENV === 'production') {
  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret || INSECURE_DEFAULT_SECRETS.includes(jwtSecret.trim())) {
    console.error('\n====================================================');
    console.error('❌ CRITICAL SECURITY FATAL ERROR:');
    console.error('   JWT_SECRET is missing or set to an insecure default in PRODUCTION mode.');
    console.error('   Set a strong JWT_SECRET environment variable before starting in production.');
    console.error('====================================================\n');
    process.exit(1);
  }
}

const connectDB = require('./config/db');

// Connect to MongoDB
connectDB();

const app = express();
app.disable('x-powered-by');

// Security Middleware (NoSQL Injection, XSS, & API Rate Limiting)
const { securitySanitizer } = require('./middleware/securitySanitizer');
const { apiLimiter } = require('./middleware/rateLimiter');

// --- 2. CORS HARDENING ---
const getCorsOptions = () => {
  return {
    origin: (origin, callback) => {
      // Allow requests with no origin (e.g. mobile apps, curl, server-to-server)
      if (!origin) return callback(null, true);

      if (process.env.NODE_ENV === 'production') {
        const allowedOrigins = process.env.CLIENT_URL
          ? process.env.CLIENT_URL.split(',').map(u => u.trim())
          : [];

        if (allowedOrigins.includes(origin)) {
          return callback(null, true);
        } else {
          return callback(new Error(`CORS Policy Violation: Origin '${origin}' is not authorized in production mode.`));
        }
      } else {
        // Development mode: Allow standard local development origins
        const devAllowedOrigins = [
          'http://localhost:5173',
          'http://localhost:3000',
          'http://127.0.0.1:5173',
          'http://127.0.0.1:3000',
          process.env.CLIENT_URL
        ].filter(Boolean);

        if (devAllowedOrigins.includes(origin) || origin.startsWith('http://localhost') || origin.startsWith('http://127.0.0.1')) {
          return callback(null, true);
        }
        return callback(null, true); // Fallback for local testing
      }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Range'],
    exposedHeaders: ['Content-Range', 'Accept-Ranges', 'Content-Length']
  };
};

const { requestMetricsMiddleware } = require('./middleware/requestMetricsMiddleware');

app.use(cors(getCorsOptions()));
app.use(requestMetricsMiddleware);

// --- 3. SECURITY HEADERS & HTTPS ENFORCEMENT ---
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    if (req.headers['x-forwarded-proto'] && req.headers['x-forwarded-proto'] !== 'https') {
      return res.redirect(`https://${req.headers.host}${req.url}`);
    }
  }
  next();
});

// Payload Body Limits
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ limit: '15mb', extended: true }));
app.use(securitySanitizer);
// Static media & file attachments serving
const fs = require('fs');
const uploadsPath = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsPath)) {
  fs.mkdirSync(uploadsPath, { recursive: true });
}
app.use('/uploads', express.static(uploadsPath));
app.use('/api', apiLimiter);

// --- 4. MOUNT API ROUTES ---
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/posts', require('./routes/postRoutes'));
app.use('/api/messages', require('./routes/messageRoutes'));
app.use('/api/explore', require('./routes/exploreRoutes'));
app.use('/api/search', require('./routes/searchRoutes'));
app.use('/api/notifications', require('./routes/notificationRoutes'));
app.use('/api/users', require('./routes/userRoutes'));
app.use('/api/communities', require('./routes/communityRoutes'));
app.use('/api/discussions', require('./routes/discussionRoutes'));
app.use('/api/alumni', require('./routes/alumniRoutes'));
app.use('/api/media', require('./routes/mediaRoutes'));
app.use('/api/admin', require('./routes/adminRoutes'));
app.use('/api/management', require('./routes/managementRoutes'));
app.use('/api/organizations', require('./routes/organizationRoutes'));
app.use('/api/groups', require('./routes/groupRoutes'));
app.use('/api/calls', require('./routes/callRoutes'));
app.use('/api/events', require('./routes/eventRoutes'));
app.use('/api/connections', require('./routes/connectionRoutes'));
app.use('/api/network', require('./routes/connectionRoutes'));
app.use('/api/analytics', require('./routes/analyticsRoutes'));
app.use('/api/reports', require('./routes/reportRoutes'));
app.use('/api/intelligence', require('./routes/intelligenceRoutes'));
app.use('/api/moderation', require('./routes/moderationRoutes'));
app.use('/api/system-health', require('./routes/systemHealthRoutes'));
app.use('/api/observability', require('./routes/systemHealthRoutes'));

// --- 5. HEALTH CHECK ENDPOINTS ---
// Standard General Health (Backward-compatible with Phase 0-19)
app.get('/api/health', (req, res) => {
  const dbState = mongoose.connection.readyState;
  const isHealthy = dbState === 1;

  const statusMap = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting'
  };

  if (!isHealthy) {
    return res.status(503).json({
      status: 'degraded',
      server: 'Hive College Network API',
      database: statusMap[dbState] || 'unknown',
      timestamp: new Date().toISOString()
    });
  }

  return res.status(200).json({
    status: 'online',
    server: 'Hive College Network API',
    institution: 'PSG College of Arts and Science',
    database: 'connected',
    timestamp: new Date().toISOString()
  });
});

// Liveness Probe: Determines whether the process is alive
app.get('/api/health/live', (req, res) => {
  return res.status(200).json({
    status: 'alive',
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString()
  });
});

// Readiness Probe: Determines whether required dependencies are ready
app.get('/api/health/ready', (req, res) => {
  const dbState = mongoose.connection.readyState;
  if (dbState === 1) {
    return res.status(200).json({
      status: 'ready',
      database: 'connected',
      timestamp: new Date().toISOString()
    });
  }

  return res.status(503).json({
    status: 'not_ready',
    database: dbState === 2 ? 'connecting' : 'disconnected',
    timestamp: new Date().toISOString()
  });
});

// Detailed / Deep Health Probe: Operational telemetry without leaking secrets
app.get(['/api/health/detailed', '/api/health/deep'], async (req, res) => {
  try {
    const { getProcessHealth, getDatabaseHealth, getSocketHealth, getStorageHealth, getDisasterRecoveryReadiness } = require('./services/healthService');
    const processHealth = getProcessHealth();
    const dbHealth = await getDatabaseHealth();
    const socketHealth = getSocketHealth();
    const storageHealth = getStorageHealth();
    const recovery = await getDisasterRecoveryReadiness();

    const isHealthy = dbHealth.connectionState === 'connected' && dbHealth.status !== 'critical';
    const statusCode = isHealthy ? 200 : 503;

    return res.status(statusCode).json({
      status: isHealthy ? 'healthy' : 'degraded',
      timestamp: new Date().toISOString(),
      process: processHealth,
      database: dbHealth,
      realtime: socketHealth,
      storage: storageHealth,
      recoveryReadiness: recovery.status
    });
  } catch (err) {
    return res.status(500).json({ status: 'error', message: err.message });
  }
});

// --- 6. UNMATCHED ROUTE 404 HANDLER ---
app.use('/api/*', (req, res) => {
  return res.status(404).json({
    success: false,
    message: `API endpoint not found: ${req.method} ${req.originalUrl}`
  });
});

// --- 7. CENTRALIZED ERROR HANDLING MIDDLEWARE ---
const errorHandler = require('./middleware/errorHandler');
app.use(errorHandler);

// --- 8. HTTP SERVER & SOCKET.IO INITIALIZATION ---
const http = require('http');
const { initSocket } = require('./socket');
const { startEventScheduler, stopEventScheduler } = require('./services/eventScheduler');

const server = http.createServer(app);
initSocket(server);

const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {
  console.log(`🚀 Hive Server & Socket.IO active on port ${PORT} [http://localhost:${PORT}]`);
  startEventScheduler();
});

// --- 9. GRACEFUL SHUTDOWN HANDLERS ---
const gracefulShutdown = (signal) => {
  console.log(`\n⚠️ [Hive Server] Received ${signal}. Initiating graceful shutdown...`);
  stopEventScheduler();
  server.close(async () => {
    console.log('✅ [Hive Server] HTTP server closed.');
    try {
      await mongoose.connection.close();
      console.log('✅ [Hive DB] MongoDB connection closed cleanly.');
      process.exit(0);
    } catch (e) {
      console.error('❌ [Hive DB] Error closing MongoDB connection:', e.message);
      process.exit(1);
    }
  });
};

process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));

process.on('uncaughtException', (err) => {
  console.error('🚨 [Hive Server] Uncaught Exception:', err);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('🚨 [Hive Server] Unhandled Rejection at:', promise, 'reason:', reason);
});

module.exports = app;
