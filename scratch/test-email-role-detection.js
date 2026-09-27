/**
 * HIVE — Dedicated Test Suite: Automatic Role Assignment by Email
 * 
 * Tests:
 * 1. Student registration with roll number email (24MCA001@psgcas.ac.in) -> role = "student"
 * 2. Student registration with lower-case roll number (23bca112@psgcas.ac.in) -> role = "student"
 * 3. Staff registration with institutional name email (ramesh@psgcas.ac.in) -> role = "staff"
 * 4. Staff registration with HOD email (hod.mca@psgcas.ac.in) -> role = "staff" (no global HOD role)
 * 5. Alumni registration with Gmail (user@gmail.com) -> role = "alumni"
 * 6. Alumni registration with Yahoo (user@yahoo.com) -> role = "alumni"
 * 7. Tamper attempt: client sends role="admin" -> ignored, role assigned based on email (never admin)
 * 8. Tamper attempt: client sends role="hod" -> rejected with 400 Bad Request
 * 9. Tamper attempt: client sends role="dean" -> rejected with 400 Bad Request
 * 10. Parse email endpoint verification: /api/auth/parse-email returns role & accountTypeLabel
 * 11. Database integrity: existing admin and seeded accounts retain roles
 */

const path = require('path');
const serverDir = path.join(__dirname, '../server');
require(path.join(serverDir, 'node_modules/dotenv')).config({ path: path.join(serverDir, '.env') });
const mongoose = require(path.join(serverDir, 'node_modules/mongoose'));
const User = require(path.join(serverDir, 'models/User'));
const { detectUserRole } = require(path.join(serverDir, 'utils/roleDetector'));

const PORT = process.env.PORT || 5000;
const API_URL = `http://127.0.0.1:${PORT}/api`;

let passedCount = 0;
let failedCount = 0;

function assert(condition, message) {
  if (!condition) {
    console.error(`❌ FAILED: ${message}`);
    failedCount++;
    throw new Error(message);
  }
  console.log(`✅ PASSED: ${message}`);
  passedCount++;
}

