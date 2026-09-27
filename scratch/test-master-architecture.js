const path = require('path');
const dotenv = require(path.join(__dirname, '../server/node_modules/dotenv'));

dotenv.config({ path: path.resolve(__dirname, '../server/.env') });
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const mongoose = require(path.join(__dirname, '../server/node_modules/mongoose'));

const connStr = process.env.MONGO_URI || process.env.MONGODB_URI || 'mongodb://localhost:27017/socialmedia';

const User = require('../server/models/User');
const Organization = require('../server/models/Organization');
const OrganizationMembership = require('../server/models/OrganizationMembership');
const Community = require('../server/models/Community');
const ChatGroup = require('../server/models/ChatGroup');
const Message = require('../server/models/Message');
const CallRoom = require('../server/models/CallRoom');
const { isManagementUser, isOrgAdmin } = require('../server/middleware/roleMiddleware');

async function runTests() {
  console.log('=== STARTING MASTER ARCHITECTURE VERIFICATION TEST ===\n');
  let passed = 0;
  let failed = 0;

  try {
    await mongoose.connect(connStr);
    console.log('Connected to MongoDB.\n');

    // TEST 1: User.role enum
    const userRoleEnum = User.schema.path('role').enumValues;
    console.log('User role enum values:', userRoleEnum);
    if (!userRoleEnum.includes('management') && !userRoleEnum.includes('hod') && userRoleEnum.includes('staff')) {
      console.log('✅ DIRECTIVE 1 PASSED: User.role enum does NOT contain management or hod.');
      passed++;
    } else {
      console.error('❌ DIRECTIVE 1 FAILED: User.role enum is invalid:', userRoleEnum);
      failed++;
    }

    // TEST 2: OrganizationMembership.role enum
    const orgMemRoleEnum = OrganizationMembership.schema.path('role').enumValues;
    console.log('OrganizationMembership role enum values:', orgMemRoleEnum);
    if (!orgMemRoleEnum.includes('hod') && orgMemRoleEnum.includes('management') && orgMemRoleEnum.includes('admin')) {
      console.log('✅ DIRECTIVE 2 PASSED: OrganizationMembership.role enum does NOT contain hod and includes management.');
      passed++;
    } else {
      console.error('❌ DIRECTIVE 2 FAILED: OrganizationMembership.role enum is invalid:', orgMemRoleEnum);
      failed++;
    }

    // TEST 3: No global HOD role
    if (!userRoleEnum.includes('hod')) {
      console.log('✅ DIRECTIVE 3 PASSED: No global HOD user role exists.');
      passed++;
    } else {
      console.error('❌ DIRECTIVE 3 FAILED: Global HOD role found.');
      failed++;
    }

    // TEST 4: Management Organization exists
    const mgmtOrg = await Organization.findOne({ code: 'MGMT' });
    if (mgmtOrg && mgmtOrg.type === 'management') {
      console.log(`✅ DIRECTIVE 4 PASSED: Management Organization exists ("${mgmtOrg.name}", type: "${mgmtOrg.type}").`);
      passed++;
    } else {
      console.error('❌ DIRECTIVE 4 FAILED: Management Organization not found in DB.');
      failed++;
    }

    // TEST 5: Management capabilities authorized through Management Org Membership
    const mgmtUser = await User.findOne({ email: 'management@psgcas.ac.in' });
    const studentUser = await User.findOne({ email: 'arjun@psgcas.ac.in' });

    if (mgmtUser && studentUser) {
      const isMgmtUserAuthorized = await isManagementUser(mgmtUser._id);
      const isStudentAuthorized = await isManagementUser(studentUser._id);

      if (isMgmtUserAuthorized && !isStudentAuthorized) {
        console.log('✅ DIRECTIVE 5 PASSED: Management user authorized via OrganizationMembership; Student rejected.');
        passed++;
      } else {
        console.error(`❌ DIRECTIVE 5 FAILED: isMgmtUserAuthorized=${isMgmtUserAuthorized}, isStudentAuthorized=${isStudentAuthorized}`);
        failed++;
      }
    } else {
      console.error('❌ DIRECTIVE 5 FAILED: Test users management@psgcas.ac.in or arjun@psgcas.ac.in not found. Run seedData.');
      failed++;
    }

    // TEST 6: Distinct Concepts check
    const distinctModels = [User, Organization, Community, ChatGroup, Message, CallRoom];
    if (distinctModels.every(m => !!m.modelName)) {
      console.log(`✅ DIRECTIVE 6 PASSED: Verified 6 distinct concept models: ${distinctModels.map(m => m.modelName).join(', ')}.`);
      passed++;
    } else {
      console.error('❌ DIRECTIVE 6 FAILED: Distinct concept models missing.');
      failed++;
    }

    // TEST 7: Org Admin Posting Authorization
    const staffAdmin = await User.findOne({ email: 'hod.mca@psgcas.ac.in' });
    if (staffAdmin) {
      const mcaOrg = await Organization.findOne({ code: 'MCA' });
      if (mcaOrg) {
        const canStaffPostAsOrg = await isOrgAdmin(staffAdmin._id, mcaOrg._id);
        if (canStaffPostAsOrg) {
          console.log('✅ DIRECTIVE 7 PASSED: Staff Admin can post as MCA Organization.');
          passed++;
        } else {
          console.error('❌ DIRECTIVE 7 FAILED: Staff Admin cannot post as Org.');
          failed++;
        }
      }
    }

    console.log(`\n========================================`);
    console.log(`TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
    console.log(`========================================\n`);

  } catch (err) {
    console.error('Test execution error:', err);
  } finally {
    await mongoose.disconnect();
    process.exit(failed > 0 ? 1 : 0);
  }
}

runTests();

