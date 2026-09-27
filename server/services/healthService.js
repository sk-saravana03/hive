// Application & Infrastructure Health Service

const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');
const { getIO } = require('../socket');
const BackupRecord = require('../models/BackupRecord');

/**
 * Measures Node.js process runtime health
 */
const getProcessHealth = () => {
  const memory = process.memoryUsage();
  return {
    uptimeSeconds: Math.max(1, Math.floor(process.uptime())),
    nodeVersion: process.version,
    platform: process.platform,
    pid: process.pid,
    memory: {
      rssMb: parseFloat((memory.rss / (1024 * 1024)).toFixed(2)),
      heapTotalMb: parseFloat((memory.heapTotal / (1024 * 1024)).toFixed(2)),
      heapUsedMb: parseFloat((memory.heapUsed / (1024 * 1024)).toFixed(2)),
      externalMb: parseFloat((memory.external / (1024 * 1024)).toFixed(2))
    },
    cpu: process.cpuUsage()
  };
};

/**
 * Measures real MongoDB connectivity and ping latency
 */
const getDatabaseHealth = async () => {
  const readyState = mongoose.connection.readyState;
  const stateMap = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting'
  };

  const connectionState = stateMap[readyState] || 'unknown';

  if (readyState !== 1) {
    return {
      status: 'critical',
      connectionState,
      readyState,
      pingLatencyMs: null,
      responseStatus: 'unavailable',
      message: 'Database is not connected.'
    };
  }

  const start = Date.now();
  try {
    const adminDb = mongoose.connection.db.admin();
    const pingResult = await adminDb.ping();
    const pingLatencyMs = Date.now() - start;

    let status = 'normal';
    if (pingLatencyMs > 500) {
      status = 'critical';
    } else if (pingLatencyMs > 100) {
      status = 'warning';
    }

    return {
      status,
      connectionState,
      readyState,
      pingLatencyMs,
      responseStatus: pingResult?.ok === 1 ? 'ok' : 'degraded',
      host: mongoose.connection.host || 'local'
    };
  } catch (err) {
    return {
      status: 'critical',
      connectionState,
      readyState,
      pingLatencyMs: Date.now() - start,
      responseStatus: 'error',
      message: err.message
    };
  }
};

/**
 * Measures real Socket.IO runtime status and telemetry
 */
const getSocketHealth = () => {
  const io = getIO();
  if (!io) {
    return {
      status: 'unavailable',
      serverActive: false,
      connectedSockets: 0,
      activeRoomsCount: 0,
      onlineUsersCount: 0,
      socketErrors: 0,
      disconnections: 0
    };
  }

  try {
    const connectedSockets = io.sockets.sockets ? io.sockets.sockets.size : 0;
    const rooms = io.sockets.adapter ? io.sockets.adapter.rooms : new Map();
    const activeRoomsCount = rooms ? rooms.size : 0;

    // Get socket-level error counter if exported
    const socketModule = require('../socket');
    const socketErrors = socketModule.getSocketMetrics ? socketModule.getSocketMetrics() : { errors: 0, disconnections: 0 };

    return {
      status: 'normal',
      serverActive: true,
      connectedSockets,
      activeRoomsCount,
      socketErrors: socketErrors.errors || 0,
      disconnections: socketErrors.disconnections || 0
    };
  } catch (err) {
    return {
      status: 'warning',
      serverActive: true,
      connectedSockets: 0,
      activeRoomsCount: 0,
      error: err.message
    };
  }
};

/**
 * Checks local upload directory and Cloudinary configuration status
 */
const getStorageHealth = () => {
  const uploadsDir = path.resolve(__dirname, '../uploads');
  let localAccessible = false;
  let writeCheck = false;

  try {
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }
    fs.accessSync(uploadsDir, fs.constants.R_OK | fs.constants.W_OK);
    localAccessible = true;
    writeCheck = true;
  } catch (e) {
    localAccessible = false;
    writeCheck = false;
  }

  // Check Cloudinary configuration presence (never expose actual secrets)
  const cloudinaryConfigured = Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET
  );

  return {
    localStorage: {
      accessible: localAccessible,
      writable: writeCheck,
      path: 'server/uploads'
    },
    cloudStorage: {
      provider: 'cloudinary',
      configured: cloudinaryConfigured,
      status: cloudinaryConfigured ? 'ready' : 'not_configured'
    }
  };
};

/**
 * Computes realistic Disaster Recovery and Recovery Readiness status
 */
const getDisasterRecoveryReadiness = async () => {
  const reasons = [];
  let score = 0; // Out of 100

  // 1. Database Connectivity
  const dbHealth = await getDatabaseHealth();
  if (dbHealth.connectionState === 'connected' && dbHealth.status !== 'critical') {
    score += 40;
    reasons.push('Primary database connection is active and responsive.');
  } else {
    reasons.push('Primary database connection is degraded or unavailable.');
  }

  // 2. Real Backup Records Evaluation
  let latestBackup = null;
  try {
    latestBackup = await BackupRecord.findOne({ status: 'completed' }).sort({ completedAt: -1 });
  } catch (e) {
    // Model query error
  }

  let backupStatus = 'unavailable';
  let backupFreshnessHours = null;

  if (latestBackup && latestBackup.completedAt) {
    const ageMs = Date.now() - new Date(latestBackup.completedAt).getTime();
    backupFreshnessHours = parseFloat((ageMs / (1000 * 60 * 60)).toFixed(1));

    if (backupFreshnessHours <= 24) {
      score += 40;
      backupStatus = 'ready';
      reasons.push(`Verified backup completed within ${backupFreshnessHours} hours.`);
    } else if (backupFreshnessHours <= 72) {
      score += 20;
      backupStatus = 'degraded';
      reasons.push(`Latest backup is ${backupFreshnessHours} hours old (exceeds 24h target).`);
    } else {
      backupStatus = 'stale';
      reasons.push(`Latest backup is ${backupFreshnessHours} hours old (stale/not ready).`);
    }

    if (latestBackup.restoreTested) {
      score += 10;
      reasons.push('Latest backup has verified restore test validation.');
    }
  } else {
    backupStatus = 'unavailable';
    reasons.push('No verified backup records found in system.');
  }

  // 3. Environment & Configuration Readiness
  const hasJwtSecret = Boolean(process.env.JWT_SECRET);
  const hasMongoUri = Boolean(process.env.MONGO_URI);

  if (hasJwtSecret && hasMongoUri) {
    score += 10;
    reasons.push('Core environment variables and configuration files verified.');
  } else {
    reasons.push('Core configuration missing or incomplete.');
  }

  // Determine Final Recovery Readiness Status
  let status = 'not_ready';
  if (score >= 80) {
    status = 'ready';
  } else if (score >= 40) {
    status = 'degraded';
  } else {
    status = 'not_ready';
  }

  return {
    status,
    readinessScore: score,
    reasons,
    database: {
      connectionState: dbHealth.connectionState,
      pingLatencyMs: dbHealth.pingLatencyMs
    },
    backup: {
      status: backupStatus,
      latestBackupId: latestBackup ? latestBackup.backupId : null,
      provider: latestBackup ? latestBackup.provider : 'none',
      completedAt: latestBackup ? latestBackup.completedAt : null,
      freshnessHours: backupFreshnessHours,
      restoreTested: latestBackup ? latestBackup.restoreTested : false
    }
  };
};

module.exports = {
  getProcessHealth,
  getDatabaseHealth,
  getSocketHealth,
  getStorageHealth,
  getDisasterRecoveryReadiness
};
