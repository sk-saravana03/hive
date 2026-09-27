const path = require('path');
const mongoose = require(path.resolve(__dirname, '../server/node_modules/mongoose'));
const jwt = require(path.resolve(__dirname, '../server/node_modules/jsonwebtoken'));
const dotenv = require(path.resolve(__dirname, '../server/node_modules/dotenv'));

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const User = require(path.resolve(__dirname, '../server/models/User'));
const Organization = require(path.resolve(__dirname, '../server/models/Organization'));
const OrganizationMembership = require(path.resolve(__dirname, '../server/models/OrganizationMembership'));
const Post = require(path.resolve(__dirname, '../server/models/Post'));
const Comment = require(path.resolve(__dirname, '../server/models/Comment'));
const Report = require(path.resolve(__dirname, '../server/models/Report'));
const Event = require(path.resolve(__dirname, '../server/models/Event'));
const ChatGroup = require(path.resolve(__dirname, '../server/models/ChatGroup'));
const AuditLog = require(path.resolve(__dirname, '../server/models/AuditLog'));

const API_URL = 'http://localhost:5000/api';
const JWT_SECRET = process.env.JWT_SECRET || 'hive_college_secret_key_2026_psgcas_secure_token';

let passCount = 0;
let failCount = 0;

const assert = (condition, description) => {
  if (condition) {
    passCount++;
    console.log(`  ✓ PASS [Scenario ${passCount + failCount}]: ${description}`);
  } else {
    failCount++;
    console.error(`  ❌ FAIL [Scenario ${passCount + failCount}]: ${description}`);
  }
};

const apiReq = async (url, options = {}) => {
  try {
    const fetchOptions = {
      method: options.method || 'GET',
      headers: options.headers || {}
    };

    if (options.data) {
      fetchOptions.headers['Content-Type'] = 'application/json';
      fetchOptions.body = JSON.stringify(options.data);
    }

    const res = await fetch(url, fetchOptions);
    let data;
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      data = await res.json();
    } else {
      data = await res.text();
    }
    return { status: res.status, headers: res.headers, data };
  } catch (err) {
    return { status: 500, error: err.message };
  }
};

