import React, { useState, useEffect } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import ThemeToggle from '../components/ui/ThemeToggle';
import { detectRoleFromEmail } from '../utils/roleDetector';
import {
  GraduationCap,
  ShieldCheck,
  Eye,
  EyeOff,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Hexagon,
  KeyRound,
  X,
  Building
} from 'lucide-react';

const PSGCAS_DEPARTMENTS = [
  'Master of Computer Applications (MCA)',
  'B.Sc Computer Science',
  'M.Sc Computer Science',
  'B.Sc Computer Technology (CT)',
  'B.Sc Information Technology (IT)',
  'M.Sc Information Technology',
  'B.Sc Data Science & Analytics',
  'B.Sc Artificial Intelligence & Machine Learning',
  'M.Sc Software Systems (5-Year Integrated)',
  'B.Com Commerce (General)',
  'M.Com Commerce (General)',
  'B.Com Computer Applications (B.Com CA)',
  'B.Com Corporate Secretaryship (B.Com CS)',
  'B.Com Professional Accounting (B.Com PA)',
  'B.Com Finance',
  'B.Com Banking & Insurance',
  'Bachelor of Business Administration (BBA)',
  'Master of Business Administration (MBA)',
  'B.A / M.A Economics',
  'B.A / M.A English Literature',
  'B.Sc / M.Sc Mathematics',
  'B.Sc / M.Sc Physics',
  'B.Sc / M.Sc Chemistry',
  'B.Sc / M.Sc Biotechnology',
  'B.Sc / M.Sc Biochemistry',
  'B.Sc / M.Sc Microbiology',
  'B.Sc / M.Sc Psychology',
  'B.Sc Visual Communication',
  'B.A / M.A Journalism & Mass Communication'
];

