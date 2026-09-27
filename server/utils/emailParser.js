/**
 * College Email Parser for Hive - PSG College of Arts & Science
 * Dynamic batch extraction & department mapping
 */

const { detectUserRole, isInstitutionalDomain } = require('./roleDetector');

const PSGCAS_DEPARTMENTS = [
  'Computer Applications (MCA)',
  'Computer Science (B.Sc / M.Sc)',
  'Computer Technology (B.Sc)',
  'Information Technology (B.Sc / M.Sc)',
  'Data Science & Analytics (B.Sc)',
  'Artificial Intelligence & Machine Learning (B.Sc)',
  'Software Systems (M.Sc 5-Year Integrated)',
  'Commerce - General (B.Com / M.Com)',
  'Commerce - Computer Applications (B.Com CA)',
  'Commerce - Corporate Secretaryship (B.Com CS)',
  'Commerce - Professional Accounting (B.Com PA)',
  'Commerce - Finance (B.Com Finance)',
  'Commerce - Banking & Insurance (B.Com BI)',
  'Business Administration (BBA / MBA)',
  'Economics (B.A / M.A)',
  'English Literature (B.A / M.A)',
  'Mathematics (B.Sc / M.Sc)',
  'Physics (B.Sc / M.Sc)',
  'Chemistry (B.Sc / M.Sc)',
  'Biotechnology (B.Sc / M.Sc)',
  'Biochemistry (B.Sc / M.Sc)',
  'Microbiology (B.Sc / M.Sc)',
  'Psychology (B.Sc / M.Sc)',
  'Visual Communication (B.Sc)',
  'Journalism & Mass Communication (B.A / M.A)',
  'Nutrition & Dietetics (B.Sc / M.Sc)',
  'Costume Design & Fashion (B.Sc)'
];

const DEPT_CODE_MAP = {
  mca: 'Computer Applications (MCA)',
  cs: 'Computer Science',
  bsc: 'Computer Science (B.Sc)',
  ct: 'Computer Technology',
  it: 'Information Technology',
  ds: 'Data Science & Analytics',
  ai: 'Artificial Intelligence & ML',
  ss: 'Software Systems',
  bcom: 'Commerce (B.Com)',
  ca: 'Commerce with Computer Applications (B.Com CA)',
  cs: 'Commerce Corporate Secretaryship',
  pa: 'Commerce Professional Accounting',
  fin: 'Commerce Finance',
  bba: 'Business Administration (BBA)',
  eco: 'Economics',
  eng: 'English Literature',
  mat: 'Mathematics',
  phy: 'Physics',
  che: 'Chemistry',
  bio: 'Biotechnology',
  bch: 'Biochemistry',
  psy: 'Psychology',
  vis: 'Visual Communication'
};

function parseCollegeEmail(email) {
  if (!email || typeof email !== 'string' || !email.trim()) {
    return {
      isValid: false,
      isCollegeDomain: false,
      detectedType: 'none',
      joinYear: null,
      departmentCode: '',
      departmentName: '',
      rollNo: '',
      domain: '',
      formattedSummary: 'Enter email to detect academic details'
    };
  }

  const trimmedEmail = email.trim().toLowerCase();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  
  if (!emailRegex.test(trimmedEmail)) {
    return {
      isValid: false,
      isCollegeDomain: false,
      detectedType: 'invalid',
      joinYear: null,
      departmentCode: '',
      departmentName: '',
      rollNo: '',
      domain: '',
      formattedSummary: 'Invalid email format'
    };
  }

  const parts = trimmedEmail.split('@');
  const username = parts[0];
  const domain = parts[1];

  const detected = detectUserRole(trimmedEmail);
  const isCollegeDomain = detected.isInstitutional;

  // Student pattern: e.g. 25mca043
  // 2 digits year + 2-6 chars dept code + 1-5 digits roll number
  const studentPattern = /^(\d{2})([a-z]{2,6})(\d{1,5})([_.-].*)?$/;
  const match = username.match(studentPattern);

  if (match) {
    const rawYear = match[1];
    const deptCode = match[2].toUpperCase();
    const rollNo = match[3];
    
    // Dynamic year calculation (assuming 2000+)
    const fullYear = 2000 + parseInt(rawYear, 10);
    const departmentName = DEPT_CODE_MAP[match[2].toLowerCase()] || `${deptCode} Department`;

    return {
      isValid: true,
      isCollegeDomain,
      detectedType: 'student',
      role: 'student',
      accountTypeLabel: detected.label,
      joinYear: fullYear,
      departmentCode: deptCode,
      departmentName,
      rollNo,
      domain,
      formattedSummary: `Batch of ${fullYear} • ${deptCode} • Roll #${rollNo}`
    };
  }

  if (isCollegeDomain) {
    const isOrg = ['placements', 'admissions', 'admin', 'sports', 'club', 'dept', 'library', 'cell'].some(k => username.includes(k));
    return {
      isValid: true,
      isCollegeDomain: true,
      detectedType: isOrg ? 'organization' : 'staff',
      role: 'staff',
      accountTypeLabel: detected.label,
      joinYear: null,
      departmentCode: '',
      departmentName: '',
      rollNo: '',
      domain,
      formattedSummary: isOrg ? `Institutional Organization (${domain})` : `Faculty / Staff Member (${domain})`
    };
  }

  return {
    isValid: true,
    isCollegeDomain: false,
    detectedType: 'external',
    role: 'alumni',
    accountTypeLabel: detected.label,
    joinYear: null,
    departmentCode: '',
    departmentName: '',
    rollNo: '',
    domain,
    formattedSummary: `External Domain (${domain})`
  };
}

module.exports = {
  parseCollegeEmail,
  PSGCAS_DEPARTMENTS,
  DEPT_CODE_MAP
};