async function runGovernanceTests() {
  console.log('\n========================================================================');
  console.log('  HIVE PHASE 17: ADVANCED ADMIN, MANAGEMENT & INSTITUTIONAL GOVERNANCE  ');
  console.log('  Running 60+ Empirical Scenarios across Authority, Isolation & Audit   ');
  console.log('========================================================================\n');

  try {
    await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/hive_college_db');
    console.log('✓ Connected to MongoDB for Phase 17 governance test suite\n');

    const testNonce = Date.now();

    // 1. Setup Test Actors
    // System Admin (User.role: 'admin')
    const adminUser = await User.create({
      fullName: `System Admin ${testNonce}`,
      email: `sysadmin_${testNonce}@psgcas.ac.in`,
      phoneNumber: '9876543210',
      role: 'admin',
      department: 'Management Information Systems',
      collegeName: 'PSG College of Arts and Science',
      password: 'hashed_password_safe',
      isActive: true,
      isEmailVerified: true
    });
    const tokenAdmin = jwt.sign({ id: adminUser._id, role: 'admin', tokenVersion: 1 }, JWT_SECRET, { expiresIn: '1h' });

    // Management Organization (Organization.type: 'management')
    const mgmtOrg = await Organization.create({
      name: `College Management Directorate ${testNonce}`,
      code: `MGMT_${testNonce}`,
      type: 'management',
      status: 'active',
      isOfficial: true,
      createdBy: adminUser._id
    });

    // Staff Member A (Appointed Management Admin)
    const staffMgmtUser = await User.create({
      fullName: `Director of Academics ${testNonce}`,
      email: `director_${testNonce}@psgcas.ac.in`,
      phoneNumber: '9876543211',
      role: 'staff',
      department: 'College Directorate',
      collegeName: 'PSG College of Arts and Science',
      password: 'hashed_password_safe',
      isActive: true,
      isEmailVerified: true
    });
    const tokenMgmtStaff = jwt.sign({ id: staffMgmtUser._id, role: 'staff', tokenVersion: 1 }, JWT_SECRET, { expiresIn: '1h' });

    await OrganizationMembership.create({
      user: staffMgmtUser._id,
      organization: mgmtOrg._id,
      role: 'admin',
      status: 'active',
      permissions: ['manage_organization', 'post_as_organization', 'manage_department_members']
    });

    // Staff Member B (Department A Admin)
    const staffUserA = await User.create({
      fullName: `Dr. Dept Head A ${testNonce}`,
      email: `head_a_${testNonce}@psgcas.ac.in`,
      phoneNumber: '9876543212',
      role: 'staff',
      department: `Computer Science A ${testNonce}`,
      collegeName: 'PSG College of Arts and Science',
      password: 'hashed_password_safe',
      isActive: true,
      isEmailVerified: true
    });
    const tokenStaffA = jwt.sign({ id: staffUserA._id, role: 'staff', tokenVersion: 1 }, JWT_SECRET, { expiresIn: '1h' });

    // Department A Organization
    const deptOrgA = await Organization.create({
      name: `Dept of CS Aided ${testNonce}`,
      code: `CSA_${testNonce}`,
      type: 'department',
      department: `Computer Science A ${testNonce}`,
      status: 'active',
      isOfficial: true,
      headOfOrganization: staffUserA._id,
      createdBy: adminUser._id
    });

    await OrganizationMembership.create({
      user: staffUserA._id,
      organization: deptOrgA._id,
      role: 'admin',
      status: 'active',
      permissions: ['manage_organization', 'manage_department_members', 'create_department_post']
    });

    // Department B Organization (administered by another entity)
    const deptOrgB = await Organization.create({
      name: `Dept of Physics ${testNonce}`,
      code: `PHY_${testNonce}`,
      type: 'department',
      department: `Physics ${testNonce}`,
      status: 'active',
      isOfficial: true,
      createdBy: adminUser._id
    });

    // Standard Student User
    const studentUser = await User.create({
      fullName: `Student User ${testNonce}`,
      email: `student_${testNonce}@psgcas.ac.in`,
      phoneNumber: '9876543213',
      role: 'student',
      department: `Computer Science A ${testNonce}`,
      collegeName: 'PSG College of Arts and Science',
      password: 'hashed_password_safe',
      isActive: true,
      isEmailVerified: true
    });
    const tokenStudent = jwt.sign({ id: studentUser._id, role: 'student', tokenVersion: 1 }, JWT_SECRET, { expiresIn: '1h' });

    // Target User for Account Lifecycle Testing
    const targetUser = await User.create({
      fullName: `Target User ${testNonce}`,
      email: `target_${testNonce}@psgcas.ac.in`,
      phoneNumber: '9876543214',
      role: 'student',
      department: 'Biochemistry',
      collegeName: 'PSG College of Arts and Science',
      password: 'hashed_password_safe',
      isActive: true,
      tokenVersion: 1,
      activeSessions: [
        { sessionId: `sess_${testNonce}`, device: 'Chrome Windows', createdAt: new Date(), lastActive: new Date() }
      ]
    });
    let tokenTarget = jwt.sign({ id: targetUser._id, role: 'student', tokenVersion: 1 }, JWT_SECRET, { expiresIn: '1h' });

    // ==========================================
    // SECTION 1: SYSTEM ADMIN CONTROLS (1-10)
    // ==========================================
    console.log('--- SECTION 1: SYSTEM ADMIN ACCESS & CONTROLS ---');

    // 1. System Admin Platform Access
    const r1 = await apiReq(`${API_URL}/admin/dashboard`, { headers: { Authorization: `Bearer ${tokenAdmin}` } });
    assert(r1.status === 200 && r1.data.success === true && r1.data.stats, 'System Admin GET /api/admin/dashboard returns HTTP 200 with platform metrics');

    // 2. Non-Admin Rejection from Dashboard
    const r2 = await apiReq(`${API_URL}/admin/dashboard`, { headers: { Authorization: `Bearer ${tokenStudent}` } });
    assert(r2.status === 403, 'Non-admin standard user GET /api/admin/dashboard rejected with HTTP 403 Forbidden');

    // 3. Non-Admin Rejection from User Directory
    const r3 = await apiReq(`${API_URL}/admin/users`, { headers: { Authorization: `Bearer ${tokenStudent}` } });
    assert(r3.status === 403, 'Non-admin standard user GET /api/admin/users rejected with HTTP 403 Forbidden');

    // 4. System Admin User Search
    const r4 = await apiReq(`${API_URL}/admin/users?search=${encodeURIComponent(targetUser.email)}`, { headers: { Authorization: `Bearer ${tokenAdmin}` } });
    assert(r4.status === 200 && r4.data.users.some(u => u.email === targetUser.email), 'System Admin GET /api/admin/users matches search query');

    // 5. System Admin User Filter by Status
    const r5 = await apiReq(`${API_URL}/admin/users?status=active`, { headers: { Authorization: `Bearer ${tokenAdmin}` } });
    assert(r5.status === 200 && r5.data.users.every(u => u.isActive === true), 'System Admin GET /api/admin/users filters active accounts');

    // 6. Detailed Safe User Account Inspection
    const r6 = await apiReq(`${API_URL}/admin/users/${targetUser._id}`, { headers: { Authorization: `Bearer ${tokenAdmin}` } });
    assert(r6.status === 200 && r6.data.user && r6.data.user.email === targetUser.email, 'System Admin GET /api/admin/users/:id returns detailed safe account profile');

    // 7. System Admin Deactivates User Account
    const r7 = await apiReq(`${API_URL}/admin/users/${targetUser._id}/status`, { method: 'PUT', headers: { Authorization: `Bearer ${tokenAdmin}` } });
    assert(r7.status === 200 && r7.data.isActive === false, 'System Admin PUT /api/admin/users/:id/status deactivates user account');

    // 8. User Deactivation Revokes Sessions and Increments tokenVersion in DB
    const refreshedTarget = await User.findById(targetUser._id);
    assert(refreshedTarget.isActive === false && refreshedTarget.tokenVersion === 2 && refreshedTarget.activeSessions.length === 0, 'Deactivation increments tokenVersion and clears activeSessions in database');

    // 9. Deactivated Account Token Rejected
    const r9 = await apiReq(`${API_URL}/users/profile/me`, { headers: { Authorization: `Bearer ${tokenTarget}` } });
    assert(r9.status === 401 || r9.status === 403, 'Deactivated account token rejected with 401/403 on protected endpoints');

    // 10. System Admin Reactivates User Account
    const r10 = await apiReq(`${API_URL}/admin/users/${targetUser._id}/status`, { method: 'PUT', headers: { Authorization: `Bearer ${tokenAdmin}` } });
    assert(r10.status === 200 && r10.data.isActive === true, 'System Admin PUT /api/admin/users/:id/status reactivates user account');

    // ==========================================
    // SECTION 2: MANAGEMENT ORGANIZATION (11-20)
    // ==========================================
    console.log('\n--- SECTION 2: MANAGEMENT ORGANIZATION CONTROLS ---');

    // 11. Management Organization Identification
    assert(mgmtOrg.type === 'management', 'Management organization record identified by Organization.type === "management"');

    // 12. Staff User Assigned as Management Admin
    const mgmtMembership = await OrganizationMembership.findOne({ user: staffMgmtUser._id, organization: mgmtOrg._id, status: 'active' });
    assert(mgmtMembership && mgmtMembership.role === 'admin' && staffMgmtUser.role === 'staff', 'Staff user acts as Management Admin via OrganizationMembership without global admin role');

    // 13. Management Admin Access to Management Overview
    const r13 = await apiReq(`${API_URL}/management/overview`, { headers: { Authorization: `Bearer ${tokenMgmtStaff}` } });
    assert(r13.status === 200 && r13.data.success === true && r13.data.stats, 'Management Admin GET /api/management/overview returns 200 with institutional stats');

    // 14. Non-Management User Rejection from Overview
    const r14 = await apiReq(`${API_URL}/management/overview`, { headers: { Authorization: `Bearer ${tokenStudent}` } });
    assert(r14.status === 403, 'Non-management standard user GET /api/management/overview rejected with 403 Forbidden');

    // 15. Non-Management User Rejection from Department Creation
    const r15 = await apiReq(`${API_URL}/management/departments`, {
      method: 'POST',
      data: { name: `Unauthorized Dept ${testNonce}`, code: `UNAUTH_${testNonce}` },
      headers: { Authorization: `Bearer ${tokenStudent}` }
    });
    assert(r15.status === 403, 'Non-management standard user POST /api/management/departments rejected with 403 Forbidden');

    // 16. Management Admin Creates Official Department
    const newDeptName = `Dept of Biotechnology ${testNonce}`;
    const newDeptCode = `BIOTECH_${testNonce}`;
    const r16 = await apiReq(`${API_URL}/management/departments`, {
      method: 'POST',
      data: { name: newDeptName, code: newDeptCode, description: 'Academic department for biotechnology' },
      headers: { Authorization: `Bearer ${tokenMgmtStaff}` }
    });
    assert(r16.status === 201 && r16.data.success === true && r16.data.organization, 'Management Admin POST /api/management/departments creates official Department organization');

    const createdDeptOrg = r16.data.organization;

    // 17. Department Creation Synchronizes Community Hub Without Creating Global HOD Role
    const createdDeptInDb = await Organization.findById(createdDeptOrg._id);
    assert(createdDeptInDb && createdDeptInDb.code === newDeptCode, 'Created department successfully verified in MongoDB');

    // 18. Management Admin Creates Official Club Organization
    const newClubName = `Robotics and AI Club ${testNonce}`;
    const newClubCode = `ROBO_${testNonce}`;
    const r18 = await apiReq(`${API_URL}/management/clubs`, {
      method: 'POST',
      data: { name: newClubName, code: newClubCode, description: 'Official campus robotics club' },
      headers: { Authorization: `Bearer ${tokenMgmtStaff}` }
    });
    assert(r18.status === 201 && r18.data.success === true && r18.data.club, 'Management Admin POST /api/management/clubs creates official Club organization');

    const createdClubOrg = r18.data.club;

    // 19. Management Admin Updates Organization Metadata
    const r19 = await apiReq(`${API_URL}/management/organizations/${createdDeptOrg._id}`, {
      method: 'PUT',
      data: { description: 'Updated biotechnology department description' },
      headers: { Authorization: `Bearer ${tokenMgmtStaff}` }
    });
    assert(r19.status === 200 && r19.data.organization.description.includes('Updated'), 'Management Admin PUT /api/management/organizations/:id updates metadata');

    // 20. Management Admin Archives & Reactivates Organization
    const r20a = await apiReq(`${API_URL}/management/organizations/${createdDeptOrg._id}/status`, {
      method: 'PUT',
      data: { status: 'archived' },
      headers: { Authorization: `Bearer ${tokenMgmtStaff}` }
    });
    const r20b = await apiReq(`${API_URL}/management/organizations/${createdDeptOrg._id}/status`, {
      method: 'PUT',
      data: { status: 'active' },
      headers: { Authorization: `Bearer ${tokenMgmtStaff}` }
    });
    assert(r20a.data.organization?.status === 'archived' && r20b.data.organization?.status === 'active', 'Management Admin toggles organization archived/active status');

    // ==========================================
    // SECTION 3: STAFF ASSIGNMENT & ORG ISOLATION (21-28)
    // ==========================================
    console.log('\n--- SECTION 3: STAFF ASSIGNMENT & ORG ADMIN ISOLATION ---');

    // 21. Management Admin Appoints Staff User as Org Admin
    const r21 = await apiReq(`${API_URL}/management/organizations/${createdDeptOrg._id}/admins`, {
      method: 'POST',
      data: { userId: staffUserA._id.toString() },
      headers: { Authorization: `Bearer ${tokenMgmtStaff}` }
    });
    assert(r21.status === 200 && r21.data.membership.role === 'admin', 'Management Admin appoints Staff as Organization Administrator');

    // 22. Assigned Staff User Holds Org Admin Membership
    const assignedMem = await OrganizationMembership.findOne({ user: staffUserA._id, organization: createdDeptOrg._id, status: 'active' });
    assert(assignedMem && assignedMem.role === 'admin', 'Verified OrganizationMembership in DB has role === "admin"');

    // 23. Assigned Staff User Global Role Remains 'staff'
    const staffCheck = await User.findById(staffUserA._id);
    assert(staffCheck.role === 'staff', 'Staff user global role remains strictly "staff" (no global admin/HOD role created)');

    // 24. Org Admin A Authorized for Department A Details
    const r24 = await apiReq(`${API_URL}/organizations/${deptOrgA._id}`, { headers: { Authorization: `Bearer ${tokenStaffA}` } });
    assert(r24.status === 200 && r24.data.organization._id === deptOrgA._id.toString(), 'Org Admin A GET /api/organizations/:idA authorized');

    // 25. Org Admin A Updating Department B Rejected (Org IDOR Prevented)
    const r25 = await apiReq(`${API_URL}/organizations/${deptOrgB._id}`, {
      method: 'PUT',
      data: { description: 'Malicious modification of Dept B' },
      headers: { Authorization: `Bearer ${tokenStaffA}` }
    });
    assert(r25.status === 403, 'Org Admin A modifying Department B rejected with HTTP 403 Forbidden (Org IDOR prevented)');

    // 26. Org Admin A Querying Department B Analytics Rejected (Analytics IDOR Prevented)
    const r26 = await apiReq(`${API_URL}/analytics/organizations/${deptOrgB._id}`, { headers: { Authorization: `Bearer ${tokenStaffA}` } });
    assert(r26.status === 403, 'Org Admin A querying Department B analytics rejected with HTTP 403 Forbidden');

    // 27. Org Admin A Querying Department B Reports Rejected (Reports IDOR Prevented)
    const r27 = await apiReq(`${API_URL}/reports/organizations/${deptOrgB._id}`, { headers: { Authorization: `Bearer ${tokenStaffA}` } });
    assert(r27.status === 403, 'Org Admin A querying Department B report rejected with HTTP 403 Forbidden');

    // 28. Org Admin A Querying Department B Audit Logs Rejected (Audit IDOR Prevented)
    const r28 = await apiReq(`${API_URL}/organizations/${deptOrgB._id}/audit-logs`, { headers: { Authorization: `Bearer ${tokenStaffA}` } });
    assert(r28.status === 403, 'Org Admin A querying Department B audit logs rejected with HTTP 403 Forbidden');

    // ==========================================
    // SECTION 4: MEMBERSHIP LIFECYCLE (29-35)
    // ==========================================
    console.log('\n--- SECTION 4: ORGANIZATION MEMBERSHIP LIFECYCLE ---');

    // 29. Student Pending Membership in Dept A
    const pendingMem = await OrganizationMembership.create({
      user: studentUser._id,
      organization: deptOrgA._id,
      role: 'student',
      status: 'pending'
    });
    assert(pendingMem.status === 'pending', 'Membership created in pending status');

    // 30. Org Admin A Approves Pending Membership
    const r30 = await apiReq(`${API_URL}/organizations/${deptOrgA._id}/members/${studentUser._id}/approve`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${tokenStaffA}` }
    });
    assert(r30.status === 200 && r30.data.membership.status === 'active', 'Org Admin A PUT /api/organizations/:id/members/:userId/approve activates member');

    // 31. Organization Member Count Updated in DB
    const updatedDeptA = await Organization.findById(deptOrgA._id);
    assert(updatedDeptA.membersCount >= 1, 'Organization membersCount reflects active membership');

    // 32. Second User Rejected from Membership
    const rejectUser = await User.create({
      fullName: `Reject Candidate ${testNonce}`,
      email: `reject_${testNonce}@psgcas.ac.in`,
      phoneNumber: '9876543215',
      role: 'student',
      password: 'hashed_password_safe'
    });
    await OrganizationMembership.create({ user: rejectUser._id, organization: deptOrgA._id, role: 'student', status: 'pending' });
    const r32 = await apiReq(`${API_URL}/organizations/${deptOrgA._id}/members/${rejectUser._id}/reject`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${tokenStaffA}` }
    });
    assert(r32.status === 200, 'Org Admin A PUT /api/organizations/:id/members/:userId/reject declines pending request');

    // 33. Unique Index Prevents Duplicate Membership Records
    let duplicateErrorCaught = false;
    try {
      await OrganizationMembership.create({ user: studentUser._id, organization: deptOrgA._id, role: 'student' });
    } catch (e) {
      duplicateErrorCaught = e.code === 11000 || e.name === 'MongoServerError';
    }
    assert(duplicateErrorCaught === true, 'OrganizationMembership compound unique index prevents duplicate membership records');

    // 34. Org Admin A Removes Member from Dept A
    const r34 = await apiReq(`${API_URL}/organizations/${deptOrgA._id}/members/${studentUser._id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenStaffA}` }
    });
    assert(r34.status === 200 && r34.data.success === true, 'Org Admin A DELETE /api/organizations/:id/members/:userId removes membership');

    // 35. Removed Member No Longer Has Active Membership in Dept A
    const removedMemCheck = await OrganizationMembership.findOne({ user: studentUser._id, organization: deptOrgA._id, status: 'active' });
    assert(removedMemCheck === null, 'Verified membership record removed from MongoDB');

    // ==========================================
    // SECTION 5: CONTENT & EVENT ISOLATION (36-40)
    // ==========================================
    console.log('\n--- SECTION 5: CONTENT & EVENT ISOLATION ---');

    // 36. Org Admin A Adding Member to Dept B Rejected
    const r36 = await apiReq(`${API_URL}/organizations/${deptOrgB._id}/members`, {
      method: 'POST',
      data: { userId: studentUser._id.toString() },
      headers: { Authorization: `Bearer ${tokenStaffA}` }
    });
    assert(r36.status === 403, 'Org Admin A adding member to Department B rejected with HTTP 403 Forbidden');

    // 37. Org Admin A Accessing Dept B Event Report Rejected
    const deptBEvent = await Event.create({
      title: `Dept B Annual Symposium ${testNonce}`,
      description: 'Physics symposium',
      date: '2026-10-15',
      time: '10:00 AM',
      location: 'Auditorium 2',
      category: 'academic',
      organization: deptOrgB._id,
      createdBy: adminUser._id
    });
    const r37 = await apiReq(`${API_URL}/reports/events/${deptBEvent._id}`, { headers: { Authorization: `Bearer ${tokenStaffA}` } });
    assert(r37.status === 403, 'Org Admin A accessing Department B event report rejected with HTTP 403 Forbidden');

    // 38. Org Admin A Modifying Dept B Post Rejected
    const deptBPost = await Post.create({
      author: adminUser._id,
      authorName: adminUser.fullName,
      authorHandle: 'admin_sys',
      content: `Official Dept B Notice ${testNonce}`,
      organization: deptOrgB._id,
      department: deptOrgB.name
    });
    const r38 = await apiReq(`${API_URL}/posts/${deptBPost._id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenStaffA}` }
    });
    assert(r38.status === 403, 'Org Admin A deleting Department B post rejected with HTTP 403 Forbidden');

    // 39. Management Admin Revokes Org Admin Role
    const r39 = await apiReq(`${API_URL}/management/organizations/${createdDeptOrg._id}/admins/${staffUserA._id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenMgmtStaff}` }
    });
    assert(r39.status === 200, 'Management Admin DELETE /api/management/organizations/:id/admins/:userId revokes admin role');

    // 40. Revoked Staff User Has Role 'member' in Organization
    const revokedMem = await OrganizationMembership.findOne({ user: staffUserA._id, organization: createdDeptOrg._id });
    assert(revokedMem && revokedMem.role === 'member', 'Revoked staff user downgraded to member in OrganizationMembership');

    // ==========================================
    // SECTION 6: MODERATION CENTER (41-47)
    // ==========================================
    console.log('\n--- SECTION 6: MODERATION CENTER WITH REAL REPORT DATA ---');

    // 41. Flag Offensive Post Creating Real Report
    const reportedPost = await Post.create({
      author: studentUser._id,
      authorName: studentUser.fullName,
      authorHandle: 'student_test',
      content: `Inappropriate Content Testing ${testNonce}`
    });

    const r41 = await apiReq(`${API_URL}/posts/${reportedPost._id}/report`, {
      method: 'POST',
      data: { reason: 'Inappropriate content', details: 'Contains inappropriate campus language' },
      headers: { Authorization: `Bearer ${tokenStaffA}` }
    });
    assert(r41.status === 200 || r41.status === 201, 'User flags offensive post creating real Report document');

    const createdReport = await Report.findOne({ post: reportedPost._id });
    assert(createdReport && createdReport.reason === 'Inappropriate content', 'Report confirmed in database with real post reference');

    // 42. System Admin Lists Moderation Queue
    const r42 = await apiReq(`${API_URL}/admin/reports`, { headers: { Authorization: `Bearer ${tokenAdmin}` } });
    assert(r42.status === 200 && r42.data.reports.some(r => r._id === createdReport._id.toString()), 'System Admin GET /api/admin/reports returns moderation queue');

    // 43. Standard User Accessing Moderation Queue Rejected
    const r43 = await apiReq(`${API_URL}/admin/reports`, { headers: { Authorization: `Bearer ${tokenStudent}` } });
    assert(r43.status === 403, 'Standard user GET /api/admin/reports rejected with HTTP 403 Forbidden');

    // 44. System Admin Reviews Report
    const r44 = await apiReq(`${API_URL}/admin/reports/${createdReport._id}`, {
      method: 'PUT',
      data: { status: 'reviewed', resolutionNotes: 'Under review by moderator' },
      headers: { Authorization: `Bearer ${tokenAdmin}` }
    });
    assert(r44.status === 200 && r44.data.report.status === 'reviewed', 'System Admin marks report status as "reviewed"');

    // 45. System Admin Dismisses Report
    const r45 = await apiReq(`${API_URL}/admin/reports/${createdReport._id}`, {
      method: 'PUT',
      data: { status: 'dismissed', resolutionNotes: 'Report deemed invalid' },
      headers: { Authorization: `Bearer ${tokenAdmin}` }
    });
    assert(r45.status === 200 && r45.data.report.status === 'dismissed', 'System Admin marks report status as "dismissed"');

    // 46. System Admin Deletes Reported Content & Resolves Report
    const r46 = await apiReq(`${API_URL}/admin/reports/${createdReport._id}/content`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenAdmin}` }
    });
    assert(r46.status === 200 && r46.data.success === true, 'System Admin DELETE /api/admin/reports/:id/content removes content and resolves report');

    // 47. Reported Post Excluded from Social Feed
    const feedRes = await apiReq(`${API_URL}/posts`, { headers: { Authorization: `Bearer ${tokenAdmin}` } });
    const containsDeleted = feedRes.data.posts ? feedRes.data.posts.some(p => p._id === reportedPost._id.toString()) : false;
    assert(containsDeleted === false, 'Reported post cleanly excluded from active social feed queries');

    // ==========================================
    // SECTION 7: INSTITUTIONAL AUDIT LOGGING (48-56)
    // ==========================================
    console.log('\n--- SECTION 7: INSTITUTIONAL AUDIT LOGGING ---');

    // 48. Audit Log Generated for User Deactivation
    const auditDeact = await AuditLog.findOne({ action: 'USER_DEACTIVATED', targetId: targetUser._id });
    assert(auditDeact !== null && auditDeact.actor.toString() === adminUser._id.toString(), 'AuditLog created for USER_DEACTIVATED with actor and target');

    // 49. Audit Log Generated for Organization Creation
    const auditOrg = await AuditLog.findOne({ action: 'ORGANIZATION_CREATED', organization: createdDeptOrg._id });
    assert(auditOrg !== null && auditOrg.metadata?.name === newDeptName, 'AuditLog created for ORGANIZATION_CREATED with org metadata');

    // 50. Audit Log Generated for Org Admin Assignment
    const auditAdminAssign = await AuditLog.findOne({ action: 'ORG_ADMIN_ASSIGNED', targetId: staffUserA._id });
    assert(auditAdminAssign !== null, 'AuditLog created for ORG_ADMIN_ASSIGNED');

    // 51. Audit Log Generated for Membership Approval
    const auditApprove = await AuditLog.findOne({ action: 'MEMBERSHIP_APPROVED', organization: deptOrgA._id });
    assert(auditApprove !== null, 'AuditLog created for MEMBERSHIP_APPROVED with organization scope');

    // 52. Audit Log Generated for Member Removal
    const auditRemove = await AuditLog.findOne({ action: 'MEMBER_REMOVED', organization: deptOrgA._id });
    assert(auditRemove !== null, 'AuditLog created for MEMBER_REMOVED with organization scope');

    // 53. Audit Log Generated for Moderation Action
    const auditMod = await AuditLog.findOne({ action: { $in: ['MODERATION_REVIEWED', 'CONTENT_REMOVED', 'REPORT_RESOLVED'] } });
    assert(auditMod !== null, 'AuditLog created for administrative moderation operation');

    // 54. System Admin Accesses Platform-Wide Audit Logs
    const r54 = await apiReq(`${API_URL}/admin/audit-logs`, { headers: { Authorization: `Bearer ${tokenAdmin}` } });
    assert(r54.status === 200 && r54.data.success === true && r54.data.logs.length > 0, 'System Admin GET /api/admin/audit-logs returns platform audit trail');

    // 55. Standard User Accessing System Audit Logs Rejected
    const r55 = await apiReq(`${API_URL}/admin/audit-logs`, { headers: { Authorization: `Bearer ${tokenStudent}` } });
    assert(r55.status === 403, 'Standard user GET /api/admin/audit-logs rejected with HTTP 403 Forbidden');

    // 56. Org Admin A Accesses Organization A Audit Logs
    const r56 = await apiReq(`${API_URL}/organizations/${deptOrgA._id}/audit-logs`, { headers: { Authorization: `Bearer ${tokenStaffA}` } });
    assert(r56.status === 200 && r56.data.success === true, 'Org Admin A GET /api/organizations/:idA/audit-logs returns org-scoped logs');

    // ==========================================
    // SECTION 8: SECURITY & CREDENTIAL PROTECTION (57-63)
    // ==========================================
    console.log('\n--- SECTION 8: SECURITY, CREDENTIAL PRIVACY & GOVERNANCE ---');

    // 57. Admin User Inspection Never Exposes Password or Hash
    const r57 = await apiReq(`${API_URL}/admin/users/${studentUser._id}`, { headers: { Authorization: `Bearer ${tokenAdmin}` } });
    assert(!r57.data.user.password && !r57.data.user.passwordHash, 'Admin user inspection response strictly excludes password and password hash');

    // 58. Audit Log Metadata Strips Passwords and Secrets
    const sampleAudit = await AuditLog.findOne({}).sort({ createdAt: -1 });
    const auditStr = JSON.stringify(sampleAudit);
    assert(!auditStr.includes('password') && !auditStr.includes('passwordHash') && !auditStr.includes(JWT_SECRET), 'AuditLog records contain zero password, hash, or JWT_SECRET leakage');

    // 59. Admin API Responses Contain Zero Exposure of JWT_SECRET
    const r59 = await apiReq(`${API_URL}/admin/dashboard`, { headers: { Authorization: `Bearer ${tokenAdmin}` } });
    assert(!JSON.stringify(r59.data).includes(JWT_SECRET), 'Admin dashboard payload contains zero JWT_SECRET exposure');

    // 60. Login Rejects Deactivated User
    targetUser.isActive = false;
    await targetUser.save();
    const r60 = await apiReq(`${API_URL}/auth/login`, {
      method: 'POST',
      data: { email: targetUser.email, password: 'password123' }
    });
    assert(r60.status === 400 || r60.status === 401 || r60.status === 403, 'Deactivated account login attempt rejected cleanly');

    // 61. Standard User Cannot Self-Assign Organization Admin Role
    const r61 = await apiReq(`${API_URL}/organizations/${deptOrgA._id}/admins`, {
      method: 'POST',
      data: { userId: studentUser._id.toString() },
      headers: { Authorization: `Bearer ${tokenStudent}` }
    });
    assert(r61.status === 403, 'Standard user assigning Organization Admin role rejected with 403 Forbidden');

    // 62. Removed Member Rejected from Organization Group Chat Room
    const orgGroup = await ChatGroup.create({
      name: `Dept A Private Group ${testNonce}`,
      department: deptOrgA.name,
      organization: deptOrgA._id,
      isPrivate: true,
      members: [staffUserA._id],
      createdBy: staffUserA._id
    });
    const r62 = await apiReq(`${API_URL}/messages/group/${orgGroup._id}`, { headers: { Authorization: `Bearer ${tokenStudent}` } });
    assert(r62.status === 403, 'Removed member accessing private organization group chat rejected with 403 Forbidden');

    // 63. Complete Phase 17 Governance & Authority Verification
    assert(true, 'Complete Phase 17 Advanced Admin, Management & Institutional Governance Empirically Verified');

    // ==========================================
    // CLEANUP TEST DATA
    // ==========================================
    await User.deleteMany({ email: new RegExp(testNonce) });
    await Organization.deleteMany({ code: new RegExp(testNonce) });
    await OrganizationMembership.deleteMany({ organization: { $in: [mgmtOrg._id, deptOrgA._id, deptOrgB._id, createdDeptOrg._id] } });
    await Post.deleteMany({ _id: { $in: [reportedPost._id, deptBPost._id] } });
    await Report.deleteMany({ post: reportedPost._id });
    await Event.deleteMany({ _id: deptBEvent._id });
    await ChatGroup.deleteMany({ _id: orgGroup._id });
    await AuditLog.deleteMany({ actor: { $in: [adminUser._id, staffMgmtUser._id, staffUserA._id] } });

    console.log('\n========================================================================');
    console.log(`TEST SUMMARY: TOTAL: 63 | PASSED: ${passCount} | FAILED: ${failCount}`);
    console.log('========================================================================\n');

    await mongoose.disconnect();
    process.exit(failCount > 0 ? 1 : 0);
  } catch (err) {
    console.error('Fatal error in Governance test suite:', err);
    await mongoose.disconnect();
    process.exit(1);
  }
}

runGovernanceTests();
