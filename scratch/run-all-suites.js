const { execSync } = require('child_process');
const path = require('path');

const suites = [
  { id: 1, name: 'Master Architecture Contract', file: 'scratch/test-master-architecture.js' },
  { id: 2, name: 'Chat Connectivity & Socket Isolation', file: 'scratch/test-chat-connectivity.js' },
  { id: 3, name: 'Post & Repost Ecosystem', file: 'scratch/test-repost-system.js' },
  { id: 4, name: 'Identity & Authentication', file: 'scratch/test-identity-auth-system.js' },
  { id: 5, name: 'Organization Governance & Roles', file: 'scratch/test-organization-governance.js' },
  { id: 6, name: 'Social Feed & Ranking', file: 'scratch/test-social-feed-system.js' },
  { id: 7, name: 'Communities & Discussion Forums', file: 'scratch/test-community-channel-group-system.js' },
  { id: 8, name: 'Direct & Group Messaging', file: 'scratch/test-messaging-system.js' },
  { id: 9, name: 'Messaging Completion & Threading', file: 'scratch/test-messaging-completion.js' },
  { id: 10, name: 'Audio/Video WebRTC Calls', file: 'scratch/test-call-system.js' },
  { id: 11, name: 'Notifications & Dispatch System', file: 'scratch/test-notification-system.js' },
  { id: 12, name: 'Search, Tagging & Discovery', file: 'scratch/test-search-discovery-system.js' },
  { id: 13, name: 'Alumni Directory & Mentorship', file: 'scratch/test-alumni-opportunity-mentorship-system.js' },
  { id: 14, name: 'Campus Events & Ticketing', file: 'scratch/test-event-management-system.js' },
  { id: 15, name: 'Connections & Profiles Networking', file: 'scratch/test-connections-profile-networking-system.js' },
  { id: 16, name: 'Settings, Security & Privacy Controls', file: 'scratch/test-settings-security-system.js' },
  { id: 17, name: 'Dashboard Analytics & Intelligence', file: 'scratch/test-dashboard-analytics-system.js' },
  { id: 18, name: 'Reports Generation & Data Export', file: 'scratch/test-reporting-export-system.js' },
  { id: 19, name: 'Production Hardening & Reliability', file: 'scratch/test-production-hardening-system.js' },
  { id: 20, name: 'Complete Frontend UX & E2E User Flows', file: 'scratch/test-frontend-user-flow-system.js' },
  { id: 21, name: 'Advanced Admin & Institutional Governance', file: 'scratch/test-admin-management-governance-system.js' },
  { id: 22, name: 'Advanced Data Intelligence & Personalization', file: 'scratch/test-intelligence-personalization-system.js' },
  { id: 23, name: 'Trust, Safety & Moderation Platform', file: 'scratch/test-trust-safety-moderation-system.js' },
  { id: 24, name: 'Observability, Reliability & Disaster Recovery', file: 'scratch/test-platform-observability-reliability-system.js' },
  { id: 25, name: 'Final Product Validation & Production Freeze', file: 'scratch/test-final-product-validation.js' },
  { id: 26, name: 'Automatic Role Assignment by Email', file: 'scratch/test-email-role-detection.js' },
  { id: 27, name: 'Event Lifecycle, Reminders & Video Player', file: 'scratch/test-event-lifecycle-video.js' },
  { id: 28, name: 'Profile Messaging, Connection, Follow & Privacy', file: 'scratch/test-profile-messaging-connections.js' },
  { id: 29, name: 'Connection Notification & Accept/Reject', file: 'scratch/test-connection-notification-flow.js' },
  { id: 30, name: 'Search Connect, Disconnect Sync & Circle', file: 'scratch/test-search-circle-network-management.js' }
];

console.log('========================================================================');
console.log('         HIVE REGRESSION HARNESS: RUNNING ALL 30 TEST SUITES            ');
console.log('========================================================================\n');

let passedCount = 0;
let failedCount = 0;
const results = [];

for (const suite of suites) {
  process.stdout.write(`Running Suite ${suite.id.toString().padStart(2, ' ')}: ${suite.name.padEnd(45, ' ')}... `);
  const start = Date.now();
  try {
    const output = execSync(`node ${suite.file}`, { cwd: path.resolve(__dirname, '..'), stdio: 'pipe' }).toString();
    const duration = ((Date.now() - start) / 1000).toFixed(1);
    
    // Extract passed assertion count if available
    let countInfo = '';
    const match = output.match(/(\d+)\s*(?:PASSED|\/ 0 FAILED|asserts passed)/i);
    if (match) {
      countInfo = `(${match[1]} assertions)`;
    }
    
    console.log(`✅ PASS [${duration}s] ${countInfo}`);
    results.push({ id: suite.id, name: suite.name, status: 'PASS', duration: `${duration}s`, note: countInfo });
    passedCount++;
    execSync('node -e "setTimeout(() => {}, 400)"');
  } catch (err) {
    const duration = ((Date.now() - start) / 1000).toFixed(1);
    console.log(`❌ FAIL [${duration}s]`);
    const stdout = err.stdout ? err.stdout.toString() : '';
    const stderr = err.stderr ? err.stderr.toString() : '';
    console.error('Error Output:\n' + stdout.slice(-400) + '\n' + stderr.slice(-400));
    results.push({ id: suite.id, name: suite.name, status: 'FAIL', duration: `${duration}s`, note: 'Error' });
    failedCount++;
  }
}

console.log('\n========================================================================');
console.log(`HARNESS RESULTS: ${passedCount}/${suites.length} SUITES PASSED | ${failedCount} FAILED`);
console.log('========================================================================');

if (failedCount > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
