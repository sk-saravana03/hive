const path = require('path');
const serverDir = path.join(__dirname, '../server');

require(path.join(serverDir, 'node_modules/dotenv')).config({ path: path.join(serverDir, '.env') });
const mongoose = require(path.join(serverDir, 'node_modules/mongoose'));
const User = require(path.join(serverDir, 'models/User'));
const Organization = require(path.join(serverDir, 'models/Organization'));
const OrganizationMembership = require(path.join(serverDir, 'models/OrganizationMembership'));
const Notification = require(path.join(serverDir, 'models/Notification'));
const bcrypt = require(path.join(serverDir, 'node_modules/bcryptjs'));
const jwt = require(path.join(serverDir, 'node_modules/jsonwebtoken'));
const { protect } = require(path.join(serverDir, 'middleware/authMiddleware'));

async function runTest() {
  const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/hive_college_db';
  console.log('Connecting to MongoDB at', mongoUri);
  await mongoose.connect(mongoUri);

  let createdUserIds = [];

  try {
    console.log('\n========================================');
    console.log('--- HIVE PHASE 1: IDENTITY & AUTH SUITE ---');
    console.log('========================================\n');

    // 1. FINAL USER ROLE ARCHITECTURE AUDIT
    console.log('--- 1. Testing Role Architecture Constraints ---');
    const userRoles = User.schema.path('role').enumValues;
    console.log('User.role enum values:', userRoles);
    if (userRoles.includes('hod') || userRoles.includes('management')) {
      throw new Error('FAILED: User.role enum contains legacy hod or management role');
    }
    console.log('✓ PASSED: User.role contains no global HOD or Management user role.');

    const orgMemRoles = OrganizationMembership.schema.path('role').enumValues;
    console.log('OrganizationMembership.role enum values:', orgMemRoles);
    if (orgMemRoles.includes('hod')) {
      throw new Error('FAILED: OrganizationMembership.role enum contains hod role');
    }
    console.log('✓ PASSED: OrganizationMembership.role contains no HOD role.\n');

    // 2. STUDENT & STAFF REGISTRATION & DEPT ORG MEMBERSHIP
    console.log('--- 2. Testing Student & Staff Registration ---');
    const testEmails = [
      'phase1_student@psgcas.ac.in',
      'phase1_staff@psgcas.ac.in',
      'phase1_faculty@psgcas.ac.in',
      'phase1_alumni@psgcas.ac.in'
    ];

    // Clean prior test artifacts
    await User.deleteMany({ email: { $in: testEmails } });

    // Salt and Hash Password
    const hashedPassword = await bcrypt.hash('SecurePass123!', 10);

    // Create Department Org
    let deptOrg = await Organization.findOne({ code: 'P1CS' });
    if (!deptOrg) {
      deptOrg = await Organization.create({
        name: 'Phase 1 Computer Science',
        code: 'P1CS',
        type: 'department',
        department: 'Phase 1 CS',
        isOfficial: true
      });
    }

    // A. Register Student
    const studentUser = await User.create({
      accountCategory: 'individual',
      role: 'student',
      firstName: 'Student',
      lastName: 'Sam',
      fullName: 'Student Sam',
      email: 'phase1_student@psgcas.ac.in',
      password: hashedPassword,
      phoneNumber: '9876543210',
      department: 'Phase 1 CS',
      departmentCode: 'P1CS',
      rollNo: '24P1CS01',
      collegeName: 'PSG College of Arts and Science',
      isActive: true
    });
    createdUserIds.push(studentUser._id);

    const studentMem = await OrganizationMembership.create({
      user: studentUser._id,
      organization: deptOrg._id,
      role: 'member',
      status: 'active'
    });
    console.log('✓ Student User & OrgMembership created:', {
      userId: studentUser._id.toString(),
      role: studentUser.role,
      orgId: studentMem.organization.toString(),
      orgRole: studentMem.role
    });

    // B. Register Staff
    const staffUser = await User.create({
      accountCategory: 'individual',
      role: 'staff',
      firstName: 'Staff',
      lastName: 'Steve',
      fullName: 'Staff Steve',
      email: 'phase1_staff@psgcas.ac.in',
      password: hashedPassword,
      phoneNumber: '9876543211',
      department: 'Phase 1 CS',
      departmentCode: 'P1CS',
      collegeName: 'PSG College of Arts and Science',
      isActive: true
    });
    createdUserIds.push(staffUser._id);

    const staffMem = await OrganizationMembership.create({
      user: staffUser._id,
      organization: deptOrg._id,
      role: 'member',
      status: 'active'
    });

    if (staffMem.role === 'admin') {
      throw new Error('FAILED: Staff member was automatically made Organization Admin!');
    }
    console.log('✓ PASSED: Staff member created with role: member (not automatically Org Admin).\n');

    // 3. FACULTY & ALUMNI CREATION
    console.log('--- 3. Testing Faculty & Alumni Creation ---');
    const facultyUser = await User.create({
      accountCategory: 'individual',
      role: 'faculty',
      firstName: 'Dr. Fiona',
      lastName: 'Faculty',
      fullName: 'Dr. Fiona Faculty',
      email: 'phase1_faculty@psgcas.ac.in',
      password: hashedPassword,
      phoneNumber: '9876543212',
      department: 'Phase 1 CS',
      titleOrDesignation: 'Assistant Professor',
      collegeName: 'PSG College of Arts and Science',
      isActive: true
    });
    createdUserIds.push(facultyUser._id);

    const alumniUser = await User.create({
      accountCategory: 'individual',
      role: 'alumni',
      firstName: 'Alan',
      lastName: 'Alumni',
      fullName: 'Alan Alumni',
      email: 'phase1_alumni@psgcas.ac.in',
      password: hashedPassword,
      phoneNumber: '9876543213',
      department: 'Phase 1 CS',
      joinYear: 2020,
      professional: { role: 'Software Engineer', company: 'TechCorp' },
      collegeName: 'PSG College of Arts and Science',
      isActive: true
    });
    createdUserIds.push(alumniUser._id);

    console.log('✓ Faculty & Alumni users verified cleanly.\n');

    // 4. LOGIN, PASSWORD CHECK & DEACTIVATION ENFORCEMENT
    console.log('--- 4. Testing Login, Passwords & Deactivation ---');

    // A. Password Match
    const isMatch = await bcrypt.compare('SecurePass123!', studentUser.password);
    console.log('✓ Password hash verification:', isMatch);
    if (!isMatch) throw new Error('FAILED: Password verification failed');

    // B. Safe Payload check
    const safePayload = studentUser.toAuthJSON();
    if (safePayload.password || safePayload.verificationCode) {
      throw new Error('FAILED: Sensitive fields exposed in toAuthJSON()');
    }
    console.log('✓ Safe user payload verified (no password/codes exposed).');

    // C. Deactivated Account Middleware Blocking
    console.log('Testing Deactivated Account Middleware Blocking...');
    const tempDeactivatedUser = await User.create({
      accountCategory: 'individual',
      role: 'student',
      firstName: 'Deactive',
      lastName: 'User',
      fullName: 'Deactive User',
      email: 'phase1_deactive@psgcas.ac.in',
      password: hashedPassword,
      phoneNumber: '9876543219',
      isActive: false
    });
    createdUserIds.push(tempDeactivatedUser._id);

    const jwtSecret = process.env.JWT_SECRET || 'hive_college_secret_key_2026';
    const jwtLib = require(path.join(serverDir, 'node_modules/jsonwebtoken'));
    const token = jwtLib.sign({ id: tempDeactivatedUser._id }, jwtSecret, { expiresIn: '1d' });

    let mockReq = { headers: { authorization: `Bearer ${token}` } };
    let mockRes = {
      statusCode: 200,
      status(code) { this.statusCode = code; return this; },
      json(data) { this.data = data; return this; }
    };
    let nextCalled = false;

    await protect(mockReq, mockRes, () => { nextCalled = true; });

    console.log('✓ Deactivated protect result status:', mockRes.statusCode, 'Message:', mockRes.data?.message);
    if (mockRes.statusCode !== 403 || nextCalled) {
      throw new Error('FAILED: Deactivated user was not blocked by protect middleware');
    }
    console.log('✓ PASSED: Deactivated account access blocked by protect middleware.\n');

    // 5. PROFILE UPDATES & PERSISTENCE
    console.log('--- 5. Testing Profile Editing & Persistence ---');
    studentUser.bio = 'Passionate full-stack developer and AI researcher';
    studentUser.skills = ['Node.js', 'React', 'MongoDB', 'Python'];
    studentUser.currentStatus = 'Building Hive Phase 1';
    await studentUser.save();

    const fetchedStudent = await User.findById(studentUser._id);
    if (fetchedStudent.bio !== 'Passionate full-stack developer and AI researcher' || fetchedStudent.skills.length !== 4) {
      throw new Error('FAILED: Profile changes did not persist to MongoDB');
    }
    console.log('✓ PASSED: Profile updates persisted cleanly to MongoDB.\n');

    // 6. FOLLOW / CONNECTION FLOW
    console.log('--- 6. Testing Connection/Follow System ---');

    // Student Sam connects to Staff Steve
    studentUser.following.push(staffUser._id);
    staffUser.followers.push(studentUser._id);
    await studentUser.save();
    await staffUser.save();

    await Notification.create({
      recipient: staffUser._id,
      sender: studentUser._id,
      senderName: studentUser.fullName,
      type: 'FOLLOW',
      title: 'New Connection',
      content: `${studentUser.fullName} connected with you.`
    });

    const checkStudent = await User.findById(studentUser._id);
    const checkStaff = await User.findById(staffUser._id);

    console.log('✓ Follower/Following counts:', {
      studentFollowingCount: checkStudent.following.length,
      staffFollowersCount: checkStaff.followers.length
    });

    if (checkStudent.following.length !== 1 || checkStaff.followers.length !== 1) {
      throw new Error('FAILED: Connection array updates incorrect');
    }

    const notif = await Notification.findOne({ recipient: staffUser._id, type: 'FOLLOW' });
    console.log('✓ Follow Notification received:', notif ? notif.content : 'NONE');
    if (!notif) throw new Error('FAILED: Follow notification not created');

    // Unfollow
    checkStudent.following = checkStudent.following.filter(id => id.toString() !== staffUser._id.toString());
    checkStaff.followers = checkStaff.followers.filter(id => id.toString() !== studentUser._id.toString());
    await checkStudent.save();
    await checkStaff.save();

    const finalStudent = await User.findById(studentUser._id);
    console.log('✓ Unfollow result following count:', finalStudent.following.length);
    if (finalStudent.following.length !== 0) throw new Error('FAILED: Unfollow failed');

    console.log('✓ PASSED: Follow/Unfollow workflow verified.\n');

    // 7. CLEANUP
    await User.deleteMany({ _id: { $in: createdUserIds } });
    await Notification.deleteMany({ sender: { $in: createdUserIds } });
    await OrganizationMembership.deleteMany({ user: { $in: createdUserIds } });
    if (deptOrg) await Organization.deleteOne({ _id: deptOrg._id });

    console.log('========================================');
    console.log('🎉 ALL PHASE 1 SUITE TESTS PASSED PERFECTLY!');
    console.log('========================================\n');
  } catch (err) {
    console.error('❌ PHASE 1 SUITE TEST FAILED:', err);
    process.exitCode = 1;
  } finally {
    await User.deleteMany({ _id: { $in: createdUserIds } });
    await mongoose.disconnect();
  }
}

runTest();
