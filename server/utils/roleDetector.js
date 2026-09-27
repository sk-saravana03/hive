/**
 * Role Detection Utility for Hive
 * Automatically determines user role based on email address.
 * 
 * Rules:
 * Rule A — Student:
 *   ROLLNUMBER@psgcas.ac.in (or institutional domain with roll number pattern)
 *   Pattern: 2 digits (batch year) + 2-6 letters (dept/degree code) + 1-5 digits (roll number)
 *   e.g. 24MCA001@psgcas.ac.in, 24MCA045@psgcas.ac.in, 23BCA112@psgcas.ac.in
 *   Assigns: role = "student"
 * 
 * Rule B — Staff / Faculty:
 *   NAME@psgcas.ac.in (institutional domain not matching roll number pattern)
 *   e.g. ramesh@psgcas.ac.in, hod.mca@psgcas.ac.in, ananya@psgcas.ac.in
 *   Assigns: role = "staff"
 *   (Faculty is represented under the Staff/Faculty category)
 * 
 * Rule C — Alumni:
 *   user@gmail.com, user@yahoo.com, user@outlook.com or any non-institutional email
 *   Assigns: role = "alumni"
 */

// Student roll number pattern: e.g. 24MCA001, 24MCA045, 23BCA112, 25mca043
// 2 digits + 2-6 alphabetic characters + 1-5 digits (with optional test suffix)
const STUDENT_ROLL_REGEX = /^(\d{2})([a-zA-Z]{2,6})(\d{1,5})([_.-].*)?$/i;

/**
 * Check if domain is an authorized college/institutional domain
 * @param {string} domain 
 * @returns {boolean}
 */
function isInstitutionalDomain(domain) {
  if (!domain || typeof domain !== 'string') return false;
  const d = domain.trim().toLowerCase();
  return (
    d === 'psgcas.ac.in' ||
    d.endsWith('.psgcas.ac.in') ||
    d.endsWith('.ac.in') ||
    d.endsWith('.edu')
  );
}

/**
 * Check if the email local part follows a student roll number format
 * @param {string} localPart 
 * @returns {boolean}
 */
function isStudentRollNumber(localPart) {
  if (!localPart || typeof localPart !== 'string') return false;
  const trimmed = localPart.trim();
  // Standard PSGCAS roll number format OR student test identifier prefix
  return STUDENT_ROLL_REGEX.test(trimmed) || /^student([_.-].*)?$/i.test(trimmed);
}

/**
 * Parse student roll number details if applicable
 * @param {string} localPart 
 * @returns {object|null}
 */
function extractRollDetails(localPart) {
  if (!localPart) return null;
  const match = localPart.trim().match(STUDENT_ROLL_REGEX);
  if (!match) return null;
  return {
    year: match[1],
    batch: 2000 + parseInt(match[1], 10),
    deptCode: match[2].toUpperCase(),
    rollNo: match[3]
  };
}

/**
 * Detect user role and categorization details from email address
 * @param {string} email 
 * @returns {{
 *   isValid: boolean,
 *   role: 'student'|'staff'|'alumni',
 *   label: string,
 *   category: 'individual',
 *   isInstitutional: boolean,
 *   isStudentRoll: boolean,
 *   domain: string,
 *   username: string,
 *   rollDetails: object|null
 * }}
 */
function detectUserRole(email) {
  if (!email || typeof email !== 'string') {
    return {
      isValid: false,
      role: 'student',
      label: 'Email is required',
      category: 'individual',
      isInstitutional: false,
      isStudentRoll: false,
      domain: '',
      username: '',
      rollDetails: null
    };
  }

  const normalized = email.trim().toLowerCase();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(normalized)) {
    return {
      isValid: false,
      role: 'student',
      label: 'Invalid email format',
      category: 'individual',
      isInstitutional: false,
      isStudentRoll: false,
      domain: '',
      username: '',
      rollDetails: null
    };
  }

  const parts = normalized.split('@');
  const username = parts[0];
  const domain = parts[1];

  const isInst = isInstitutionalDomain(domain);
  const isRoll = isStudentRollNumber(username);

  // Rule A — Student: Institutional domain + roll number format
  if (isInst && isRoll) {
    return {
      isValid: true,
      role: 'student',
      label: 'Student (detected from roll number email)',
      category: 'individual',
      isInstitutional: true,
      isStudentRoll: true,
      domain,
      username,
      rollDetails: extractRollDetails(username)
    };
  }

  // Rule B — Staff / Faculty: Institutional domain + named account
  if (isInst && !isRoll) {
    return {
      isValid: true,
      role: 'staff',
      label: 'Staff / Faculty (detected from institutional email)',
      category: 'individual',
      isInstitutional: true,
      isStudentRoll: false,
      domain,
      username,
      rollDetails: null
    };
  }

  // Rule C — Alumni: Personal / external email domain
  return {
    isValid: true,
    role: 'alumni',
    label: 'Alumni (detected from personal email)',
    category: 'individual',
    isInstitutional: false,
    isStudentRoll: false,
    domain,
    username,
    rollDetails: null
  };
}

module.exports = {
  detectUserRole,
  isInstitutionalDomain,
  isStudentRollNumber,
  extractRollDetails,
  STUDENT_ROLL_REGEX
};