const AuthPage = () => {
  const { login, register, loginWithGoogle, forgotPassword, resetPassword, isAuthenticated } = useAuth();

  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  const [isLoginMode, setIsLoginMode] = useState(true);
  const [accountCategory, setAccountCategory] = useState('individual');

  const [formData, setFormData] = useState({
    firstName: '',
    middleName: '',
    lastName: '',
    fullName: '',
    dob: '',
    email: '',
    hodEmail: '',
    phoneNumber: '',
    department: '',
    password: '',
    confirmPassword: ''
  });

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [parsedEmail, setParsedEmail] = useState(null);

  const [phoneError, setPhoneError] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  // Forgot Password Modal State
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotStep, setForgotStep] = useState(1);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotOtp, setForgotOtp] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotMessage, setForgotMessage] = useState('');
  const [forgotError, setForgotError] = useState('');
  const [forgotCodeHint, setForgotCodeHint] = useState('');

  const handleForgotRequestOtp = async (e) => {
    e.preventDefault();
    if (!forgotEmail || !forgotEmail.includes('@')) {
      setForgotError('Please enter a valid institutional email address.');
      return;
    }
    setForgotLoading(true);
    setForgotError('');
    setForgotMessage('');
    const res = await forgotPassword(forgotEmail);
    setForgotLoading(false);
    if (res.success) {
      setForgotMessage(res.message);
      if (res.resetCode) setForgotCodeHint(res.resetCode);
      setForgotStep(2);
    } else {
      setForgotError(res.message);
    }
  };

  const handleForgotResetPassword = async (e) => {
    e.preventDefault();
    if (!forgotOtp || !forgotNewPassword) {
      setForgotError('Please provide the verification code and new password.');
      return;
    }
    if (forgotNewPassword.length < 6) {
      setForgotError('New password must be at least 6 characters long.');
      return;
    }
    if (forgotNewPassword !== forgotConfirmPassword) {
      setForgotError('New passwords do not match.');
      return;
    }
    setForgotLoading(true);
    setForgotError('');
    setForgotMessage('');
    const res = await resetPassword(forgotEmail, forgotOtp, forgotNewPassword);
    setForgotLoading(false);
    if (res.success) {
      setForgotMessage('Password reset successfully! You can now sign in.');
      setTimeout(() => {
        setShowForgotModal(false);
        setForgotStep(1);
        setSuccessMessage('Password reset successful. Please log in with your new password.');
      }, 1400);
    } else {
      setForgotError(res.message);
    }
  };

  const handleCategoryChange = (category) => {
    setAccountCategory(category);
  };

  useEffect(() => {
    if (!formData.email || !formData.email.includes('@')) {
      setParsedEmail(null);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const res = await API.post('/auth/parse-email', { email: formData.email });
        if (res.data.success) {
          setParsedEmail(res.data.data);
          if (res.data.data.departmentName && !formData.department) {
            const matchedDept = PSGCAS_DEPARTMENTS.find(d =>
              d.toLowerCase().includes(res.data.data.departmentCode.toLowerCase())
            );
            if (matchedDept) {
              setFormData((prev) => ({ ...prev, department: matchedDept }));
            }
          }
        }
      } catch (err) {
        console.error('Email parse notice:', err);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [formData.email]);

  const validatePhone = (val) => {
    if (!val) return '';
    const regex = /^[6-9]\d{9}$/;
    if (!regex.test(val)) {
      return 'Must be a 10-digit number starting with 6-9';
    }
    return '';
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData({ ...formData, [name]: value });
    setErrorMessage('');

    if (name === 'phoneNumber') {
      setPhoneError(validatePhone(value));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setErrorMessage('');
    setSuccessMessage('');

    if (isLoginMode) {
      const result = await login(formData.email, formData.password);
      if (!result.success) {
        setErrorMessage(result.message);
      }
    } else {
      const phoneErr = validatePhone(formData.phoneNumber);
      if (phoneErr) {
        setErrorMessage(phoneErr);
        setLoading(false);
        return;
      }

      if (formData.password !== formData.confirmPassword) {
        setErrorMessage('Passwords do not match.');
        setLoading(false);
        return;
      }

      if (accountCategory === 'organization' && !formData.hodEmail) {
        setErrorMessage('Official HOD email is required for organization registration.');
        setLoading(false);
        return;
      }

      const payload = {
        ...formData,
        accountCategory
      };

      const result = await register(payload);
      if (result.success) {
        setSuccessMessage('Registration successful! Redirecting to feed...');
      } else {
        setErrorMessage(result.message);
      }
    }
    setLoading(false);
  };

  const handleGoogleOneClickAuth = async () => {
    try {
      setGoogleLoading(true);
      setErrorMessage('');

      let userEmail = formData.email && formData.email.includes('@')
        ? formData.email.toLowerCase().trim()
        : '25mca043@psgcas.ac.in';

      let userName = formData.firstName
        ? `${formData.firstName} ${formData.lastName}`.trim()
        : formData.fullName
        ? formData.fullName.trim()
        : 'Campus Member';

      const result = await loginWithGoogle({
        email: userEmail,
        name: userName,
        picture: `https://api.dicebear.com/7.x/identicon/svg?seed=${encodeURIComponent(userEmail)}`,
        googleId: '10982374619283746',
        credential: 'google_oauth_token_psgcas'
      });

      if (result.success) {
        setSuccessMessage(`Welcome to HIVE, ${userName}! Signed in with Google.`);
      } else {
        setErrorMessage(result.message);
      }
    } catch (err) {
      console.error('Google Auth error:', err);
      setErrorMessage('Google Authentication failed.');
    } finally {
      setGoogleLoading(false);
    }
  };

  const emailRoleInfo = formData.email ? detectRoleFromEmail(formData.email) : null;

  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: '1fr',
      minHeight: '100vh',
      width: '100%',
      background: 'var(--bg-canvas)',
      color: 'var(--text-primary)',
      position: 'relative'
    }}>
      <style>{`
        @media (min-width: 960px) {
          .auth-layout-grid {
            display: grid !important;
            grid-template-columns: 1.2fr 1fr !important;
          }
        }
        @media (max-width: 959px) {
          .auth-left-showcase {
            display: none !important;
          }
        }
        .auth-form-container {
          width: 100%;
          max-width: 420px;
          margin: 0 auto;
        }
      `}</style>

      {/* Top Floating Theme Switcher */}
      <div style={{ position: 'fixed', top: '16px', right: '16px', zIndex: 100 }}>
        <ThemeToggle />
      </div>

      <div className="auth-layout-grid" style={{ minHeight: '100vh', width: '100%' }}>
        
        {/* LEFT PANE: INSTITUTIONAL BRAND SHOWCASE */}
        <div
          className="auth-left-showcase"
          style={{
            background: 'var(--bg-surface)',
            borderRight: '1px solid var(--border-subtle)',
            padding: '48px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between'
          }}
        >
          {/* Header */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{
              width: '36px',
              height: '36px',
              borderRadius: '6px',
              background: 'var(--bg-surface-secondary)',
              border: '1px solid var(--border-medium)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <Hexagon size={20} color="var(--text-primary)" strokeWidth={2.4} />
            </div>
            <div>
              <span className="heading-font" style={{ fontSize: '1.2rem', fontWeight: '800', color: 'var(--text-primary)' }}>
                HIVE
              </span>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block' }}>
                PSG College of Arts & Science
              </span>
            </div>
          </div>

          {/* Core Content Statement */}
          <div style={{ maxWidth: '480px', margin: '40px 0' }}>
            <h2 className="heading-font" style={{ fontSize: '2.1rem', fontWeight: '800', lineHeight: '1.25', color: 'var(--text-primary)', marginBottom: '16px' }}>
              Campus network for students, faculty and alumni.
            </h2>
            <p style={{ fontSize: '0.95rem', lineHeight: '1.6', color: 'var(--text-secondary)', marginBottom: '28px' }}>
              A verified professional and social network for students, faculty, alumni, departments, and campus communities.
            </p>

            <div style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
              padding: '16px',
              borderRadius: '6px',
              background: 'var(--bg-surface-secondary)',
              border: '1px solid var(--border-subtle)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <ShieldCheck size={16} color="var(--text-primary)" />
                <span style={{ fontSize: '0.85rem', color: 'var(--text-primary)', fontWeight: '500' }}>
                  Verified institutional email access (<code style={{ color: 'var(--text-primary)' }}>@psgcas.ac.in</code>)
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <GraduationCap size={16} color="var(--text-primary)" />
                <span style={{ fontSize: '0.85rem', color: 'var(--text-primary)', fontWeight: '500' }}>
                  1-on-1 alumni mentorship & placement referrals
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Building size={16} color="var(--text-primary)" />
                <span style={{ fontSize: '0.85rem', color: 'var(--text-primary)', fontWeight: '500' }}>
                  Official department channels & student organizations
                </span>
              </div>
            </div>
          </div>

          {/* Footer Note */}
          <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '16px', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            PSG College of Arts & Science • Est. 1947
          </div>
        </div>

        {/* RIGHT PANE: AUTHENTICATION FORM */}
        <div style={{
          padding: '40px 24px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          background: 'var(--bg-canvas)'
        }}>
          <div className="auth-form-container">
            
            {/* Mode Switcher Tabs */}
            <div style={{
              display: 'flex',
              background: 'var(--bg-surface)',
              padding: '4px',
              borderRadius: '6px',
              border: '1px solid var(--border-subtle)',
              marginBottom: '24px'
            }}>
              <button
                type="button"
                onClick={() => { setIsLoginMode(true); setErrorMessage(''); }}
                style={{
                  flex: 1,
                  padding: '8px 12px',
                  borderRadius: '4px',
                  border: 'none',
                  background: isLoginMode ? 'var(--btn-primary-bg)' : 'transparent',
                  color: isLoginMode ? 'var(--btn-primary-text)' : 'var(--text-muted)',
                  fontWeight: isLoginMode ? '600' : '500',
                  fontSize: '0.85rem',
                  cursor: 'pointer'
                }}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => { setIsLoginMode(false); setErrorMessage(''); }}
                style={{
                  flex: 1,
                  padding: '8px 12px',
                  borderRadius: '4px',
                  border: 'none',
                  background: !isLoginMode ? 'var(--btn-primary-bg)' : 'transparent',
                  color: !isLoginMode ? 'var(--btn-primary-text)' : 'var(--text-muted)',
                  fontWeight: !isLoginMode ? '600' : '500',
                  fontSize: '0.85rem',
                  cursor: 'pointer'
                }}
              >
                Register Account
              </button>
            </div>

            {/* Header */}
            <div style={{ marginBottom: '20px' }}>
              <h1 className="heading-font" style={{ fontSize: '1.4rem', fontWeight: '800', color: 'var(--text-primary)', marginBottom: '4px' }}>
                {isLoginMode ? 'Sign in to HIVE' : 'Create your account'}
              </h1>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                {isLoginMode ? 'Access campus feed, department channels, and directory.' : 'Register using your institutional email credentials.'}
              </p>
            </div>

            {/* Google Authentication */}
            <button
              type="button"
              onClick={handleGoogleOneClickAuth}
              disabled={googleLoading}
              className="btn-secondary"
              style={{
                width: '100%',
                padding: '10px',
                marginBottom: '16px',
                gap: '8px'
              }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24">
                <path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                <path fill="currentColor" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                <path fill="currentColor" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
                <path fill="currentColor" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
              </svg>
              <span>{googleLoading ? 'Signing in with Google...' : 'Sign in with Google'}</span>
            </button>

            <div style={{ display: 'flex', alignItems: 'center', margin: '12px 0 16px', gap: '10px' }}>
              <div style={{ flex: 1, height: '1px', background: 'var(--border-subtle)' }} />
              <span style={{ fontSize: '0.68rem', color: 'var(--text-faint)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                OR EMAIL
              </span>
              <div style={{ flex: 1, height: '1px', background: 'var(--border-subtle)' }} />
            </div>

            {/* Error / Success Feedback */}
            {errorMessage && (
              <div style={{
                background: 'var(--bg-surface-secondary)',
                border: '1px solid var(--border-strong)',
                color: 'var(--text-primary)',
                padding: '8px 12px',
                borderRadius: '6px',
                marginBottom: '14px',
                fontSize: '0.82rem',
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}>
                <AlertCircle size={15} />
                <span>{errorMessage}</span>
              </div>
            )}

            {successMessage && (
              <div style={{
                background: 'var(--bg-surface-secondary)',
                border: '1px solid var(--border-medium)',
                color: 'var(--text-primary)',
                padding: '8px 12px',
                borderRadius: '6px',
                marginBottom: '14px',
                fontSize: '0.82rem',
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}>
                <CheckCircle2 size={15} />
                <span>{successMessage}</span>
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {!isLoginMode && (
                <>
                  {/* Account Category */}
                  <div>
                    <label style={{ fontSize: '0.75rem', fontWeight: '600', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                      Account Category
                    </label>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                      <button
                        type="button"
                        onClick={() => handleCategoryChange('individual')}
                        style={{
                          padding: '8px',
                          borderRadius: '6px',
                          border: accountCategory === 'individual' ? '1px solid var(--border-strong)' : '1px solid var(--border-subtle)',
                          background: accountCategory === 'individual' ? 'var(--bg-surface-hover)' : 'var(--bg-input)',
                          color: 'var(--text-primary)',
                          fontWeight: '600',
                          fontSize: '0.8rem',
                          cursor: 'pointer'
                        }}
                      >
                        Individual
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCategoryChange('organization')}
                        style={{
                          padding: '8px',
                          borderRadius: '6px',
                          border: accountCategory === 'organization' ? '1px solid var(--border-strong)' : '1px solid var(--border-subtle)',
                          background: accountCategory === 'organization' ? 'var(--bg-surface-hover)' : 'var(--bg-input)',
                          color: 'var(--text-primary)',
                          fontWeight: '600',
                          fontSize: '0.8rem',
                          cursor: 'pointer'
                        }}
                      >
                        Organization
                      </button>
                    </div>
                  </div>

                  {/* Personal Identity */}
                  {accountCategory === 'individual' ? (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                      <div>
                        <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block', marginBottom: '2px' }}>First Name *</label>
                        <input
                          type="text"
                          name="firstName"
                          value={formData.firstName}
                          onChange={handleChange}
                          placeholder="First Name"
                          className="hive-input"
                          required
                        />
                      </div>
                      <div>
                        <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block', marginBottom: '2px' }}>Last Name *</label>
                        <input
                          type="text"
                          name="lastName"
                          value={formData.lastName}
                          onChange={handleChange}
                          placeholder="Last Name"
                          className="hive-input"
                          required
                        />
                      </div>
                    </div>
                  ) : (
                    <div>
                      <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block', marginBottom: '2px' }}>Organization Name *</label>
                      <input
                        type="text"
                        name="fullName"
                        value={formData.fullName}
                        onChange={handleChange}
                        placeholder="Organization or Department Name"
                        className="hive-input"
                        required
                      />
                    </div>
                  )}

                  {accountCategory === 'individual' && (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                      <div>
                        <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block', marginBottom: '2px' }}>Date of Birth *</label>
                        <input
                          type="date"
                          name="dob"
                          value={formData.dob}
                          onChange={handleChange}
                          className="hive-input"
                          required
                        />
                      </div>
                      <div>
                        <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block', marginBottom: '2px' }}>Mobile Number *</label>
                        <input
                          type="tel"
                          name="phoneNumber"
                          value={formData.phoneNumber}
                          onChange={handleChange}
                          maxLength={10}
                          placeholder="10-digit mobile"
                          className="hive-input"
                          required
                        />
                      </div>
                    </div>
                  )}

                  {accountCategory === 'organization' && (
                    <div>
                      <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block', marginBottom: '2px' }}>Official HOD Email *</label>
                      <input
                        type="email"
                        name="hodEmail"
                        value={formData.hodEmail}
                        onChange={handleChange}
                        placeholder="hod_dept@psgcas.ac.in"
                        className="hive-input"
                        required
                      />
                    </div>
                  )}

                  {/* Department */}
                  <div>
                    <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block', marginBottom: '2px' }}>Department *</label>
                    <select
                      name="department"
                      value={formData.department}
                      onChange={handleChange}
                      className="hive-input"
                      required
                    >
                      <option value="">Select Department...</option>
                      {PSGCAS_DEPARTMENTS.map((dept, idx) => (
                        <option key={idx} value={dept}>{dept}</option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              {/* Email */}
              <div>
                <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block', marginBottom: '2px' }}>
                  {isLoginMode ? 'Email Address *' : accountCategory === 'organization' ? 'Organization Official Email *' : 'Email Address (Student, Staff, or Alumni) *'}
                </label>
                <input
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  placeholder={
                    isLoginMode
                      ? 'Enter your registered email'
                      : accountCategory === 'organization'
                      ? 'dept@psgcas.ac.in'
                      : 'e.g. 24MCA001@psgcas.ac.in, staff@psgcas.ac.in, or alumni@gmail.com'
                  }
                  className="hive-input"
                  required
                />

                {/* Real-time Email Role Indicator / Validation */}
                {!isLoginMode && formData.email && (
                  <div style={{
                    marginTop: '5px',
                    padding: '6px 10px',
                    borderRadius: '6px',
                    fontSize: '0.74rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    background: emailRoleInfo && emailRoleInfo.isValid ? 'var(--bg-surface-secondary)' : 'rgba(239, 68, 68, 0.08)',
                    border: `1px solid ${emailRoleInfo && emailRoleInfo.isValid ? 'var(--border-subtle)' : 'rgba(239, 68, 68, 0.25)'}`,
                    color: emailRoleInfo && emailRoleInfo.isValid ? 'var(--text-secondary)' : '#ef4444'
                  }}>
                    {emailRoleInfo && emailRoleInfo.isValid ? (
                      <>
                        <span style={{
                          display: 'inline-block',
                          width: '8px',
                          height: '8px',
                          borderRadius: '50%',
                          backgroundColor: emailRoleInfo.role === 'student' ? '#3b82f6' : emailRoleInfo.role === 'staff' ? '#10b981' : '#f59e0b'
                        }} />
                        <span>Account type: <strong>{emailRoleInfo.label}</strong></span>
                      </>
                    ) : (
                      <>
                        <AlertCircle size={13} color="#ef4444" />
                        <span>{emailRoleInfo ? emailRoleInfo.label : 'Invalid email format'}</span>
                      </>
                    )}
                  </div>
                )}

                {parsedEmail && parsedEmail.isValid && (
                  <span style={{ fontSize: '0.68rem', color: 'var(--text-secondary)', marginTop: '3px', display: 'block' }}>
                    {parsedEmail.formattedSummary}
                  </span>
                )}
              </div>

              {/* Password */}
              <div>
                <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block', marginBottom: '2px' }}>Password *</label>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    name="password"
                    value={formData.password}
                    onChange={handleChange}
                    placeholder="Enter password"
                    className="hive-input"
                    style={{ paddingRight: '36px' }}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
                  >
                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              {/* Forgot Password Link */}
              {isLoginMode && (
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotEmail(formData.email || '');
                      setShowForgotModal(true);
                      setForgotStep(1);
                      setForgotError('');
                      setForgotMessage('');
                      setForgotCodeHint('');
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--text-primary)',
                      fontSize: '0.75rem',
                      fontWeight: '500',
                      cursor: 'pointer'
                    }}
                  >
                    Forgot Password?
                  </button>
                </div>
              )}

              {!isLoginMode && (
                <div>
                  <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block', marginBottom: '2px' }}>Confirm Password *</label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      name="confirmPassword"
                      value={formData.confirmPassword}
                      onChange={handleChange}
                      placeholder="Confirm password"
                      className="hive-input"
                      style={{ paddingRight: '36px' }}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
                    >
                      {showConfirmPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>
              )}

              {/* Submit */}
              <button
                type="submit"
                disabled={loading}
                className="btn-primary"
                style={{ width: '100%', padding: '9px', marginTop: '6px' }}
              >
                <span>{loading ? 'Authenticating...' : isLoginMode ? 'Sign In to HIVE' : 'Complete Registration'}</span>
                <ArrowRight size={15} />
              </button>
            </form>

            {/* DEVELOPMENT LOGIN / DEMO ACCOUNTS */}
            <div
              style={{
                marginTop: '24px',
                paddingTop: '16px',
                borderTop: '1px solid var(--border-subtle-gray)',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span className="badge-royal" style={{ fontSize: '0.65rem', padding: '2px 6px' }}>
                  DEVELOPMENT LOGIN
                </span>
                <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>1-Click Demo Accounts</span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                {[
                  { name: 'Arjun Kumar', role: 'Student', email: 'arjun@psgcas.ac.in' },
                  { name: 'Dr. Ananya Kumar', role: 'Faculty', email: 'ananya@psgcas.ac.in' },
                  { name: 'Dr. S. K. Vignesh', role: 'Staff (Org Admin)', email: 'hod.mca@psgcas.ac.in' },
                  { name: 'PSG Admin Cell', role: 'Management Org Admin', email: 'management@psgcas.ac.in' }
                ].map((demoUser) => (
                  <button
                    key={demoUser.email}
                    type="button"
                    onClick={async () => {
                      try {
                        setLoading(true);
                        setErrorMessage('');
                        const res = await API.post('/auth/demo-login', { email: demoUser.email });
                        if (res.data?.success) {
                          localStorage.setItem('hive_token', res.data.token);
                          if (res.data.user?.role === 'management') {
                            window.location.href = '/management';
                          } else {
                            window.location.href = '/';
                          }
                        }
                      } catch (err) {
                        setErrorMessage(err.response?.data?.message || 'Demo login failed');
                      } finally {
                        setLoading(false);
                      }
                    }}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'flex-start',
                      padding: '8px 10px',
                      borderRadius: '8px',
                      border: '1px solid var(--border-subtle-gray)',
                      background: 'var(--bg-surface-secondary)',
                      cursor: 'pointer',
                      textAlign: 'left'
                    }}
                  >
                    <span style={{ fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-primary)' }}>
                      {demoUser.name}
                    </span>
                    <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                      [{demoUser.role}]
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <span style={{ fontSize: '0.72rem', color: 'var(--text-faint)', textAlign: 'center', marginTop: '16px', display: 'block' }}>
              Your institutional account is protected.
            </span>
          </div>
        </div>

      </div>

      {/* FORGOT PASSWORD MODAL */}
      {showForgotModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0, 0, 0, 0.75)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: '16px'
        }}>
          <div style={{
            background: 'var(--bg-surface-elevated)',
            border: '1px solid var(--border-medium)',
            borderRadius: '8px',
            maxWidth: '380px',
            width: '100%',
            padding: '24px',
            position: 'relative'
          }}>
            <button
              type="button"
              onClick={() => setShowForgotModal(false)}
              style={{
                position: 'absolute',
                top: '14px',
                right: '14px',
                background: 'none',
                border: 'none',
                color: 'var(--text-muted)',
                cursor: 'pointer'
              }}
            >
              <X size={18} />
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
              <KeyRound size={18} color="var(--text-primary)" />
              <div>
                <h3 className="heading-font" style={{ fontSize: '1.05rem', fontWeight: '700', color: 'var(--text-primary)', margin: 0 }}>
                  Password Recovery
                </h3>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  {forgotStep === 1 ? 'Step 1 of 2: Request Code' : 'Step 2 of 2: Reset Password'}
                </span>
              </div>
            </div>

            {forgotError && (
              <div style={{
                background: 'var(--bg-surface-secondary)',
                border: '1px solid var(--border-medium)',
                color: 'var(--text-primary)',
                padding: '8px 10px',
                borderRadius: '6px',
                margin: '10px 0',
                fontSize: '0.78rem'
              }}>
                {forgotError}
              </div>
            )}

            {forgotMessage && (
              <div style={{
                background: 'var(--bg-surface-secondary)',
                border: '1px solid var(--border-medium)',
                color: 'var(--text-primary)',
                padding: '8px 10px',
                borderRadius: '6px',
                margin: '10px 0',
                fontSize: '0.78rem'
              }}>
                {forgotMessage}
              </div>
            )}

            {forgotCodeHint && (
              <div style={{
                background: 'var(--bg-canvas)',
                border: '1px dashed var(--border-medium)',
                padding: '8px',
                borderRadius: '6px',
                margin: '10px 0',
                fontSize: '0.75rem',
                color: 'var(--text-primary)'
              }}>
                Reset Code: <strong>{forgotCodeHint}</strong>
              </div>
            )}

            {forgotStep === 1 ? (
              <form onSubmit={handleForgotRequestOtp} style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '12px' }}>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: 0 }}>
                  Enter your registered institutional email address.
                </p>

                <input
                  type="email"
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  placeholder="name@psgcas.ac.in"
                  className="hive-input"
                  required
                />

                <button
                  type="submit"
                  disabled={forgotLoading}
                  className="btn-primary"
                  style={{ width: '100%', padding: '8px' }}
                >
                  <span>{forgotLoading ? 'Sending...' : 'Request Reset Code'}</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleForgotResetPassword} style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '12px' }}>
                <input
                  type="text"
                  maxLength={6}
                  value={forgotOtp}
                  onChange={(e) => setForgotOtp(e.target.value)}
                  placeholder="6-digit reset code"
                  className="hive-input"
                  style={{ letterSpacing: '0.15em', textAlign: 'center' }}
                  required
                />

                <input
                  type="password"
                  value={forgotNewPassword}
                  onChange={(e) => setForgotNewPassword(e.target.value)}
                  placeholder="New password"
                  className="hive-input"
                  required
                />

                <input
                  type="password"
                  value={forgotConfirmPassword}
                  onChange={(e) => setForgotConfirmPassword(e.target.value)}
                  placeholder="Confirm new password"
                  className="hive-input"
                  required
                />

                <button
                  type="submit"
                  disabled={forgotLoading}
                  className="btn-primary"
                  style={{ width: '100%', padding: '8px' }}
                >
                  <span>{forgotLoading ? 'Updating...' : 'Save New Password'}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      )}

    </div>
  );
};

export default AuthPage;