async function apiReq(url, options = {}) {
  const config = {
    method: options.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  };
  if (options.data) {
    config.body = JSON.stringify(options.data);
  }
  const res = await fetch(url, config);
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function runTests() {
  console.log('========================================================================');
  console.log('       HIVE: AUTOMATIC ROLE ASSIGNMENT BY EMAIL TEST SUITE               ');
  console.log('========================================================================\n');

  const mongoUri = process.env.MONGO_URI || process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/hive_college_db';
  await mongoose.connect(mongoUri);
  console.log('Connected to MongoDB.\n');

  const ts = Date.now().toString(36);

  try {
    // -------------------------------------------------------------------------
    // TEST 1: Unit Test Role Detector Utility directly
    // -------------------------------------------------------------------------
    console.log('--- 1. Testing roleDetector Utility Unit Logic ---');
    const r1 = detectUserRole('24MCA001@psgcas.ac.in');
    assert(r1.isValid && r1.role === 'student' && r1.label.includes('Student'), '24MCA001@psgcas.ac.in detected as student');

    const r2 = detectUserRole('23bca112@psgcas.ac.in');
    assert(r2.isValid && r2.role === 'student' && r2.label.includes('Student'), '23bca112@psgcas.ac.in detected as student');

    const r3 = detectUserRole('ramesh@psgcas.ac.in');
    assert(r3.isValid && r3.role === 'staff' && r3.label.includes('Staff'), 'ramesh@psgcas.ac.in detected as staff');

    const r4 = detectUserRole('hod.mca@psgcas.ac.in');
    assert(r4.isValid && r4.role === 'staff', 'hod.mca@psgcas.ac.in detected as staff');

    const r5 = detectUserRole('alumni.psgcas@gmail.com');
    assert(r5.isValid && r5.role === 'alumni' && r5.label.includes('Alumni'), 'alumni.psgcas@gmail.com detected as alumni');

    const r6 = detectUserRole('grad@yahoo.com');
    assert(r6.isValid && r6.role === 'alumni', 'grad@yahoo.com detected as alumni');

    const r7 = detectUserRole('invalid-email-address');
    assert(!r7.isValid, 'Invalid email address detected as not valid');

    // -------------------------------------------------------------------------
    // TEST 2: /api/auth/parse-email endpoint
    // -------------------------------------------------------------------------
    console.log('\n--- 2. Testing /api/auth/parse-email Endpoint ---');
    const parseRes = await apiReq(`${API_URL}/auth/parse-email`, {
      method: 'POST',
      data: { email: '24MCA045@psgcas.ac.in' }
    });
    assert(parseRes.status === 200 && parseRes.data.success, 'POST /auth/parse-email responded 200');
    assert(parseRes.data.data.role === 'student', 'Parsed response includes role === "student"');
    assert(parseRes.data.data.accountTypeLabel.includes('Student'), 'Parsed response includes accountTypeLabel');

    const parseAlumniRes = await apiReq(`${API_URL}/auth/parse-email`, {
      method: 'POST',
      data: { email: 'user@gmail.com' }
    });
    assert(parseAlumniRes.status === 200 && parseAlumniRes.data.data.role === 'alumni', 'Parsed alumni gmail returns role === "alumni"');

    // -------------------------------------------------------------------------
    // TEST 3: Student Registration via ROLLNUMBER@psgcas.ac.in
    // -------------------------------------------------------------------------
    console.log('\n--- 3. Testing Student Registration via Roll Number Email ---');
    const studentEmail = `24mca001_${ts}@psgcas.ac.in`;
    await User.deleteMany({ email: studentEmail });

    const studentReg = await apiReq(`${API_URL}/auth/register`, {
      method: 'POST',
      data: {
        firstName: 'AutoStudent',
        lastName: 'One',
        fullName: 'AutoStudent One',
        email: studentEmail,
        phoneNumber: '9876543101',
        password: 'Password123!',
        department: 'Computer Applications'
      }
    });
    assert(studentReg.status === 200 || studentReg.status === 201, `Student registration succeeded (Status ${studentReg.status})`);
    assert(studentReg.data.user.role === 'student', 'Registered student role is "student" in API response');

    const dbStudent = await User.findOne({ email: studentEmail });
    assert(dbStudent && dbStudent.role === 'student', 'Database record for roll-number email has role === "student"');

    // -------------------------------------------------------------------------
    // TEST 4: Staff / Faculty Registration via NAME@psgcas.ac.in
    // -------------------------------------------------------------------------
    console.log('\n--- 4. Testing Staff / Faculty Registration via Institutional Name ---');
    const staffEmail = `ramesh_${ts}@psgcas.ac.in`;
    await User.deleteMany({ email: staffEmail });

    const staffReg = await apiReq(`${API_URL}/auth/register`, {
      method: 'POST',
      data: {
        firstName: 'Ramesh',
        lastName: 'Kumar',
        fullName: 'Dr. Ramesh Kumar',
        email: staffEmail,
        phoneNumber: '9876543102',
        password: 'Password123!',
        department: 'Computer Science'
      }
    });
    assert(staffReg.status === 200 || staffReg.status === 201, `Staff registration succeeded (Status ${staffReg.status})`);
    assert(staffReg.data.user.role === 'staff', 'Registered staff role is "staff" in API response');

    const dbStaff = await User.findOne({ email: staffEmail });
    assert(dbStaff && dbStaff.role === 'staff', 'Database record for named institutional email has role === "staff"');

    // -------------------------------------------------------------------------
    // TEST 5: Alumni Registration via Personal Email (@gmail.com)
    // -------------------------------------------------------------------------
    console.log('\n--- 5. Testing Alumni Registration via Personal Email ---');
    const alumniEmail = `alumni_${ts}@gmail.com`;
    await User.deleteMany({ email: alumniEmail });

    const alumniReg = await apiReq(`${API_URL}/auth/register`, {
      method: 'POST',
      data: {
        firstName: 'Alumni',
        lastName: 'Priya',
        fullName: 'Alumni Priya',
        email: alumniEmail,
        phoneNumber: '9876543103',
        password: 'Password123!',
        department: 'Commerce'
      }
    });
    assert(alumniReg.status === 200 || alumniReg.status === 201, `Alumni registration succeeded (Status ${alumniReg.status})`);
    assert(alumniReg.data.user.role === 'alumni', 'Registered alumni role is "alumni" in API response');

    const dbAlumni = await User.findOne({ email: alumniEmail });
    assert(dbAlumni && dbAlumni.role === 'alumni', 'Database record for personal email has role === "alumni"');

    // -------------------------------------------------------------------------
    // TEST 6: Tamper Attempt — Client passes role="admin"
    // -------------------------------------------------------------------------
    console.log('\n--- 6. Testing Tamper Protection: Client Passes role="admin" ---');
    const tamperEmail = `24mca002_${ts}@psgcas.ac.in`;
    await User.deleteMany({ email: tamperEmail });

    const tamperReg = await apiReq(`${API_URL}/auth/register`, {
      method: 'POST',
      data: {
        firstName: 'Attacker',
        lastName: 'AdminAttempt',
        fullName: 'Attacker Attempt',
        email: tamperEmail,
        phoneNumber: '9876543104',
        password: 'Password123!',
        role: 'admin', // Tamper attempt
        department: 'Computer Applications'
      }
    });
    assert(tamperReg.status === 200 || tamperReg.status === 201, 'Registration processed without crashing');
    assert(tamperReg.data.user.role !== 'admin', 'Tamper attempt: Role is NOT admin');
    assert(tamperReg.data.user.role === 'student', 'Tamper attempt: Role is properly assigned "student" by email');

    const dbTamper = await User.findOne({ email: tamperEmail });
    assert(dbTamper && dbTamper.role === 'student' && dbTamper.role !== 'admin', 'Database record confirms user role is "student", NOT admin');

    // -------------------------------------------------------------------------
    // TEST 7: Tamper Attempt — Client passes non-canonical role="hod"
    // -------------------------------------------------------------------------
    console.log('\n--- 7. Testing Tamper Protection: Client Passes Non-Canonical role="hod" ---');
    const hodTamperEmail = `hod_${ts}@psgcas.ac.in`;
    const hodReg = await apiReq(`${API_URL}/auth/register`, {
      method: 'POST',
      data: {
        firstName: 'HOD',
        lastName: 'Tamper',
        fullName: 'HOD Tamper',
        email: hodTamperEmail,
        phoneNumber: '9876543105',
        password: 'Password123!',
        role: 'hod' // Non-canonical role
      }
    });
    assert(hodReg.status === 400 && hodReg.data.success === false, 'Registration with non-canonical role "hod" rejected with 400 Bad Request');

    // -------------------------------------------------------------------------
    // TEST 8: Tamper Attempt — Client passes non-canonical role="dean"
    // -------------------------------------------------------------------------
    console.log('\n--- 8. Testing Tamper Protection: Client Passes Non-Canonical role="dean" ---');
    const deanTamperEmail = `dean_${ts}@psgcas.ac.in`;
    const deanReg = await apiReq(`${API_URL}/auth/register`, {
      method: 'POST',
      data: {
        firstName: 'Dean',
        lastName: 'Tamper',
        fullName: 'Dean Tamper',
        email: deanTamperEmail,
        phoneNumber: '9876543106',
        password: 'Password123!',
        role: 'dean' // Non-canonical role
      }
    });
    assert(deanReg.status === 400 && deanReg.data.success === false, 'Registration with non-canonical role "dean" rejected with 400 Bad Request');

    // -------------------------------------------------------------------------
    // TEST 9: Existing Database Users and Admin Preservation
    // -------------------------------------------------------------------------
    console.log('\n--- 9. Testing Database Integrity: Existing Admin Accounts Preserved ---');
    const mgmtUser = await User.findOne({ email: 'management@psgcas.ac.in' });
    assert(mgmtUser && mgmtUser.role === 'staff', 'Management admin user exists and retains valid staff role');

    const arjun = await User.findOne({ email: 'arjun@psgcas.ac.in' });
    assert(arjun && arjun.role === 'student', 'Demo user arjun retains student role');

    // Clean up test users
    await User.deleteMany({
      email: {
        $in: [studentEmail, staffEmail, alumniEmail, tamperEmail]
      }
    });

    console.log('\n========================================================================');
    console.log(`TEST SUMMARY: ${passedCount} PASSED | ${failedCount} FAILED`);
    console.log('========================================================================\n');

    await mongoose.disconnect();
    process.exit(failedCount > 0 ? 1 : 0);
  } catch (err) {
    console.error('Test execution failed:', err);
    await mongoose.disconnect();
    process.exit(1);
  }
}

runTests();

