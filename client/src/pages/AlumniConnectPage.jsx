import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import {
  GraduationCap,
  Briefcase,
  Building,
  Search,
  CheckCircle2,
  AlertCircle,
  X,
  Send,
  MessageSquare,
  ShieldCheck,
  Plus,
  ArrowRight,
  Clock,
  ExternalLink,
  MapPin,
  UserCheck,
  FileText
} from 'lucide-react';

const AlumniConnectPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState('directory'); // 'directory' | 'opportunities' | 'requests' | 'my-applications'

  // Directory State
  const [alumniList, setAlumniList] = useState([]);
  const [search, setSearch] = useState('');
  const [selectedCompany, setSelectedCompany] = useState('all');
  const [selectedDept, setSelectedDept] = useState('all');
  const [availableOnly, setAvailableOnly] = useState(false);
  const [isMentorAvailable, setIsMentorAvailable] = useState(user?.isMentorAvailable !== false);
  const [loading, setLoading] = useState(true);

  // Opportunities State
  const [opportunities, setOpportunities] = useState([]);
  const [showPostOpportunityModal, setShowPostOpportunityModal] = useState(false);
  const [oppTitle, setOppTitle] = useState('');
  const [oppCompany, setOppCompany] = useState(user?.professional?.company || '');
  const [oppLocation, setOppLocation] = useState('Coimbatore / Hybrid');
  const [oppType, setOppType] = useState('referral');
  const [oppWorkMode, setOppWorkMode] = useState('hybrid');
  const [oppDesc, setOppDesc] = useState('');
  const [oppRequirements, setOppRequirements] = useState('');
  const [oppApplyLink, setOppApplyLink] = useState(user?.email || '');

  // Applying for Opportunity State
  const [applyingOpp, setApplyingOpp] = useState(null);
  const [resumeUrl, setResumeUrl] = useState('');
  const [coverLetter, setCoverLetter] = useState('');

  // My Applications State
  const [myApplications, setMyApplications] = useState([]);

  // Mentorship Inquiries State
  const [myRequests, setMyRequests] = useState([]);
  const [selectedMentor, setSelectedMentor] = useState(null); // For sending request
  const [guidanceTopic, setGuidanceTopic] = useState('Career Guidance');
  const [guidanceMessage, setGuidanceMessage] = useState('');
  const [modalLoading, setModalLoading] = useState(false);
  const [modalError, setModalError] = useState('');

  // Alumni Respond State
  const [respondingReq, setRespondingReq] = useState(null);
  const [responseAction, setResponseAction] = useState('accepted');
  const [responseNote, setResponseNote] = useState('');

  // Toast
  const [toastMsg, setToastMsg] = useState('');

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3500);
  };

  // Fetch Alumni Directory
  const fetchAlumni = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (search.trim()) params.append('search', search.trim());
      if (selectedCompany !== 'all') params.append('company', selectedCompany);
      if (selectedDept !== 'all') params.append('department', selectedDept);
      if (availableOnly) params.append('available', 'true');

      const res = await API.get(`/alumni?${params.toString()}`);
      if (res.data.success) {
        setAlumniList(res.data.alumni);
      }
    } catch (err) {
      console.error('Error fetching alumni directory:', err);
    } finally {
      setLoading(false);
    }
  };

  // Fetch Opportunities
  const fetchOpportunities = async () => {
    try {
      const res = await API.get('/alumni/opportunities');
      if (res.data.success) {
        setOpportunities(res.data.opportunities);
      }
    } catch (err) {
      console.error('Error fetching opportunities:', err);
    }
  };

  // Fetch Mentorship Requests
  const fetchMyRequests = async () => {
    try {
      const res = await API.get('/alumni/my-requests');
      if (res.data.success) {
        setMyRequests(res.data.requests);
      }
    } catch (err) {
      console.error('Error fetching mentorship requests:', err);
    }
  };

  // Fetch My Applications
  const fetchMyApplications = async () => {
    try {
      const res = await API.get('/alumni/my-applications');
      if (res.data.success) {
        setMyApplications(res.data.applications);
      }
    } catch (err) {
      console.error('Error fetching my applications:', err);
    }
  };

  useEffect(() => {
    if (activeTab === 'directory') fetchAlumni();
    if (activeTab === 'opportunities') fetchOpportunities();
    if (activeTab === 'requests') fetchMyRequests();
    if (activeTab === 'my-applications') fetchMyApplications();
  }, [activeTab, search, selectedCompany, selectedDept, availableOnly]);

  // Toggle Mentor Availability
  const handleToggleAvailability = async () => {
    try {
      const nextVal = !isMentorAvailable;
      const res = await API.put('/alumni/availability', { isMentorAvailable: nextVal });
      if (res.data.success) {
        setIsMentorAvailable(res.data.isMentorAvailable);
        showToast(res.data.message);
      }
    } catch (err) {
      showToast('Failed to update availability.');
    }
  };

  // Send Mentorship Request
  const handleSendMentorshipRequest = async (e) => {
    e.preventDefault();
    if (!selectedMentor || !guidanceMessage.trim()) return;

    try {
      setModalLoading(true);
      setModalError('');
      const res = await API.post('/alumni/requests', {
        alumniId: selectedMentor._id,
        topic: guidanceTopic,
        message: guidanceMessage.trim()
      });

      if (res.data.success) {
        showToast('Mentorship request sent successfully!');
        setSelectedMentor(null);
        setGuidanceMessage('');
      }
    } catch (err) {
      setModalError(err.response?.data?.message || 'Failed to send request.');
    } finally {
      setModalLoading(false);
    }
  };

  // Alumni Update Mentorship Request Status
  const handleUpdateStatus = async (e) => {
    e.preventDefault();
    if (!respondingReq) return;

    try {
      setModalLoading(true);
      const res = await API.post(`/alumni/requests/${respondingReq._id}/respond`, {
        action: responseAction,
        responseNote: responseNote.trim()
      });

      if (res.data.success) {
        showToast(`Request ${responseAction}!`);
        setRespondingReq(null);
        setResponseNote('');
        fetchMyRequests();
      }
    } catch (err) {
      showToast('Error updating status.');
    } finally {
      setModalLoading(false);
    }
  };

  // Create Career Opportunity
  const handlePostOpportunity = async (e) => {
    e.preventDefault();
    if (!oppTitle.trim() || !oppCompany.trim() || !oppDesc.trim()) return;

    try {
      setModalLoading(true);
      const res = await API.post('/alumni/opportunities', {
        title: oppTitle.trim(),
        company: oppCompany.trim(),
        location: oppLocation.trim(),
        type: oppType,
        workMode: oppWorkMode,
        description: oppDesc.trim(),
        requirements: oppRequirements.trim(),
        applyLinkOrEmail: oppApplyLink.trim()
      });

      if (res.data.success) {
        showToast('Career opportunity published!');
        setShowPostOpportunityModal(false);
        setOppTitle('');
        setOppDesc('');
        fetchOpportunities();
      }
    } catch (err) {
      showToast('Failed to post opportunity.');
    } finally {
      setModalLoading(false);
    }
  };

  // Submit Application for Opportunity
  const handleApplyOpportunity = async (e) => {
    e.preventDefault();
    if (!applyingOpp) return;

    try {
      setModalLoading(true);
      const res = await API.post(`/alumni/opportunities/${applyingOpp._id}/apply`, {
        resumeUrl: resumeUrl.trim(),
        coverLetter: coverLetter.trim()
      });

      if (res.data.success) {
        showToast('Application submitted!');
        setApplyingOpp(null);
        setResumeUrl('');
        setCoverLetter('');
        fetchOpportunities();
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to submit application.');
    } finally {
      setModalLoading(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      
      {/* Toast */}
      {toastMsg && (
        <div style={{
          position: 'fixed',
          bottom: '24px',
          right: '24px',
          zIndex: 9999,
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-medium)',
          color: 'var(--text-primary)',
          padding: '10px 16px',
          borderRadius: '8px',
          fontSize: '0.85rem'
        }}>
          {toastMsg}
        </div>
      )}

      {/* HEADER CARD */}
      <div className="hive-card" style={{ padding: '24px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '16px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <GraduationCap size={22} color="var(--text-primary)" />
            <h1 className="heading-font" style={{ fontSize: '1.4rem', fontWeight: '800', color: 'var(--text-primary)' }}>
              Alumni Network & Mentorship Hub
            </h1>
          </div>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            Connect with verified alumni for 1-on-1 career guidance, industry mentorship, and job referrals.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {user?.role === 'alumni' && (
            <button
              onClick={handleToggleAvailability}
              className={isMentorAvailable ? 'btn-secondary' : 'btn-primary'}
              style={{ gap: '6px', fontSize: '0.8rem' }}
            >
              <UserCheck size={16} />
              <span>{isMentorAvailable ? 'Accepting Mentees (ON)' : 'Set Available (OFF)'}</span>
            </button>
          )}

          {['alumni', 'faculty', 'staff', 'admin'].includes((user?.role || '').toLowerCase()) && (
            <button onClick={() => setShowPostOpportunityModal(true)} className="btn-primary" style={{ gap: '6px' }}>
              <Plus size={16} />
              <span>Post Opportunity</span>
            </button>
          )}
        </div>
      </div>

      {/* TABS */}
      <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid var(--border-subtle)' }}>
        {[
          { id: 'directory', label: 'Alumni Directory' },
          { id: 'opportunities', label: 'Career Opportunities' },
          { id: 'requests', label: 'Mentorship Inquiries' },
          { id: 'my-applications', label: 'My Applications' }
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            style={{
              padding: '8px 16px',
              borderRadius: '6px 6px 0 0',
              border: 'none',
              background: activeTab === tab.id ? 'var(--bg-surface-hover)' : 'transparent',
              borderBottom: activeTab === tab.id ? '2px solid var(--text-primary)' : '2px solid transparent',
              color: activeTab === tab.id ? 'var(--text-primary)' : 'var(--text-muted)',
              fontWeight: activeTab === tab.id ? '600' : '500',
              fontSize: '0.85rem',
              cursor: 'pointer'
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ALUMNI DIRECTORY TAB */}
      {activeTab === 'directory' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          
          {/* SEARCH & FILTERS */}
          <div className="hive-card" style={{ padding: '16px', display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
            <div style={{ position: 'relative', flex: 1, minWidth: '200px' }}>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search alumni by name, role, or skill..."
                className="hive-input"
                style={{ paddingLeft: '32px', fontSize: '0.82rem' }}
              />
              <Search size={15} color="var(--text-muted)" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)' }} />
            </div>

            <select
              value={selectedCompany}
              onChange={(e) => setSelectedCompany(e.target.value)}
              className="hive-input"
              style={{ width: 'auto', fontSize: '0.82rem' }}
            >
              <option value="all">All Companies</option>
              <option value="Zoho">Zoho</option>
              <option value="Amazon">Amazon</option>
              <option value="Microsoft">Microsoft</option>
              <option value="Google">Google</option>
            </select>

            <select
              value={selectedDept}
              onChange={(e) => setSelectedDept(e.target.value)}
              className="hive-input"
              style={{ width: 'auto', fontSize: '0.82rem' }}
            >
              <option value="all">All Departments</option>
              <option value="Computer Applications">MCA</option>
              <option value="Computer Science">B.Sc Computer Science</option>
              <option value="Commerce">B.Com Commerce</option>
            </select>

            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', color: 'var(--text-muted)', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={availableOnly}
                onChange={(e) => setAvailableOnly(e.target.checked)}
              />
              Available Mentors Only
            </label>
          </div>

          {/* ALUMNI GRID */}
          {loading ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '16px' }}>
              {[1, 2, 3].map((n) => (
                <div key={n} className="hive-card" style={{ height: '160px', padding: '16px' }}>
                  <div className="skeleton-box" style={{ width: '100%', height: '100%' }} />
                </div>
              ))}
            </div>
          ) : alumniList.length === 0 ? (
            <div className="hive-card" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
              No alumni found matching your criteria.
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '16px' }}>
              {alumniList.map((alumnus) => (
                <div key={alumnus._id} className="hive-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                  <div>
                    <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start', marginBottom: '12px' }}>
                      <img
                        src={alumnus.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${alumnus.email}`}
                        alt={alumnus.fullName}
                        style={{ width: '42px', height: '42px', borderRadius: '50%', border: '1px solid var(--border-medium)' }}
                      />
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span style={{ fontSize: '0.92rem', fontWeight: '700', color: 'var(--text-primary)' }}>
                            {alumnus.fullName}
                          </span>
                          <span className="badge-emerald">Alumni</span>
                          {alumnus.isMentorAvailable ? (
                            <span className="badge-emerald" style={{ fontSize: '0.65rem' }}>Available</span>
                          ) : (
                            <span className="badge-neutral" style={{ fontSize: '0.65rem' }}>Busy</span>
                          )}
                        </div>
                        <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'block', marginTop: '2px' }}>
                          {alumnus.professional?.role || 'Software Engineer'} {alumnus.professional?.company ? `at ${alumnus.professional.company}` : ''}
                        </span>
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                          Join Year: {alumnus.joinYear || '2021'} • {alumnus.department || 'Computer Science'}
                        </span>
                      </div>
                    </div>

                    {(alumnus.skills || []).length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginBottom: '12px' }}>
                        {(alumnus.skills || []).slice(0, 4).map((s, idx) => (
                          <span key={idx} className="badge-royal" style={{ fontSize: '0.68rem' }}>{s}</span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: '8px', borderTop: '1px solid var(--border-subtle)', paddingTop: '10px', marginTop: '8px' }}>
                    <button
                      onClick={() => navigate(`/profile/${alumnus._id || alumnus.email}`)}
                      className="btn-secondary"
                      style={{ flex: 1, padding: '6px', fontSize: '0.78rem' }}
                    >
                      View Profile
                    </button>
                    {user?.role !== 'alumni' && (
                      <button
                        onClick={() => setSelectedMentor(alumnus)}
                        disabled={!alumnus.isMentorAvailable}
                        className="btn-primary"
                        style={{ flex: 1, padding: '6px', fontSize: '0.78rem', opacity: alumnus.isMentorAvailable ? 1 : 0.6 }}
                      >
                        {alumnus.isMentorAvailable ? 'Request Guidance' : 'Unavailable'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* CAREER OPPORTUNITIES TAB */}
      {activeTab === 'opportunities' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 className="heading-font" style={{ fontSize: '0.95rem', fontWeight: '700', color: 'var(--text-primary)', margin: 0 }}>
              Campus Career & Internship Listings ({opportunities.length})
            </h2>
            {['alumni', 'placement', 'faculty', 'department', 'admin'].includes((user?.role || '').toLowerCase()) && (
              <button
                onClick={() => setShowPostOpportunityModal(true)}
                className="btn-primary"
                style={{ padding: '6px 12px', fontSize: '0.8rem' }}
              >
                <Plus size={14} />
                <span>Post Opportunity</span>
              </button>
            )}
          </div>

          {opportunities.length === 0 ? (
            <div className="hive-card" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
              No active career opportunities posted yet.
            </div>
          ) : (
            opportunities.map((opp) => (
              <div key={opp._id} className="hive-card" style={{ padding: '18px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                  <div>
                    <h3 style={{ fontSize: '1rem', fontWeight: '700', color: 'var(--text-primary)' }}>{opp.title}</h3>
                    <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: '500' }}>{opp.company} • {opp.location} ({opp.workMode || 'hybrid'})</span>
                  </div>
                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                    <span className="badge-royal" style={{ textTransform: 'capitalize' }}>{opp.type}</span>
                    <span className={opp.status === 'published' ? 'badge-emerald' : 'badge-neutral'}>{opp.status}</span>
                  </div>
                </div>
                <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: '1.5', margin: '8px 0' }}>{opp.description}</p>
                {opp.requirements && opp.requirements.length > 0 && (
                  <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '10px' }}>
                    <strong>Requirements:</strong> {Array.isArray(opp.requirements) ? opp.requirements.join(', ') : opp.requirements}
                  </p>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border-subtle)', paddingTop: '10px' }}>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Posted by {opp.authorName || opp.author?.fullName || 'Alumni'} ({opp.applicationsCount || 0} applicants)</span>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button onClick={() => setApplyingOpp(opp)} className="btn-primary" style={{ padding: '5px 12px', fontSize: '0.78rem' }}>
                      Apply via Hive
                    </button>
                    {opp.applyLinkOrEmail && (
                      <a href={opp.applyLinkOrEmail.includes('@') ? `mailto:${opp.applyLinkOrEmail}` : opp.applyLinkOrEmail} target="_blank" rel="noreferrer" className="btn-secondary" style={{ padding: '5px 12px', fontSize: '0.78rem', textDecoration: 'none' }}>
                        External Link
                      </a>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* MENTORSHIP INQUIRIES TAB */}
      {activeTab === 'requests' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {myRequests.length === 0 ? (
            <div className="hive-card" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
              No mentorship inquiries found.
            </div>
          ) : (
            myRequests.map((req) => (
              <div key={req._id} className="hive-card" style={{ padding: '16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <div>
                    <span style={{ fontSize: '0.85rem', fontWeight: '700', color: 'var(--text-primary)' }}>
                      {user?.role === 'alumni' ? `From: ${req.student?.fullName}` : `Mentor: ${req.alumni?.fullName}`}
                    </span>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block' }}>Topic: {req.topic}</span>
                  </div>
                  <span className={req.status === 'accepted' ? 'badge-emerald' : req.status === 'rejected' || req.status === 'declined' ? 'badge-neutral' : 'badge-amber'}>
                    {req.status?.toUpperCase()}
                  </span>
                </div>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', background: 'var(--bg-canvas)', padding: '10px', borderRadius: '6px' }}>
                  "{req.message}"
                </p>
                {req.responseNote && (
                  <p style={{ fontSize: '0.78rem', color: 'var(--text-primary)', marginTop: '6px' }}>
                    <strong>Note:</strong> {req.responseNote}
                  </p>
                )}
                {user?.role === 'alumni' && req.status === 'pending' && (
                  <div style={{ display: 'flex', gap: '8px', marginTop: '10px', justifyContent: 'flex-end' }}>
                    <button onClick={() => setRespondingReq(req)} className="btn-primary" style={{ padding: '4px 10px', fontSize: '0.78rem' }}>
                      Respond
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* MY APPLICATIONS TAB */}
      {activeTab === 'my-applications' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {myApplications.length === 0 ? (
            <div className="hive-card" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
              You have not applied for any opportunities yet.
            </div>
          ) : (
            myApplications.map((app) => (
              <div key={app._id} className="hive-card" style={{ padding: '16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <div>
                    <h4 style={{ fontSize: '0.92rem', fontWeight: '700', color: 'var(--text-primary)' }}>
                      {app.opportunity?.title || 'Opportunity'}
                    </h4>
                    <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      {app.opportunity?.company} • Applied on {new Date(app.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <span className={
                    app.status === 'accepted' ? 'badge-emerald' :
                    app.status === 'rejected' ? 'badge-neutral' :
                    app.status === 'shortlisted' ? 'badge-royal' : 'badge-amber'
                  }>
                    {app.status?.toUpperCase()}
                  </span>
                </div>
                {app.notes && (
                  <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', background: 'var(--bg-canvas)', padding: '8px', borderRadius: '4px', marginTop: '6px' }}>
                    <strong>Recruiter Note:</strong> {app.notes}
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* REQUEST GUIDANCE MODAL */}
      {selectedMentor && (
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
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-medium)',
            borderRadius: '12px',
            maxWidth: '400px',
            width: '100%',
            padding: '24px',
            position: 'relative'
          }}>
            <button onClick={() => setSelectedMentor(null)} style={{ position: 'absolute', top: '14px', right: '14px', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
              <X size={18} />
            </button>

            <h3 className="heading-font" style={{ fontSize: '1.1rem', fontWeight: '700', color: 'var(--text-primary)', marginBottom: '4px' }}>
              Request Mentorship
            </h3>
            <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '14px' }}>
              Send a guidance request to {selectedMentor.fullName} ({selectedMentor.professional?.company || 'Alumni'}).
            </p>

            {modalError && <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '8px' }}>{modalError}</div>}

            <form onSubmit={handleSendMentorshipRequest} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block', marginBottom: '2px' }}>Guidance Topic *</label>
                <select value={guidanceTopic} onChange={(e) => setGuidanceTopic(e.target.value)} className="hive-input">
                  <option value="Career Guidance">Career Guidance</option>
                  <option value="Resume / Portfolio Review">Resume & Portfolio Review</option>
                  <option value="Mock Interview & Prep">Mock Interview & Prep</option>
                  <option value="Project Architecture">Project Architecture</option>
                  <option value="Referral / Opportunity">Referral / Opportunity</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block', marginBottom: '2px' }}>Message to Mentor *</label>
                <textarea
                  value={guidanceMessage}
                  onChange={(e) => setGuidanceMessage(e.target.value)}
                  placeholder="Introduce yourself, your department, and what guidance you are seeking..."
                  className="hive-input"
                  rows={3}
                  required
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
                <button type="button" onClick={() => setSelectedMentor(null)} className="btn-secondary" style={{ padding: '6px 12px', fontSize: '0.8rem' }}>
                  Cancel
                </button>
                <button type="submit" disabled={modalLoading} className="btn-primary" style={{ padding: '6px 14px', fontSize: '0.8rem' }}>
                  {modalLoading ? 'Sending...' : 'Send Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* APPLY FOR OPPORTUNITY MODAL */}
      {applyingOpp && (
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
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-medium)',
            borderRadius: '12px',
            maxWidth: '420px',
            width: '100%',
            padding: '24px',
            position: 'relative'
          }}>
            <button onClick={() => setApplyingOpp(null)} style={{ position: 'absolute', top: '14px', right: '14px', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
              <X size={18} />
            </button>

            <h3 className="heading-font" style={{ fontSize: '1.1rem', fontWeight: '700', color: 'var(--text-primary)', marginBottom: '4px' }}>
              Apply for {applyingOpp.title}
            </h3>
            <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '14px' }}>
              Submit your application directly to {applyingOpp.company}.
            </p>

            <form onSubmit={handleApplyOpportunity} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <input type="text" value={resumeUrl} onChange={(e) => setResumeUrl(e.target.value)} placeholder="Resume Link (Google Drive / LinkedIn / Portfolio)" className="hive-input" />
              <textarea value={coverLetter} onChange={(e) => setCoverLetter(e.target.value)} placeholder="Cover letter or note to recruiter..." className="hive-input" rows={3} />

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
                <button type="button" onClick={() => setApplyingOpp(null)} className="btn-secondary" style={{ padding: '6px 12px', fontSize: '0.8rem' }}>
                  Cancel
                </button>
                <button type="submit" disabled={modalLoading} className="btn-primary" style={{ padding: '6px 14px', fontSize: '0.8rem' }}>
                  {modalLoading ? 'Submitting...' : 'Submit Application'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* POST OPPORTUNITY MODAL */}
      {showPostOpportunityModal && (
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
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-medium)',
            borderRadius: '12px',
            maxWidth: '420px',
            width: '100%',
            padding: '24px',
            position: 'relative'
          }}>
            <button onClick={() => setShowPostOpportunityModal(false)} style={{ position: 'absolute', top: '14px', right: '14px', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
              <X size={18} />
            </button>

            <h3 className="heading-font" style={{ fontSize: '1.1rem', fontWeight: '700', color: 'var(--text-primary)', marginBottom: '14px' }}>
              Post Career Opportunity
            </h3>

            <form onSubmit={handlePostOpportunity} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <input type="text" value={oppTitle} onChange={(e) => setOppTitle(e.target.value)} placeholder="Position Title *" className="hive-input" required />
              <input type="text" value={oppCompany} onChange={(e) => setOppCompany(e.target.value)} placeholder="Company Name *" className="hive-input" required />
              <div style={{ display: 'flex', gap: '8px' }}>
                <select value={oppType} onChange={(e) => setOppType(e.target.value)} className="hive-input">
                  <option value="referral">Referral</option>
                  <option value="internship">Internship</option>
                  <option value="full_time">Full Time</option>
                  <option value="mentorship_cohort">Mentorship Cohort</option>
                </select>
                <select value={oppWorkMode} onChange={(e) => setOppWorkMode(e.target.value)} className="hive-input">
                  <option value="hybrid">Hybrid</option>
                  <option value="remote">Remote</option>
                  <option value="on_site">On Site</option>
                </select>
              </div>
              <textarea value={oppDesc} onChange={(e) => setOppDesc(e.target.value)} placeholder="Job / Referral Description *" className="hive-input" rows={3} required />
              <input type="text" value={oppApplyLink} onChange={(e) => setOppApplyLink(e.target.value)} placeholder="Apply Link or Contact Email *" className="hive-input" required />

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
                <button type="button" onClick={() => setShowPostOpportunityModal(false)} className="btn-secondary" style={{ padding: '6px 12px', fontSize: '0.8rem' }}>
                  Cancel
                </button>
                <button type="submit" disabled={modalLoading} className="btn-primary" style={{ padding: '6px 14px', fontSize: '0.8rem' }}>
                  {modalLoading ? 'Posting...' : 'Publish Opportunity'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RESPOND TO REQUEST MODAL FOR ALUMNI */}
      {respondingReq && (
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
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-medium)',
            borderRadius: '12px',
            maxWidth: '380px',
            width: '100%',
            padding: '20px',
            position: 'relative'
          }}>
            <button onClick={() => setRespondingReq(null)} style={{ position: 'absolute', top: '12px', right: '12px', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
              <X size={18} />
            </button>
            <h3 className="heading-font" style={{ fontSize: '1rem', fontWeight: '700', color: 'var(--text-primary)', marginBottom: '10px' }}>
              Respond to Mentorship Request
            </h3>
            <form onSubmit={handleUpdateStatus} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <select value={responseAction} onChange={(e) => setResponseAction(e.target.value)} className="hive-input">
                <option value="accepted">Accept Request</option>
                <option value="rejected">Decline Request</option>
              </select>
              <textarea value={responseNote} onChange={(e) => setResponseNote(e.target.value)} placeholder="Add a note to student (e.g. meeting preference)..." className="hive-input" rows={2} />
              <button type="submit" disabled={modalLoading} className="btn-primary" style={{ padding: '7px' }}>
                Save Response
              </button>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};

export default AlumniConnectPage;
