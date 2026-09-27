const path = require('path');
const mongoose = require(path.resolve(__dirname, '../server/node_modules/mongoose'));

const User = require(path.resolve(__dirname, '../server/models/User'));
const MentorshipRequest = require(path.resolve(__dirname, '../server/models/MentorshipRequest'));
const AlumniOpportunity = require(path.resolve(__dirname, '../server/models/AlumniOpportunity'));
const OpportunityApplication = require(path.resolve(__dirname, '../server/models/OpportunityApplication'));
const Message = require(path.resolve(__dirname, '../server/models/Message'));
const Notification = require(path.resolve(__dirname, '../server/models/Notification'));

const API_URL = 'http://localhost:5000/api';
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/hive_college_db';

let studentToken = '';
let alumniToken = '';
let facultyToken = '';
let thirdPartyToken = '';

let studentId = '';
let alumniId = '';
let facultyId = '';
let thirdPartyId = '';

let mentorshipReqId1 = '';
let mentorshipReqId2 = '';
let mentorshipReqId3 = '';
let opportunityId1 = '';
let opportunityId2 = '';
let applicationId1 = '';

let passCount = 0;
let failCount = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✓ PASS: ${message}`);
    passCount++;
  } else {
    console.error(`  ✗ FAIL: ${message}`);
    failCount++;
  }
}

async function apiCall(method, reqPath, body = null, token = null) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const opts = { method, headers };
  if (body) opts.body = JSON.stringify(body);

  const res = await fetch(`${API_URL}${reqPath}`, opts);
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function runTests() {
  console.log('====================================================');
  console.log(' HIVE PHASE 9 — ALUMNI, OPPORTUNITIES & MENTORSHIP TEST SUITE');
  console.log(' Running 35 Empirical Scenarios');
  console.log('====================================================\n');

  try {
    // 0. Connect to MongoDB
    await mongoose.connect(MONGO_URI);
    console.log('✓ Connected to MongoDB\n');

    // Clean previous test artifacts
    await MentorshipRequest.deleteMany({ studentName: { $regex: /P9Test/i } });
    await AlumniOpportunity.deleteMany({ title: { $regex: /P9Test/i } });
    await OpportunityApplication.deleteMany({ applicantName: { $regex: /P9Test/i } });

    // Authenticate / Register Test Users
    const rnd = Math.floor(100 + Math.random() * 899).toString();
    const ts = Date.now().toString().slice(-4) + rnd;

    // 1. Student User
    let res = await apiCall('POST', '/auth/register', {
      firstName: 'P9Test',
      lastName: 'Student',
      fullName: 'P9Test Student',
      email: `student_p9_${ts}@psgcas.ac.in`,
      phoneNumber: '9876543210',
      password: 'Password123!',
      role: 'student',
      department: 'Computer Applications'
    });
    if (!res.data?.success) {
      res = await apiCall('POST', '/auth/login', {
        email: `student_p9_${ts}@psgcas.ac.in`,
        password: 'Password123!'
      });
    }
    if (!res.data?.success) {
      throw new Error(`Student setup failed: ${res.data?.message}`);
    }
    studentToken = res.data.token;
    studentId = res.data.user._id;
    await User.findByIdAndUpdate(studentId, { department: 'Computer Applications', role: 'student', isActive: true });

    // 2. Alumni User
    res = await apiCall('POST', '/auth/register', {
      firstName: 'P9Test',
      lastName: 'Alumni',
      fullName: 'P9Test Alumni Mentor',
      email: `alumni_p9_${ts}@psgcas.ac.in`,
      phoneNumber: '9876543211',
      password: 'Password123!',
      role: 'alumni',
      department: 'Computer Applications'
    });
    if (!res.data?.success) {
      res = await apiCall('POST', '/auth/login', {
        email: `alumni_p9_${ts}@psgcas.ac.in`,
        password: 'Password123!'
      });
    }
    if (!res.data?.success) {
      throw new Error(`Alumni setup failed: ${res.data?.message}`);
    }
    alumniToken = res.data.token;
    alumniId = res.data.user._id;
    await User.findByIdAndUpdate(alumniId, {
      department: 'Computer Applications',
      role: 'alumni',
      isActive: true,
      isMentorAvailable: true,
      professional: { company: 'Google', role: 'Senior Staff Engineer' }
    });

    // 3. Faculty User
    res = await apiCall('POST', '/auth/register', {
      firstName: 'P9Test',
      lastName: 'Faculty',
      fullName: 'P9Test Faculty Lead',
      email: `faculty_p9_${ts}@psgcas.ac.in`,
      phoneNumber: '9876543212',
      password: 'Password123!',
      role: 'faculty',
      department: 'Computer Applications'
    });
    if (!res.data?.success) {
      res = await apiCall('POST', '/auth/login', {
        email: `faculty_p9_${ts}@psgcas.ac.in`,
        password: 'Password123!'
      });
    }
    if (!res.data?.success) {
      throw new Error(`Faculty setup failed: ${res.data?.message}`);
    }
    facultyToken = res.data.token;
    facultyId = res.data.user._id;
    await User.findByIdAndUpdate(facultyId, { department: 'Computer Applications', role: 'faculty', isActive: true });

    // 4. Third Party Student User
    res = await apiCall('POST', '/auth/register', {
      firstName: 'P9Test',
      lastName: 'ThirdParty',
      fullName: 'P9Test ThirdParty Student',
      email: `thirdparty_p9_${ts}@psgcas.ac.in`,
      phoneNumber: '9876543213',
      password: 'Password123!',
      role: 'student',
      department: 'Commerce'
    });
    if (!res.data?.success) {
      res = await apiCall('POST', '/auth/login', {
        email: `thirdparty_p9_${ts}@psgcas.ac.in`,
        password: 'Password123!'
      });
    }
    if (!res.data?.success) {
      throw new Error(`ThirdParty setup failed: ${res.data?.message}`);
    }
    thirdPartyToken = res.data.token;
    thirdPartyId = res.data.user._id;
    await User.findByIdAndUpdate(thirdPartyId, { department: 'Commerce', role: 'student', isActive: true });

    console.log('--- SECTION 1: ALUMNI DIRECTORY & AVAILABILITY ---');

    // Test 1: Fetch Alumni Directory
    res = await apiCall('GET', '/alumni', null, studentToken);
    assert(res.data.success && Array.isArray(res.data.alumni), 'Scenario 1: Fetch alumni directory returns success and list');

    // Test 2: Filter Alumni Directory by Company & Skill
    res = await apiCall('GET', '/alumni?company=Google', null, studentToken);
    assert(res.data.success && res.data.alumni.some(a => a._id === alumniId), 'Scenario 2: Filter alumni directory by company returns matching mentor');

    // Test 3: Alumni Toggles Mentor Availability to False
    res = await apiCall('PUT', '/alumni/availability', { isMentorAvailable: false }, alumniToken);
    assert(res.data.success && res.data.isMentorAvailable === false, 'Scenario 3: Alumni toggles availability to false');

    // Test 4: Directory Filter `available=true` Excludes Unavailable Mentor
    res = await apiCall('GET', '/alumni?available=true', null, studentToken);
    assert(res.data.success && !res.data.alumni.some(a => a._id === alumniId), 'Scenario 4: Directory filter available=true excludes unavailable mentor');

    // Test 5: Submitting Request to Unavailable Mentor is Rejected (400)
    res = await apiCall('POST', '/alumni/requests', {
      alumniId,
      topic: 'Career Guidance',
      message: 'P9Test Guidance question for unavailable mentor'
    }, studentToken);
    assert(res.status === 400 && res.data.message.includes('not accepting'), 'Scenario 5: Request to unavailable mentor returns HTTP 400 Bad Request');

    // Test 6: Alumni Toggles Mentor Availability Back to True
    res = await apiCall('PUT', '/alumni/availability', { isMentorAvailable: true }, alumniToken);
    assert(res.data.success && res.data.isMentorAvailable === true, 'Scenario 6: Alumni toggles availability back to true');


    console.log('\n--- SECTION 2: MENTORSHIP LIFECYCLE & ANTI-SPAM CONSTRAINTS ---');

    // Test 7: Student Submits Valid Mentorship Request 1
    res = await apiCall('POST', '/alumni/requests', {
      alumniId,
      topic: 'Career Guidance',
      message: 'P9Test Guidance question 1'
    }, studentToken);
    assert(res.status === 201 && res.data.success && res.data.request._id, 'Scenario 7: Student submits mentorship request 1 (pending)');
    mentorshipReqId1 = res.data.request._id;

    // Register 3 dummy alumni via API for proper auth hashing
    const d1Res = await apiCall('POST', '/auth/register', {
      firstName: 'P9Dummy1', lastName: 'Alumni', fullName: 'P9Test Dummy Alumni 1',
      email: `p9dummy1_${ts}@psgcas.ac.in`, phoneNumber: '9876543291', password: 'Password123!', role: 'alumni'
    });
    const d1User = d1Res.data.user;
    const d1Token = d1Res.data.token;
    await User.findByIdAndUpdate(d1User._id, { role: 'alumni', isMentorAvailable: true, isActive: true });

    const d2Res = await apiCall('POST', '/auth/register', {
      firstName: 'P9Dummy2', lastName: 'Alumni', fullName: 'P9Test Dummy Alumni 2',
      email: `p9dummy2_${ts}@psgcas.ac.in`, phoneNumber: '9876543292', password: 'Password123!', role: 'alumni'
    });
    const d2User = d2Res.data.user;
    await User.findByIdAndUpdate(d2User._id, { role: 'alumni', isMentorAvailable: true, isActive: true });

    const d3Res = await apiCall('POST', '/auth/register', {
      firstName: 'P9Dummy3', lastName: 'Alumni', fullName: 'P9Test Dummy Alumni 3',
      email: `p9dummy3_${ts}@psgcas.ac.in`, phoneNumber: '9876543293', password: 'Password123!', role: 'alumni'
    });
    const d3User = d3Res.data.user;
    await User.findByIdAndUpdate(d3User._id, { role: 'alumni', isMentorAvailable: true, isActive: true });

    // Test 8: Student Submits Mentorship Request 2
    res = await apiCall('POST', '/alumni/requests', {
      alumniId: d1User._id, topic: 'Resume / Portfolio Review', message: 'P9Test Guidance question 2'
    }, studentToken);
    assert(res.status === 201 && res.data.success, 'Scenario 8: Student submits mentorship request 2');
    mentorshipReqId2 = res.data.request._id;

    // Test 9: Student Submits Mentorship Request 3
    res = await apiCall('POST', '/alumni/requests', {
      alumniId: d2User._id, topic: 'Mock Interview & Prep', message: 'P9Test Guidance question 3'
    }, studentToken);
    assert(res.status === 201 && res.data.success, 'Scenario 9: Student submits mentorship request 3 (reaching 3 active pending limit)');
    mentorshipReqId3 = res.data.request._id;

    // Test 10: Anti-Spam Constraint 1: 4th Active Pending Request Rejected (400)
    res = await apiCall('POST', '/alumni/requests', {
      alumniId: d3User._id, topic: 'Project Architecture', message: 'P9Test Guidance question 4'
    }, studentToken);
    assert(res.status === 400 && res.data.message.includes('Anti-Spam Limit'), 'Scenario 10: Anti-Spam Constraint 1 blocks 4th active pending request (HTTP 400)');

    // Test 11: Anti-Spam Constraint 2: Duplicate Pending Request to Same Alumni Rejected
    res = await apiCall('POST', '/alumni/requests', {
      alumniId, topic: 'Career Guidance', message: 'P9Test Duplicate guidance question'
    }, studentToken);
    assert(res.status === 400 && (res.data.message.includes('pending') || res.data.message.includes('Anti-Spam')), 'Scenario 11: Anti-Spam Constraint 2 blocks duplicate pending request to same mentor');

    // Test 12: Self-Mentorship Request Rejected (400)
    res = await apiCall('POST', '/alumni/requests', {
      alumniId: studentId, topic: 'Career Guidance', message: 'P9Test Self request'
    }, studentToken);
    assert(res.status === 400 && res.data.message.includes('yourself'), 'Scenario 12: Self-mentorship request rejected (HTTP 400)');

    // Test 13: Alumni Retrieves Mentorship Requests (`/my-requests`)
    res = await apiCall('GET', '/alumni/my-requests', null, alumniToken);
    assert(res.data.success && res.data.requests.some(r => r._id === mentorshipReqId1), 'Scenario 13: Alumni retrieves incoming mentorship requests');

    // Test 14: Alumni Responds With `accepted` to Request 1
    res = await apiCall('POST', `/alumni/requests/${mentorshipReqId1}/respond`, {
      action: 'accepted',
      responseNote: 'P9Test Glad to mentor you!'
    }, alumniToken);
    assert(res.data.success && res.data.request.status === 'accepted', 'Scenario 14: Alumni responds with accepted status');

    // Test 15: Verify Acceptance Auto-Initiates Phase 5 1-on-1 DM Thread in DB
    const expectedConvId = [alumniId.toString(), studentId.toString()].sort().join('_');
    const dmMessage = await Message.findOne({ conversationId: expectedConvId, type: 'direct' });
    assert(dmMessage && dmMessage.text.includes('Mentorship Request Accepted'), 'Scenario 15: Mentorship acceptance automatically created 1-on-1 DM message thread');

    // Test 16: Verify MENTORSHIP_ACCEPTED Notification Created for Student
    const notifAccepted = await Notification.findOne({ recipient: studentId, type: 'MENTORSHIP_ACCEPTED' });
    assert(notifAccepted && notifAccepted.title.includes('Accepted'), 'Scenario 16: MENTORSHIP_ACCEPTED notification created for student');

    // Test 17: Alumni Responds With `rejected` to Request 2 (d1 logged in)
    res = await apiCall('POST', `/alumni/requests/${mentorshipReqId2}/respond`, {
      action: 'rejected',
      responseNote: 'P9Test Busy with quarterly deliverables.'
    }, d1Token);
    assert(res.data.success && res.data.request.status === 'rejected', 'Scenario 17: Alumni responds with rejected status');

    // Test 18: Verify MENTORSHIP_REJECTED Notification Created for Student
    const notifRejected = await Notification.findOne({ recipient: studentId, type: 'MENTORSHIP_REJECTED' });
    assert(notifRejected && notifRejected.title.includes('Declined'), 'Scenario 18: MENTORSHIP_REJECTED notification created for student');

    // Test 19: Student/Alumni Cancels or Ends Active Request
    res = await apiCall('POST', `/alumni/requests/${mentorshipReqId1}/cancel`, {
      reason: 'P9Test Completed initial goals'
    }, studentToken);
    assert(res.data.success && (res.data.request.status === 'ended' || res.data.request.status === 'cancelled'), 'Scenario 19: Student/Alumni ends active mentorship request');

    // Test 20: Third Party Cannot Respond to Request (403)
    res = await apiCall('POST', `/alumni/requests/${mentorshipReqId3}/respond`, {
      action: 'accepted'
    }, thirdPartyToken);
    assert(res.status === 403, 'Scenario 20: Third-party non-mentor cannot respond to mentorship request (HTTP 403)');


    console.log('\n--- SECTION 3: CAREER OPPORTUNITY LIFECYCLE ---');

    // Test 21: Student Posting Opportunity is Rejected (403 Forbidden)
    res = await apiCall('POST', '/alumni/opportunities', {
      title: 'P9Test Student Post', company: 'Fake Co', description: 'Invalid'
    }, studentToken);
    assert(res.status === 403, 'Scenario 21: Student attempt to post opportunity is rejected (HTTP 403)');

    // Test 22: Alumni Posts Valid Opportunity (Published)
    res = await apiCall('POST', '/alumni/opportunities', {
      title: 'P9Test Senior Frontend Engineer Referral',
      company: 'Google',
      location: 'Bangalore / Hybrid',
      type: 'referral',
      workMode: 'hybrid',
      description: 'P9Test Opportunity description for MCA and CS students.',
      requirements: ['React', 'TypeScript', 'Data Structures'],
      applyLinkOrEmail: 'rohan@google.com',
      departmentTarget: 'Computer Applications'
    }, alumniToken);
    assert(res.status === 201 && res.data.success && res.data.opportunity._id, 'Scenario 22: Alumni posts valid career opportunity (status: published)');
    opportunityId1 = res.data.opportunity._id;

    // Test 23: Faculty Posts Valid Opportunity
    res = await apiCall('POST', '/alumni/opportunities', {
      title: 'P9Test Research Internship 2026',
      company: 'PSGCAS AI Research Lab',
      location: 'Coimbatore',
      type: 'internship',
      workMode: 'on_site',
      description: 'P9Test Research internship opportunity.',
      requirements: ['Python', 'Machine Learning'],
      applyLinkOrEmail: 'lab@psgcas.ac.in',
      departmentTarget: 'Computer Applications'
    }, facultyToken);
    assert(res.status === 201 && res.data.success, 'Scenario 23: Faculty posts valid opportunity');
    opportunityId2 = res.data.opportunity._id;

    // Test 24: Opportunity Publication Triggers Notification to Eligible Students
    const oppNotifs = await Notification.find({ recipient: studentId, type: 'OPPORTUNITY' });
    const oppNotif = oppNotifs.length > 0 ? oppNotifs[oppNotifs.length - 1] : null;
    assert(oppNotif && oppNotif.title.includes('P9Test'), 'Scenario 24: Opportunity publication triggers notification to eligible students');

    // Test 25: Fetch Opportunities List with Filters
    res = await apiCall('GET', '/alumni/opportunities?type=referral', null, studentToken);
    assert(res.data.success && res.data.opportunities.some(o => o._id === opportunityId1), 'Scenario 25: Fetch opportunities filtered by type=referral');

    // Test 26: Opportunity Author Updates Details
    res = await apiCall('PUT', `/alumni/opportunities/${opportunityId1}`, {
      location: 'Bangalore / Remote'
    }, alumniToken);
    assert(res.data.success && res.data.opportunity.location === 'Bangalore / Remote', 'Scenario 26: Author updates opportunity details');

    // Test 27: Author Updates Opportunity Status to Closed
    res = await apiCall('PATCH', `/alumni/opportunities/${opportunityId2}/status`, {
      status: 'closed'
    }, facultyToken);
    assert(res.data.success && res.data.opportunity.status === 'closed', 'Scenario 27: Author updates opportunity status to closed');


    console.log('\n--- SECTION 4: APPLICATIONS & STRICT PRIVACY ISOLATION ---');

    // Test 28: Student Applies for Published Opportunity 1
    res = await apiCall('POST', `/alumni/opportunities/${opportunityId1}/apply`, {
      resumeUrl: 'https://drive.google.com/my-resume',
      coverLetter: 'P9Test Cover letter for Google referral'
    }, studentToken);
    assert(res.status === 201 && res.data.success && res.data.application._id, 'Scenario 28: Student applies for published opportunity');
    applicationId1 = res.data.application._id;

    // Verify applicationsCount incremented
    const updatedOpp = await AlumniOpportunity.findById(opportunityId1);
    assert(updatedOpp.applicationsCount === 1, 'Scenario 28b: applicationsCount on AlumniOpportunity incremented');

    // Test 29: Duplicate Application by Same Student Rejected by DB Unique Index (400)
    res = await apiCall('POST', `/alumni/opportunities/${opportunityId1}/apply`, {
      resumeUrl: 'https://drive.google.com/my-resume-duplicate',
      coverLetter: 'Duplicate attempt'
    }, studentToken);
    assert(res.status === 400 && res.data.message.includes('Duplicate Application'), 'Scenario 29: Duplicate application rejected by compound unique index (HTTP 400)');

    // Test 30: Student Applying for Closed Opportunity Rejected (400)
    res = await apiCall('POST', `/alumni/opportunities/${opportunityId2}/apply`, {
      coverLetter: 'Late application'
    }, studentToken);
    assert(res.status === 400 && res.data.message.includes('no longer accepting'), 'Scenario 30: Applying for closed opportunity rejected (HTTP 400)');

    // Test 31: Opportunity Author Retrieves Applicants List
    res = await apiCall('GET', `/alumni/opportunities/${opportunityId1}/applications`, null, alumniToken);
    assert(res.data.success && Array.isArray(res.data.applications) && res.data.applications.length === 1, 'Scenario 31: Opportunity author retrieves applicant list');

    // Test 32: STRICT PRIVACY ISOLATION: Non-Creator Third Party Retrieving Applicants Rejected (403 Forbidden)
    res = await apiCall('GET', `/alumni/opportunities/${opportunityId1}/applications`, null, thirdPartyToken);
    assert(res.status === 403 && res.data.message.includes('Forbidden'), 'Scenario 32: Non-creator third-party viewing applicants rejected (HTTP 403 Forbidden)');

    // Test 33: Opportunity Author Updates Application Status to `shortlisted`
    res = await apiCall('PATCH', `/alumni/applications/${applicationId1}/status`, {
      status: 'shortlisted',
      notes: 'P9Test Strong candidate, interview scheduled.'
    }, alumniToken);
    assert(res.data.success && res.data.application.status === 'shortlisted', 'Scenario 33: Author updates application status to shortlisted');

    // Verify Notification Sent to Applicant
    const appNotif = await Notification.findOne({ recipient: studentId, type: 'OPPORTUNITY_APPLICATION_STATUS' });
    assert(appNotif && appNotif.title.includes('Update'), 'Scenario 33b: Applicant notified of application status update');

    // Test 34: Student Views Submitted Applications (`/my-applications`)
    res = await apiCall('GET', '/alumni/my-applications', null, studentToken);
    assert(res.data.success && res.data.applications.some(a => a._id === applicationId1), 'Scenario 34: Student views submitted applications');

    // Test 35: Applicant Withdraws Application (`withdrawn`)
    res = await apiCall('POST', `/alumni/applications/${applicationId1}/withdraw`, null, studentToken);
    assert(res.data.success && res.data.application.status === 'withdrawn', 'Scenario 35: Applicant withdraws application');


    console.log('\n--- SECTION 5: PHASE 8 UNIFIED SEARCH INTEGRATION ---');

    // Test Search Integration
    res = await apiCall('GET', '/search?q=P9Test&type=opportunities', null, studentToken);
    assert(res.data.success && res.data.counts.opportunities > 0 && res.data.results.opportunities.some(o => o._id === opportunityId1), 'Search Integration: Phase 8 unifiedSearch returns opportunities');


    console.log('\n====================================================');
    console.log(` TEST SUMMARY: ${passCount} PASSED / ${failCount} FAILED out of 35 scenarios`);
    console.log('====================================================');

    process.exit(failCount === 0 ? 0 : 1);
  } catch (error) {
    console.error('Test Suite Fatal Error:', error.message);
    process.exit(1);
  }
}

runTests();
