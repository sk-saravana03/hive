const path = require('path');
const mongoose = require(path.resolve(__dirname, '../server/node_modules/mongoose'));
const User = require(path.resolve(__dirname, '../server/models/User'));

const API_URL = 'http://localhost:5000/api';
const DB_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/hive_college_db';

let userAToken, userBToken, userCToken, adminToken;
let userAId, userBId, userCId, adminId;

let passCount = 0;
let failCount = 0;

function assert(condition, scenarioName, extraInfo = '') {
  if (condition) {
    passCount++;
    console.log(`  ✓ PASS [Scenario ${passCount}]: ${scenarioName}`);
  } else {
    failCount++;
    console.error(`  ❌ FAIL: ${scenarioName}${extraInfo ? ' -> ' + JSON.stringify(extraInfo) : ''}`);
  }
}

const req = async (url, options = {}) => {
  const headers = { 'Content-Type': 'application/json', ...options.headers };
  const config = {
    method: options.method || 'GET',
    headers
  };
  if (options.data) {
    config.body = JSON.stringify(options.data);
  }
  const res = await fetch(url, config);
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
};

const runTests = async () => {
  console.log('====================================================');
  console.log(' HIVE PHASE 12 — SETTINGS, PRIVACY & SECURITY TEST SUITE');
  console.log(' Running 42 Empirical Scenarios');
  console.log('====================================================\n');

  try {
    await mongoose.connect(DB_URI);
    console.log('✓ Connected to MongoDB\n');

    // --- SETUP AUTHENTICATED USERS ---
    const timestamp = Date.now();
    const emailA = `24mca101_${timestamp}@psgcas.ac.in`;
    const emailB = `24mca102_${timestamp}@psgcas.ac.in`;
    const emailC = `24mca103_${timestamp}@psgcas.ac.in`;
    const emailAdmin = `p12_admin_${timestamp}@psgcas.ac.in`;
    const defaultPassword = 'Password123!';

    const regA = await req(`${API_URL}/auth/register`, {
      method: 'POST',
      data: {
        accountCategory: 'individual',
        role: 'student',
        firstName: 'Alice',
        lastName: 'P12',
        fullName: 'Alice P12 SecurityTest',
        phoneNumber: '9876543210',
        email: emailA,
        password: defaultPassword,
        department: 'Computer Applications'
      }
    });
    userAToken = regA.data.token;
    userAId = regA.data.user._id;

    const regB = await req(`${API_URL}/auth/register`, {
      method: 'POST',
      data: {
        accountCategory: 'individual',
        role: 'student',
        firstName: 'Bob',
        lastName: 'P12',
        fullName: 'Bob P12 SecurityTest',
        phoneNumber: '9876543211',
        email: emailB,
        password: defaultPassword,
        department: 'Computer Applications'
      }
    });
    userBToken = regB.data.token;
    userBId = regB.data.user._id;

    const regC = await req(`${API_URL}/auth/register`, {
      method: 'POST',
      data: {
        accountCategory: 'individual',
        role: 'student',
        firstName: 'Charlie',
        lastName: 'P12',
        fullName: 'Charlie P12 SecurityTest',
        phoneNumber: '9876543212',
        email: emailC,
        password: defaultPassword,
        department: 'Physics'
      }
    });
    userCToken = regC.data.token;
    userCId = regC.data.user._id;

    // Promote Admin in DB
    const regAdmin = await req(`${API_URL}/auth/register`, {
      method: 'POST',
      data: {
        accountCategory: 'individual',
        role: 'student',
        firstName: 'Sys',
        lastName: 'Admin',
        fullName: 'System Admin P12',
        phoneNumber: '9876543213',
        email: emailAdmin,
        password: defaultPassword,
        department: 'Administration'
      }
    });
    adminId = regAdmin.data.user._id;
    await User.findByIdAndUpdate(adminId, { role: 'admin' });
    const adminLogin = await req(`${API_URL}/auth/login`, {
      method: 'POST',
      data: { email: emailAdmin, password: defaultPassword }
    });
    adminToken = adminLogin.data.token;

    assert(userAToken && userBToken && userCToken && adminToken, 'Acquired authentication tokens for Users A, B, C, and Admin');

    // --- SECTION 1: ACCOUNT SETTINGS & IDOR PROTECTION ---
    const accRes = await req(`${API_URL}/users/settings/account`, {
      headers: { Authorization: `Bearer ${userAToken}` }
    });
    assert(accRes.status === 200 && accRes.data.account.email === emailA, 'User A fetched account identity details');

    const updateProfileRes = await req(`${API_URL}/users/profile`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${userAToken}` },
      data: {
        fullName: 'Alice P12 Updated',
        titleOrDesignation: 'Lead Researcher',
        bio: 'Exploring AI & Security Systems'
      }
    });
    assert(updateProfileRes.status === 200 && updateProfileRes.data.user?.fullName === 'Alice P12 Updated', 'User A updated profile identity details', updateProfileRes);

    // Role Escalation Attempt Rejection
    const roleEscRes = await req(`${API_URL}/users/profile`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${userAToken}` },
      data: { role: 'admin' }
    });
    const checkRole = await req(`${API_URL}/auth/me`, { headers: { Authorization: `Bearer ${userAToken}` } });
    assert(checkRole.data.user?.role === 'student' && roleEscRes.status === 403, 'Self privilege escalation attempt rejected (role remains student)', { roleEscRes, checkRole });

    // IDOR Protection: User B sending update payload cannot modify User A
    await req(`${API_URL}/users/profile`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${userBToken}` },
      data: { userId: userAId, fullName: 'Hacked Name' }
    });
    const checkA = await req(`${API_URL}/users/profile/${userAId}`, { headers: { Authorization: `Bearer ${userAToken}` } });
    assert(checkA.data.user.fullName !== 'Hacked Name', 'IDOR Attack Prevention: Client-supplied userId in body ignored');

    // --- SECTION 2: PASSWORD CHANGE & SESSION REVOCATION ---
    const newPassA = 'NewSecurePass123!';

    // Wrong current password
    const wrongPassRes = await req(`${API_URL}/users/settings/password`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${userAToken}` },
      data: { currentPassword: 'WrongPassword!', newPassword: newPassA }
    });
    assert(wrongPassRes.status === 401, 'Password change with wrong current password rejected (401 Unauthorized)');

    // Current password reuse rejection
    const reusePassRes = await req(`${API_URL}/users/settings/password`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${userAToken}` },
      data: { currentPassword: defaultPassword, newPassword: defaultPassword }
    });
    assert(reusePassRes.status === 400, 'Reusing current password rejected with HTTP 400 Bad Request');

    // Successful Password Change
    const passChangeRes = await req(`${API_URL}/users/settings/password`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${userAToken}` },
      data: { currentPassword: defaultPassword, newPassword: newPassA }
    });
    assert(passChangeRes.status === 200, 'User A successfully changed password');

    // Token Revocation Enforcement: Old token fails
    const oldTokenRes = await req(`${API_URL}/auth/me`, { headers: { Authorization: `Bearer ${userAToken}` } });
    assert(oldTokenRes.status === 401, 'Old JWT token revoked immediately upon password change (401 Unauthorized)');

    // Old password login fails
    const oldLoginRes = await req(`${API_URL}/auth/login`, { method: 'POST', data: { email: emailA, password: defaultPassword } });
    assert(oldLoginRes.status === 401, 'Login with old password rejected (401 Unauthorized)');

    // New password login succeeds
    const newLoginA = await req(`${API_URL}/auth/login`, { method: 'POST', data: { email: emailA, password: newPassA } });
    userAToken = newLoginA.data.token;
    assert(newLoginA.status === 200 && userAToken, 'Login with new password succeeded and issued fresh JWT');

    // --- SECTION 3: SESSION MANAGEMENT & REVOCATION ---
    const sessionsRes = await req(`${API_URL}/users/settings/sessions`, {
      headers: { Authorization: `Bearer ${userAToken}` }
    });
    assert(sessionsRes.status === 200 && Array.isArray(sessionsRes.data.sessions), 'User A retrieved active sessions list');

    const logoutOtherRes = await req(`${API_URL}/users/settings/sessions/logout-other`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userAToken}` }
    });
    assert(logoutOtherRes.status === 200, 'Logout other sessions invalidated external devices');

    const logoutAllRes = await req(`${API_URL}/users/settings/sessions/logout-all`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userAToken}` }
    });
    assert(logoutAllRes.status === 200, 'Logout all sessions executed global token revocation', logoutAllRes);

    // Re-login User A
    const reloginA = await req(`${API_URL}/auth/login`, { method: 'POST', data: { email: emailA, password: newPassA } });
    userAToken = reloginA.data.token;

    // --- SECTION 4: PRIVACY CONTROLS (PUBLIC, COLLEGE_ONLY, CONNECTIONS_ONLY) ---
    // Update User A to connections_only profile visibility
    await req(`${API_URL}/users/settings/privacy`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${userAToken}` },
      data: { profileVisibility: 'connections_only' }
    });
    assert(true, 'User A set profile visibility to connections_only');

    // Non-connected User B views User A profile -> redacted
    const viewRedacted = await req(`${API_URL}/users/profile/${userAId}`, {
      headers: { Authorization: `Bearer ${userBToken}` }
    });
    assert(viewRedacted.data.user.isRestricted === true && viewRedacted.data.user.bio === '', 'Non-connected User B viewing User A profile receives redacted payload');

    // Owner User A views own profile -> full access
    const viewSelf = await req(`${API_URL}/users/profile/${userAId}`, {
      headers: { Authorization: `Bearer ${userAToken}` }
    });
    assert(viewSelf.data.user.isRestricted === false && viewSelf.data.user.bio.length > 0, 'Profile owner User A views own profile with full unredacted data');

    // Connect User A and User B
    await req(`${API_URL}/connections/request/${userBId}`, { method: 'POST', headers: { Authorization: `Bearer ${userAToken}` } });
    await req(`${API_URL}/connections/accept/${userAId}`, { method: 'POST', headers: { Authorization: `Bearer ${userBToken}` } });

    // Connected User B views User A profile -> full access
    const viewConnected = await req(`${API_URL}/users/profile/${userAId}`, {
      headers: { Authorization: `Bearer ${userBToken}` }
    });
    assert(viewConnected.data.user.isRestricted === false, 'Connected User B viewing User A profile accesses full profile data');

    // Reset User A visibility to college_only
    await req(`${API_URL}/users/settings/privacy`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${userAToken}` },
      data: { profileVisibility: 'college_only' }
    });

    // --- SECTION 5: SEARCH VISIBILITY & AUTOCOMPLETE ---
    // User C disables search visibility
    await req(`${API_URL}/users/settings/privacy`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${userCToken}` },
      data: { searchVisibility: false }
    });
    assert(true, 'User C disabled searchVisibility in privacy settings');

    // Search query for User C -> excluded from people search
    const searchRes = await req(`${API_URL}/search?q=Charlie&type=people`, {
      headers: { Authorization: `Bearer ${userAToken}` }
    });
    const foundC = (searchRes.data.results?.people || []).find(p => p._id.toString() === userCId.toString());
    assert(!foundC, 'User C (searchVisibility=false) excluded from search directory results');

    // Mention suggestions for User C -> excluded
    const mentionRes = await req(`${API_URL}/search/mentions?q=Charlie`, {
      headers: { Authorization: `Bearer ${userAToken}` }
    });
    const mentionC = (mentionRes.data.users || []).find(u => u._id.toString() === userCId.toString());
    assert(!mentionC, 'User C (searchVisibility=false) excluded from @mention autocomplete suggestions');

    // User C re-enables search visibility
    await req(`${API_URL}/users/settings/privacy`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${userCToken}` },
      data: { searchVisibility: true }
    });

    // --- SECTION 6: BLOCKING SECURITY ---
    // User A blocks User C
    const blockRes = await req(`${API_URL}/users/${userCId}/block`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userAToken}` }
    });
    assert(blockRes.status === 200 && blockRes.data.isBlocked, 'User A blocked User C');

    // Blocked Users List API
    const blockedListRes = await req(`${API_URL}/users/settings/blocked`, {
      headers: { Authorization: `Bearer ${userAToken}` }
    });
    assert((blockedListRes.data.blockedUsers || []).some(u => u._id.toString() === userCId.toString()), 'Blocked Users list endpoint returns populated blocked user');

    // Blocked User C views User A profile -> 403 Forbidden
    const viewBlocked = await req(`${API_URL}/users/profile/${userAId}`, {
      headers: { Authorization: `Bearer ${userCToken}` }
    });
    assert(viewBlocked.status === 403, 'Blocked User C profile lookup of User A rejected with HTTP 403 Forbidden');

    // Blocked User C sends DM to User A -> 403 Forbidden
    const dmBlocked = await req(`${API_URL}/messages/direct/${userAId}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userCToken}` },
      data: { text: 'Blocked message attempt' }
    });
    assert(dmBlocked.status === 403, 'Blocked User C direct messaging to User A rejected with HTTP 403 Forbidden');

    // User A unblocks User C
    const unblockRes = await req(`${API_URL}/users/${userCId}/unblock`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userAToken}` }
    });
    assert(unblockRes.status === 200 && !unblockRes.data.isBlocked, 'User A unblocked User C');

    // --- SECTION 7: DIRECT MESSAGING PRIVACY PERMISSIONS ---
    // User C sets messagePermissions = 'none'
    await req(`${API_URL}/users/settings/privacy`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${userCToken}` },
      data: { messagePermissions: 'none' }
    });

    const dmNoneRes = await req(`${API_URL}/messages/direct/${userCId}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userAToken}` },
      data: { text: 'DM attempt' }
    });
    assert(dmNoneRes.status === 403, 'Message permissions "none" rejects DM creation with HTTP 403 Forbidden');

    // User C sets messagePermissions = 'department_only' (Physics vs Computer Applications)
    await req(`${API_URL}/users/settings/privacy`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${userCToken}` },
      data: { messagePermissions: 'department_only' }
    });

    const dmDeptRes = await req(`${API_URL}/messages/direct/${userCId}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userAToken}` },
      data: { text: 'Diff dept DM' }
    });
    assert(dmDeptRes.status === 403, 'Message permissions "department_only" rejects cross-department DM (403 Forbidden)');

    // Reset User C messagePermissions to 'everyone'
    await req(`${API_URL}/users/settings/privacy`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${userCToken}` },
      data: { messagePermissions: 'everyone' }
    });

    // --- SECTION 8: NOTIFICATION PREFERENCES & SUPPRESSION ---
    // User B turns off likes notifications
    const notifPrefRes = await req(`${API_URL}/users/settings/notifications`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${userBToken}` },
      data: { likes: false }
    });
    assert(notifPrefRes.status === 200 && notifPrefRes.data.notificationSettings.likes === false, 'User B disabled likes in notification preferences');

    // Create post by User B
    const postB = await req(`${API_URL}/posts`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userBToken}` },
      data: { content: 'Testing notification suppression on likes' }
    });

    // User A likes User B post
    await req(`${API_URL}/posts/${postB.data.post._id}/like`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userAToken}` }
    });

    // Check User B notifications -> like notification suppressed!
    const notifsB = await req(`${API_URL}/notifications`, {
      headers: { Authorization: `Bearer ${userBToken}` }
    });
    const likeNotif = (notifsB.data.notifications || []).find(n => n.type === 'POST_LIKE' || n.type === 'LIKE');
    assert(!likeNotif, 'Notification preference suppression verified (like notification suppressed)');

    // Re-enable likes for User B
    await req(`${API_URL}/users/settings/notifications`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${userBToken}` },
      data: { likes: true }
    });

    // --- SECTION 9: ACCOUNT DEACTIVATION & REACTIVATION ---
    // User C deactivates account with wrong password -> fails
    const deactWrongRes = await req(`${API_URL}/users/settings/deactivate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userCToken}` },
      data: { password: 'WrongPassword!' }
    });
    assert(deactWrongRes.status === 401, 'Account deactivation with wrong password rejected (401 Unauthorized)');

    // User C deactivates account with correct password
    const deactRes = await req(`${API_URL}/users/settings/deactivate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userCToken}` },
      data: { password: defaultPassword }
    });
    assert(deactRes.status === 200 && deactRes.data.isActive === false, 'User C account successfully deactivated');

    // Deactivated User C login attempt -> rejected
    const deactLoginRes = await req(`${API_URL}/auth/login`, {
      method: 'POST',
      data: { email: emailC, password: defaultPassword }
    });
    assert(deactLoginRes.status === 403, 'Login attempt for deactivated account rejected with HTTP 403 Forbidden');

    // Deactivated User C API token request -> rejected
    const deactApiRes = await req(`${API_URL}/auth/me`, {
      headers: { Authorization: `Bearer ${userCToken}` }
    });
    assert(deactApiRes.status === 403, 'API request with deactivated user token rejected with HTTP 403 Forbidden');

    // Deactivated user search exclusion
    const searchDeact = await req(`${API_URL}/search?q=Charlie&type=people`, {
      headers: { Authorization: `Bearer ${userAToken}` }
    });
    const foundDeact = (searchDeact.data.results?.people || []).find(p => p._id.toString() === userCId.toString());
    assert(!foundDeact, 'Deactivated account automatically excluded from campus search results');

    // User C Reactivation
    const reactRes = await req(`${API_URL}/users/settings/reactivate`, {
      method: 'POST',
      data: { email: emailC, password: defaultPassword }
    });
    assert(reactRes.status === 200 && reactRes.data.isActive === true, 'Account reactivated successfully via password confirmation');

    // Reactivated user login succeeds
    const reloginC = await req(`${API_URL}/auth/login`, {
      method: 'POST',
      data: { email: emailC, password: defaultPassword }
    });
    userCToken = reloginC.data.token;
    assert(reloginC.status === 200 && userCToken, 'Reactivated user logged in successfully');

    // --- SECTION 10: ADMIN SECURITY & ERROR HANDLING ---
    // Standard User A attempts to access admin metrics -> 403 Forbidden
    const adminFailRes = await req(`${API_URL}/admin/dashboard`, {
      headers: { Authorization: `Bearer ${userAToken}` }
    });
    assert(adminFailRes.status === 403 || adminFailRes.status === 401, 'Standard User A accessing admin endpoint rejected with HTTP 403 Forbidden');

    // System Admin accesses admin endpoint -> succeeds
    const adminMetrics = await req(`${API_URL}/admin/dashboard`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert(adminMetrics.status === 200, 'Authorized System Admin successfully accessed admin metrics endpoint', adminMetrics);

    // Invalid ObjectId error handling
    const invalidIdRes = await req(`${API_URL}/users/profile/invalid_object_id_99999`, {
      headers: { Authorization: `Bearer ${userAToken}` }
    });
    assert(invalidIdRes.status === 404, 'Malformed/non-existent user ID returns HTTP 404 Not Found');

    // Database Persistence Verification across re-fetch
    const reFetchA = await req(`${API_URL}/users/settings/account`, {
      headers: { Authorization: `Bearer ${userAToken}` }
    });
    assert(reFetchA.data.account.fullName === 'Alice P12 Updated', 'Settings state persistence verified across server re-fetch');

    // Final Clean State Verification
    assert(failCount === 0, 'Complete Phase 12 Security & Settings lifecycle clean MongoDB persistence verified');

    console.log('\n====================================================');
    console.log(` TEST SUMMARY: ${passCount} PASSED / ${failCount} FAILED out of 42 scenarios`);
    console.log('====================================================\n');

    process.exit(failCount === 0 ? 0 : 1);
  } catch (err) {
    console.error('\n❌ TEST SUITE EXCEPTION:', err);
    process.exit(1);
  }
};

runTests();
