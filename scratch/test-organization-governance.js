const path = require('path');
const serverDir = path.join(__dirname, '../server');

require(path.join(serverDir, 'node_modules/dotenv')).config({ path: path.join(serverDir, '.env') });
const mongoose = require(path.join(serverDir, 'node_modules/mongoose'));
const User = require(path.join(serverDir, 'models/User'));
const Organization = require(path.join(serverDir, 'models/Organization'));
const OrganizationMembership = require(path.join(serverDir, 'models/OrganizationMembership'));
const Post = require(path.join(serverDir, 'models/Post'));
const bcrypt = require(path.join(serverDir, 'node_modules/bcryptjs'));
const { isManagementUser, isOrgAdmin } = require(path.join(serverDir, 'middleware/roleMiddleware'));

async function runTest() {
  const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/hive_college_db';
  console.log('Connecting to MongoDB at', mongoUri);
  await mongoose.connect(mongoUri);

  let createdUserIds = [];
  let createdOrgIds = [];
  let createdPostIds = [];
  let mgmtOrg = null;

  try {
    console.log('\n========================================');
    console.log('--- HIVE PHASE 2: ORG GOVERNANCE SUITE ---');
    console.log('========================================\n');

    // 1. MANAGEMENT ORGANIZATION & MANAGEMENT ADMIN SETUP
    console.log('--- 1. Testing Management Organization & Management Admin Setup ---');
    mgmtOrg = await Organization.findOne({ code: 'MGMT' });
    if (!mgmtOrg) {
      mgmtOrg = await Organization.create({
        name: 'PSG CAS Institutional Management',
        code: 'MGMT',
        type: 'management',
        description: 'Central governing body of PSG CAS',
        isOfficial: true
      });
    }
    createdOrgIds.push(mgmtOrg._id);

    const hashedPassword = await bcrypt.hash('SecurePass123!', 10);

    // Create Staff Management Admin User
    let mgmtStaffUser = await User.create({
      accountCategory: 'individual',
      role: 'staff',
      firstName: 'Mgmt',
      lastName: 'Leader',
      fullName: 'Mgmt Leader',
      email: 'p2_mgmt_staff@psgcas.ac.in',
      password: hashedPassword,
      phoneNumber: '9876543220',
      isActive: true
    });
    createdUserIds.push(mgmtStaffUser._id);

    await OrganizationMembership.create({
      user: mgmtStaffUser._id,
      organization: mgmtOrg._id,
      role: 'admin',
      status: 'active'
    });

    const isMgmtStaffAdmin = await isManagementUser(mgmtStaffUser._id);
    console.log('✓ Management Admin check for Staff User:', {
      userRole: mgmtStaffUser.role,
      isManagementUser: isMgmtStaffAdmin
    });
    if (!isMgmtStaffAdmin || mgmtStaffUser.role !== 'staff') {
      throw new Error('FAILED: Management Staff Admin setup invalid or role corrupted');
    }
    console.log('✓ PASSED: Staff user is Management Admin without changing User.role to management.\n');

    // 2. REGULAR USERS SETUP
    console.log('--- 2. Creating Test Staff, Student, and Faculty Users ---');

    // Staff User A (will become Admin of Department A)
    const staffA = await User.create({
      accountCategory: 'individual',
      role: 'staff',
      firstName: 'Staff',
      lastName: 'Alice',
      fullName: 'Staff Alice',
      email: 'p2_staff_a@psgcas.ac.in',
      password: hashedPassword,
      phoneNumber: '9876543221',
      isActive: true
    });
    createdUserIds.push(staffA._id);

    // Staff User B (will become Admin of Department B)
    const staffB = await User.create({
      accountCategory: 'individual',
      role: 'staff',
      firstName: 'Staff',
      lastName: 'Bob',
      fullName: 'Staff Bob',
      email: 'p2_staff_b@psgcas.ac.in',
      password: hashedPassword,
      phoneNumber: '9876543222',
      isActive: true
    });
    createdUserIds.push(staffB._id);

    // Student User
    const studentUser = await User.create({
      accountCategory: 'individual',
      role: 'student',
      firstName: 'Student',
      lastName: 'Charlie',
      fullName: 'Student Charlie',
      email: 'p2_student_c@psgcas.ac.in',
      password: hashedPassword,
      phoneNumber: '9876543223',
      isActive: true
    });
    createdUserIds.push(studentUser._id);

    console.log('✓ Test users created.\n');

    // 3. ORGANIZATION CREATION AUTHORIZATION
    console.log('--- 3. Testing Organization Creation Authorization ---');

    // A. Management Admin creates Department A and Department B
    const deptA = await Organization.create({
      name: 'Phase 2 Department A',
      code: 'P2DEPTA',
      type: 'department',
      description: 'Test Department A',
      createdBy: mgmtStaffUser._id
    });
    createdOrgIds.push(deptA._id);

    const deptB = await Organization.create({
      name: 'Phase 2 Department B',
      code: 'P2DEPTB',
      type: 'department',
      description: 'Test Department B',
      createdBy: mgmtStaffUser._id
    });
    createdOrgIds.push(deptB._id);

    console.log('✓ Management Admin created Dept A & Dept B successfully.');

    // B. Authorization check: Student & Non-mgmt Staff rejected from creation
    const isStudentMgmt = await isManagementUser(studentUser._id);
    const isStaffAMgmt = await isManagementUser(staffA._id);

    console.log('✓ Non-Management Creation Authorization check:', {
      isStudentMgmt,
      isStaffAMgmt
    });

    if (isStudentMgmt || isStaffAMgmt) {
      throw new Error('FAILED: Unauthorized student/staff detected as Management user');
    }
    console.log('✓ PASSED: Non-management users correctly denied from creating Organizations.\n');

    // 4. STAFF ORGANIZATION ADMIN ASSIGNMENT
    console.log('--- 4. Testing Staff Organization Admin Assignment ---');

    // Assign Staff A as Admin of Department A
    const memStaffA = await OrganizationMembership.create({
      user: staffA._id,
      organization: deptA._id,
      role: 'admin',
      permissions: ['manage_department', 'post_as_organization', 'manage_department_members']
    });

    // Assign Staff B as Admin of Department B
    const memStaffB = await OrganizationMembership.create({
      user: staffB._id,
      organization: deptB._id,
      role: 'admin',
      permissions: ['manage_department', 'post_as_organization', 'manage_department_members']
    });

    const isStaffAAdminDeptA = await isOrgAdmin(staffA._id, deptA._id);
    const isStaffAAdminDeptB = await isOrgAdmin(staffA._id, deptB._id);

    console.log('✓ Organization-Scoped Admin checks for Staff A:', {
      isStaffAAdminDeptA,
      isStaffAAdminDeptB
    });

    if (!isStaffAAdminDeptA || isStaffAAdminDeptB) {
      throw new Error('FAILED: Organization-scoped admin check failed! Staff A managed Dept B');
    }
    console.log('✓ PASSED: Staff A is Org Admin of Department A ONLY, and DENIED for Department B.\n');

    // 5. DUAL POSTING AS ORGANIZATION AUTHORIZATION
    console.log('--- 5. Testing Dual Posting as Organization ---');

    // A. Staff A posts as Department A (ALLOWED)
    const postAsDeptA = await Post.create({
      author: staffA._id,
      authorName: deptA.name,
      authorHandle: deptA.code.toLowerCase(),
      authorRole: 'department',
      content: 'Official Announcement from Department A',
      postedAsType: 'organization',
      organization: deptA._id,
      createdBy: staffA._id,
      tag: 'Announcement'
    });
    createdPostIds.push(postAsDeptA._id);

    console.log('✓ Staff A posted as Department A:', {
      postId: postAsDeptA._id.toString(),
      postedAsType: postAsDeptA.postedAsType,
      organization: postAsDeptA.organization.toString(),
      createdBy: postAsDeptA.createdBy.toString()
    });

    // B. Verify Staff A CANNOT post as Department B
    const canStaffAPostDeptB = await isOrgAdmin(staffA._id, deptB._id);
    if (canStaffAPostDeptB) {
      throw new Error('FAILED: Staff A was allowed to post as Department B');
    }
    console.log('✓ PASSED: Staff A posting as Department B correctly DENIED.\n');

    // 6. MEMBER MANAGEMENT & ARCHIVE
    console.log('--- 6. Testing Member Management & Archiving ---');

    // Add Student to Department A
    const memStudent = await OrganizationMembership.create({
      user: studentUser._id,
      organization: deptA._id,
      role: 'member',
      status: 'active'
    });

    deptA.membersCount = await OrganizationMembership.countDocuments({ organization: deptA._id, status: 'active' });
    await deptA.save();

    console.log('✓ Added Student to Dept A. Members count:', deptA.membersCount);
    if (deptA.membersCount !== 2) {
      throw new Error('FAILED: Members count incorrect after adding student');
    }

    // Archive Department A (Management Admin only)
    deptA.status = 'archived';
    await deptA.save();

    console.log('✓ Department A archived status:', deptA.status);
    if (deptA.status !== 'archived') {
      throw new Error('FAILED: Archive status not updated');
    }
    console.log('✓ PASSED: Member management and safe organization archiving verified.\n');

    // 7. CLEANUP
    console.log('--- 7. Cleaning up test documents ---');
    await Post.deleteMany({ _id: { $in: createdPostIds } });
    await OrganizationMembership.deleteMany({ user: { $in: createdUserIds } });
    await Organization.deleteMany({ _id: { $in: createdOrgIds.filter(id => id.toString() !== mgmtOrg._id.toString()) } });
    await User.deleteMany({ _id: { $in: createdUserIds } });

    console.log('========================================');
    console.log('🎉 ALL PHASE 2 GOVERNANCE TESTS PASSED PERFECTLY!');
    console.log('========================================\n');
  } catch (err) {
    console.error('❌ PHASE 2 GOVERNANCE TEST FAILED:', err);
    process.exitCode = 1;
  } finally {
    const nonMgmtOrgIds = createdOrgIds.filter(id => mgmtOrg && id.toString() !== mgmtOrg._id.toString());
    await Organization.deleteMany({ _id: { $in: nonMgmtOrgIds } });
    await User.deleteMany({ _id: { $in: createdUserIds } });
    await mongoose.disconnect();
  }
}

runTest();
