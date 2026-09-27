# Hive — Production Release Checklist & Deployment Verification Runbook

> **Target Release**: Hive v21.0.0 (Production Release & Repository Freeze)  
> **Classification**: Production Readiness & Quality Assurance Sign-Off  
> **Date**: September 2026  

---

## 1. Environment & Configuration Matrix

Before deploying Hive to staging or production environments, verify that all required environment variables are properly provisioned:

| Variable | Required | Staging / Prod Target | Description | Verified |
| :--- | :---: | :--- | :--- | :---: |
| `NODE_ENV` | **Yes** | `production` | Enables production optimizations and strict security | [x] |
| `PORT` | **Yes** | `5000` (or host assigned) | HTTP port for the Express application | [x] |
| `MONGO_URI` | **Yes** | `mongodb+srv://...` | Persistent MongoDB replica set URI | [x] |
| `JWT_SECRET` | **Yes** | 64+ char random string | High-entropy secret for HMAC token signatures | [x] |
| `CLIENT_URL` | **Yes** | `https://hive.psgcas.ac.in` | Explicit CORS origin whitelist | [x] |
| `COLLEGE_DOMAIN` | Optional | `psgcas.ac.in` | Restricts registration to campus email addresses | [x] |
| `ENABLE_RATE_LIMITING` | **Yes** | `true` | Enforces DDoS and brute-force mitigation limits | [x] |
| `CLOUDINARY_CLOUD_NAME` | Optional | Provider string | Cloudinary cloud name for media uploads | [x] |
| `CLOUDINARY_API_KEY` | Optional | Provider string | Cloudinary public key | [x] |
| `CLOUDINARY_API_SECRET`| Optional | High-entropy secret | Cloudinary secret key | [x] |
| `VITE_API_BASE_URL` | **Yes** (Client) | `/api` or `https://...` | Base API URL consumed by React frontend | [x] |
| `VITE_SOCKET_URL` | **Yes** (Client) | `https://...` | Base WebSocket URL consumed by Socket.IO client | [x] |

---

## 2. Database Schema & Index Verification

Ensure all targeted compound indexes are built and operational in the target database:

```bash
# Verify database compound indexes via node script:
node -e "
const mongoose = require('mongoose');
const Post = require('./server/models/Post');
const Comment = require('./server/models/Comment');
const Notification = require('./server/models/Notification');
const Message = require('./server/models/Message');
const ChatGroup = require('./server/models/ChatGroup');

async function check() {
  await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/hive_college_db');
  console.log('Connected. Synced indexes.');
  await Promise.all([
    Post.syncIndexes(),
    Comment.syncIndexes(),
    Notification.syncIndexes(),
    Message.syncIndexes(),
    ChatGroup.syncIndexes()
  ]);
  console.log('All compound indexes verified successfully.');
  process.exit(0);
}
check();
"
```

---

## 3. Security & Vulnerability Audit Checklist

- [x] **No Hardcoded Secrets**: All JWT secrets, DB connection strings, and API keys reside strictly in environment variables.
- [x] **Sanitization & Escaping**: XSS sanitization active on user post and comment inputs.
- [x] **Rate Limiting Guard**: Express rate limiter enabled on `/api/auth/*` (15-minute brute-force lockout) and global API (100 req/min/IP).
- [x] **CORS Origin Pinning**: In production mode, CORS rejects wildcards `*` and strictly requires matched `CLIENT_URL`.
- [x] **Role Privilege Boundaries**: Canonical roles strictly limited to `['student', 'staff', 'faculty', 'alumni', 'admin']`. Scoped permissions (HOD, Dean) are evaluated through relational organization memberships.
- [x] **Zero Fallback Mock Seeding**: No database mutations occur inside read controllers (`find` queries return authentic data or honest empty arrays `[]`).

---

## 4. Operational Health & Observability Runbook

Hive provides automated health and observability telemetry for continuous production monitoring:

### Health Probe Endpoints
1. **Liveness Probe**: `GET /api/health`  
   - Expected status: `HTTP 200 OK`
   - Response payload includes: `status: "online"`, `database: "connected"`.
2. **Deep Readiness Probe**: `GET /api/health/deep`  
   - Evaluates: Process uptime, Resident Set Size (RSS) memory, Heap Used, MongoDB readyState, storage subsystem status.
3. **Metrics Endpoint**: `GET /api/observability/metrics`  
   - Provides: Request throughput, 95th-percentile response latency, error rates, Socket.IO connected client counts.

---

## 5. Disaster Recovery & Backup Procedures

### Automated Database Backup
Run the automated backup script before any deployment or maintenance window:
```bash
# Execute cold or live backup to local snapshot directory:
node scripts/backup-db.js
```
The snapshot will be timestamped and stored in the root `backups/` directory.

### Automated Database Restoration
To restore a snapshot in case of disaster recovery:
```bash
node scripts/restore-db.js --snapshot=backups/snapshot-<timestamp>
```

---

## 6. Build & Packaging Verification

### Client Production Build
```bash
cd client
npm run build
```
Verify that the `client/dist` directory is generated cleanly with exit code 0 and no unresolved bundle dependencies.

### Master Regression Test Sign-Off
Execute the full 25-suite master regression test suite:
```bash
node scratch/run-all-suites.js
```
**Acceptance Criterion**: 25 out of 25 test suites must exit with status `0 (PASS)` and 0 failing assertions.

