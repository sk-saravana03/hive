/**
 * Client-side Role Detector Utility for Hive
 * Mirrors backend role detection rules for instant UI feedback.
 */

// Student roll number pattern: e.g. 24MCA001, 24MCA045, 23BCA112, 25mca043
const STUDENT_ROLL_REGEX = /^(\d{2})([a-zA-Z]{2,6})(\d{1,5})([_.-].*)?$/i;

export function isInstitutionalDomain(domain) {
  if (!domain || typeof domain !== 'string') return false;
  const d = domain.trim().toLowerCase();
  return (
    d === 'psgcas.ac.in' ||
    d.endsWith('.psgcas.ac.in') ||
    d.endsWith('.ac.in') ||
    d.endsWith('.edu')
  );
}

export function isStudentRollNumber(localPart) {
  if (!localPart || typeof localPart !== 'string') return false;
  const trimmed = localPart.trim();
  return STUDENT_ROLL_REGEX.test(trimmed) || /^student([_.-].*)?$/i.test(trimmed);
}

export function detectRoleFromEmail(email) {
  if (!email || typeof email !== 'string') {
    return {
      isValid: false,
      role: 'student',
      label: 'Please enter your email',
      isInstitutional: false,
      isStudentRoll: false
    };
  }

  const trimmed = email.trim().toLowerCase();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(trimmed)) {
    return {
      isValid: false,
      role: 'student',
      label: 'Invalid email format',
      isInstitutional: false,
      isStudentRoll: false
    };
  }

  const parts = trimmed.split('@');
  const username = parts[0];
  const domain = parts[1];

  const isInst = isInstitutionalDomain(domain);
  const isRoll = isStudentRollNumber(username);

  if (isInst && isRoll) {
    return {
      isValid: true,
      role: 'student',
      label: 'Student (detected from roll number email)',
      isInstitutional: true,
      isStudentRoll: true
    };
  }

  if (isInst && !isRoll) {
    return {
      isValid: true,
      role: 'staff',
      label: 'Staff / Faculty (detected from institutional email)',
      isInstitutional: true,
      isStudentRoll: false
    };
  }

  return {
    isValid: true,
    role: 'alumni',
    label: 'Alumni (detected from personal email)',
    isInstitutional: false,
    isStudentRoll: false
  };
}

