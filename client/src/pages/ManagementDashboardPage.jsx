import React, { useState, useEffect } from 'react';
import API from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  Building,
  Users,
  ShieldCheck,
  Plus,
  Briefcase,
  Layers,
  CheckCircle2,
  AlertCircle,
  FileText,
  Clock,
  Archive,
  RefreshCw,
  UserCheck,
  UserX,
  Search,
  X
} from 'lucide-react';

const ManagementDashboardPage = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'orgs' | 'staff' | 'audit'
  const [stats, setStats] = useState(null);
  const [organizations, setOrganizations] = useState([]);
  const [eligibleStaff, setEligibleStaff] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [orgTypeFilter, setOrgTypeFilter] = useState('all');
  const [orgSearch, setOrgSearch] = useState('');

  // Modals
  const [showDeptModal, setShowDeptModal] = useState(false);
  const [showClubModal, setShowClubModal] = useState(false);
  const [showAssignAdminModal, setShowAssignAdminModal] = useState(false);
  const [selectedOrgForAdmin, setSelectedOrgForAdmin] = useState(null);
  const [selectedStaffId, setSelectedStaffId] = useState('');

  // Form states
  const [deptName, setDeptName] = useState('');
  const [deptCode, setDeptCode] = useState('');
  const [deptDesc, setDeptDesc] = useState('');
  const [deptHodId, setDeptHodId] = useState('');

  const [clubName, setClubName] = useState('');
  const [clubCode, setClubCode] = useState('');
  const [clubDesc, setClubDesc] = useState('');
  const [clubLeadId, setClubLeadId] = useState('');

  const [feedback, setFeedback] = useState({ message: '', isError: false });

  const showMsg = (msg, isErr = false) => {
    setFeedback({ message: msg, isError: isErr });
    setTimeout(() => setFeedback({ message: '', isError: false }), 4000);
  };

  const fetchData = async () => {
    try {
      setLoading(true);
      const [overviewRes, orgsRes, staffRes] = await Promise.all([
        API.get('/management/overview').catch(() => ({ data: { success: false } })),
        API.get('/management/organizations').catch(() => ({ data: { success: false } })),
        API.get('/management/staff').catch(() => ({ data: { success: false } }))
      ]);

      if (overviewRes.data?.success) {
        setStats(overviewRes.data.stats);
      }
      if (orgsRes.data?.success) {
        setOrganizations(orgsRes.data.organizations || []);
      }
      if (staffRes.data?.success) {
        setEligibleStaff(staffRes.data.staff || []);
      }
    } catch (err) {
      console.error('Error fetching management dashboard:', err);
      showMsg(err.response?.data?.message || 'Error loading management dashboard.', true);
    } finally {
      setLoading(false);
    }
  };

  const fetchAuditLogs = async () => {
    try {
      const res = await API.get('/management/audit-logs');
      if (res.data?.success) {
        setAuditLogs(res.data.logs || []);
      }
    } catch (err) {
      console.error('Error fetching audit logs:', err);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    if (activeTab === 'audit') {
      fetchAuditLogs();
    }
  }, [activeTab]);

  const handleCreateDepartment = async (e) => {
    e.preventDefault();
    try {
      const res = await API.post('/management/departments', {
        name: deptName,
        code: deptCode,
        description: deptDesc,
        hodId: deptHodId || undefined
      });

      if (res.data?.success) {
        showMsg(res.data.message || 'Department created successfully!');
        setDeptName('');
        setDeptCode('');
        setDeptDesc('');
        setDeptHodId('');
        setShowDeptModal(false);
        fetchData();
      }
    } catch (err) {
      showMsg(err.response?.data?.message || 'Failed to create department.', true);
    }
  };

  const handleCreateClub = async (e) => {
    e.preventDefault();
    try {
      const res = await API.post('/management/clubs', {
        name: clubName,
        code: clubCode,
        description: clubDesc,
        leadId: clubLeadId || undefined
      });

      if (res.data?.success) {
        showMsg(res.data.message || 'Institutional Club created successfully!');
        setClubName('');
        setClubCode('');
        setClubDesc('');
        setClubLeadId('');
        setShowClubModal(false);
        fetchData();
      }
    } catch (err) {
      showMsg(err.response?.data?.message || 'Failed to create club.', true);
    }
  };

  const handleToggleOrgStatus = async (orgId, currentStatus) => {
    try {
      const newStatus = currentStatus === 'active' ? 'archived' : 'active';
      const res = await API.put(`/management/organizations/${orgId}/status`, { status: newStatus });
      if (res.data?.success) {
        showMsg(`Organization marked as ${newStatus}.`);
        setOrganizations(prev => prev.map(o => o._id === orgId ? { ...o, status: newStatus } : o));
      }
    } catch (err) {
      showMsg(err.response?.data?.message || 'Failed to update organization status.', true);
    }
  };

  const handleAssignAdmin = async (e) => {
    e.preventDefault();
    if (!selectedOrgForAdmin || !selectedStaffId) return;

    try {
      const res = await API.post(`/management/organizations/${selectedOrgForAdmin._id}/admins`, {
        userId: selectedStaffId
      });
      if (res.data?.success) {
        showMsg(res.data.message || 'Organization Administrator assigned successfully.');
        setShowAssignAdminModal(false);
        setSelectedStaffId('');
        setSelectedOrgForAdmin(null);
        fetchData();
      }
    } catch (err) {
      showMsg(err.response?.data?.message || 'Failed to assign administrator.', true);
    }
  };

  const filteredOrgs = organizations.filter(o => {
    const matchesType = orgTypeFilter === 'all' || o.type === orgTypeFilter;
    const matchesSearch = !orgSearch || o.name.toLowerCase().includes(orgSearch.toLowerCase()) || (o.code && o.code.toLowerCase().includes(orgSearch.toLowerCase()));
    return matchesType && matchesSearch;
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      
      {/* HEADER CARD */}
      <div className="hive-card" style={{ padding: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
            <Building size={24} color="var(--text-primary, #ffffff)" />
            <h1 className="heading-font" style={{ fontSize: '1.4rem', fontWeight: '800', color: 'var(--text-primary, #ffffff)', margin: 0 }}>
              Institutional Management Portal
            </h1>
          </div>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-muted, #a1a1aa)', margin: 0 }}>
            Central administration for PSG College of Arts and Science. Manage departments, institutional clubs, and scoped staff administrators.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px' }}>
          <button onClick={() => setShowDeptModal(true)} className="btn-primary" style={{ gap: '8px', fontSize: '0.82rem', padding: '8px 14px' }}>
            <Plus size={15} />
            <span>Create Department</span>
          </button>
          <button onClick={() => setShowClubModal(true)} className="btn-secondary" style={{ gap: '8px', fontSize: '0.82rem', padding: '8px 14px' }}>
            <Plus size={15} />
            <span>Create Club</span>
          </button>
        </div>
      </div>

      {/* FEEDBACK BANNER */}
      {feedback.message && (
        <div style={{
          padding: '12px 16px',
          borderRadius: '8px',
          background: feedback.isError ? 'rgba(239, 68, 68, 0.1)' : 'rgba(34, 197, 94, 0.1)',
          border: `1px solid ${feedback.isError ? '#ef4444' : '#22c55e'}`,
          color: feedback.isError ? '#ef4444' : '#22c55e',
          fontSize: '0.85rem',
          display: 'flex',
          alignItems: 'center',
          gap: '8px'
        }}>
          {feedback.isError ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* TAB NAVIGATION */}
      <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid var(--border-subtle, #27272a)', paddingBottom: '8px', overflowX: 'auto' }}>
        {[
          { id: 'overview', label: 'Overview', icon: Layers },
          { id: 'orgs', label: 'Organizations', icon: Building },
          { id: 'staff', label: 'Staff Administration', icon: UserCheck },
          { id: 'audit', label: 'Audit Logs', icon: FileText }
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 16px',
                borderRadius: '8px',
                background: isActive ? 'var(--bg-surface-hover, #27272a)' : 'transparent',
                color: isActive ? 'var(--text-primary, #ffffff)' : 'var(--text-muted, #a1a1aa)',
                fontWeight: isActive ? '700' : '500',
                fontSize: '0.85rem',
                border: 'none',
                cursor: 'pointer',
                whiteSpace: 'nowrap'
              }}
            >
              <Icon size={16} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted, #a1a1aa)' }}>
              Loading institutional metrics...
            </div>
          ) : stats && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px' }}>
              <div className="hive-card" style={{ padding: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
                  <Users size={18} color="var(--primary-color, #f59e0b)" />
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-muted, #a1a1aa)' }}>Total Users</span>
                </div>
                <span style={{ fontSize: '1.8rem', fontWeight: '800', color: 'var(--text-primary, #ffffff)' }}>
                  {stats.totalUsers?.toLocaleString() || 0}
                </span>
              </div>

              <div className="hive-card" style={{ padding: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
                  <Building size={18} color="#3b82f6" />
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-muted, #a1a1aa)' }}>Departments</span>
                </div>
                <span style={{ fontSize: '1.8rem', fontWeight: '800', color: 'var(--text-primary, #ffffff)' }}>
                  {stats.totalDepartments || 0}
                </span>
              </div>

              <div className="hive-card" style={{ padding: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
                  <Briefcase size={18} color="#10b981" />
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-muted, #a1a1aa)' }}>Institutional Clubs</span>
                </div>
                <span style={{ fontSize: '1.8rem', fontWeight: '800', color: 'var(--text-primary, #ffffff)' }}>
                  {stats.totalClubs || 0}
                </span>
              </div>

              <div className="hive-card" style={{ padding: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
                  <Layers size={18} color="#8b5cf6" />
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-muted, #a1a1aa)' }}>Total Organizations</span>
                </div>
                <span style={{ fontSize: '1.8rem', fontWeight: '800', color: 'var(--text-primary, #ffffff)' }}>
                  {stats.totalOrganizations || 0}
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ORGANIZATIONS */}
      {activeTab === 'orgs' && (
        <div className="hive-card" style={{ padding: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
            <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flex: 1, minWidth: '240px' }}>
              <div style={{ position: 'relative', width: '100%', maxWidth: '320px' }}>
                <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted, #a1a1aa)' }} />
                <input
                  type="text"
                  placeholder="Search organizations..."
                  value={orgSearch}
                  onChange={(e) => setOrgSearch(e.target.value)}
                  className="hive-input"
                  style={{ paddingLeft: '32px', fontSize: '0.82rem' }}
                />
              </div>

              <select
                value={orgTypeFilter}
                onChange={(e) => setOrgTypeFilter(e.target.value)}
                className="hive-input"
                style={{ width: 'auto', fontSize: '0.82rem', padding: '6px 10px' }}
              >
                <option value="all">All Types</option>
                <option value="department">Departments</option>
                <option value="club">Clubs</option>
                <option value="institutional">Institutional</option>
                <option value="management">Management</option>
              </select>
            </div>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.82rem' }}>
              <thead>
                <tr style={{ background: 'var(--bg-surface-secondary, #27272a)', borderBottom: '1px solid var(--border-subtle, #3f3f46)', color: 'var(--text-muted, #a1a1aa)' }}>
                  <th style={{ padding: '10px 14px' }}>Organization</th>
                  <th style={{ padding: '10px 14px' }}>Code</th>
                  <th style={{ padding: '10px 14px' }}>Type</th>
                  <th style={{ padding: '10px 14px' }}>Head / Lead</th>
                  <th style={{ padding: '10px 14px' }}>Members</th>
                  <th style={{ padding: '10px 14px' }}>Status</th>
                  <th style={{ padding: '10px 14px', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredOrgs.map(org => (
                  <tr key={org._id} style={{ borderBottom: '1px solid var(--border-subtle, #27272a)' }}>
                    <td style={{ padding: '10px 14px', fontWeight: '600', color: 'var(--text-primary, #ffffff)' }}>
                      {org.name}
                    </td>
                    <td style={{ padding: '10px 14px', color: 'var(--text-muted, #a1a1aa)' }}>
                      <span style={{ padding: '2px 6px', borderRadius: '4px', background: 'rgba(255, 255, 255, 0.05)', fontFamily: 'monospace', fontSize: '0.75rem' }}>
                        {org.code}
                      </span>
                    </td>
                    <td style={{ padding: '10px 14px', textTransform: 'capitalize', color: 'var(--text-secondary, #d4d4d8)' }}>
                      {org.type}
                    </td>
                    <td style={{ padding: '10px 14px', color: 'var(--text-secondary, #d4d4d8)' }}>
                      {org.headOfOrganization?.fullName || '—'}
                    </td>
                    <td style={{ padding: '10px 14px', color: 'var(--text-muted, #a1a1aa)' }}>
                      {org.membersCount || 0}
                    </td>
                    <td style={{ padding: '10px 14px' }}>
                      <span style={{
                        padding: '2px 8px',
                        borderRadius: '12px',
                        fontSize: '0.72rem',
                        fontWeight: '600',
                        background: org.status === 'active' ? 'rgba(34, 197, 94, 0.1)' : 'rgba(239, 68, 68, 0.1)',
                        color: org.status === 'active' ? '#22c55e' : '#ef4444'
                      }}>
                        {org.status}
                      </span>
                    </td>
                    <td style={{ padding: '10px 14px', textAlign: 'right' }}>
                      <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
                        <button
                          onClick={() => {
                            setSelectedOrgForAdmin(org);
                            setShowAssignAdminModal(true);
                          }}
                          className="btn-ghost"
                          style={{ fontSize: '0.75rem', padding: '4px 8px' }}
                        >
                          Assign Admin
                        </button>
                        <button
                          onClick={() => handleToggleOrgStatus(org._id, org.status)}
                          className="btn-ghost"
                          style={{
                            fontSize: '0.75rem',
                            padding: '4px 8px',
                            color: org.status === 'active' ? '#ef4444' : '#22c55e'
                          }}
                        >
                          {org.status === 'active' ? 'Archive' : 'Activate'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: STAFF ADMINISTRATION */}
      {activeTab === 'staff' && (
        <div className="hive-card" style={{ padding: '20px' }}>
          <h2 className="heading-font" style={{ fontSize: '1rem', fontWeight: '700', color: 'var(--text-primary, #ffffff)', marginBottom: '14px' }}>
            Eligible Staff & Faculty Members ({eligibleStaff.length})
          </h2>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem', textAlign: 'left' }}>
              <thead>
                <tr style={{ background: 'var(--bg-surface-secondary, #27272a)', borderBottom: '1px solid var(--border-subtle, #3f3f46)', color: 'var(--text-muted, #a1a1aa)' }}>
                  <th style={{ padding: '10px 14px' }}>Staff Member</th>
                  <th style={{ padding: '10px 14px' }}>Department</th>
                  <th style={{ padding: '10px 14px' }}>Role</th>
                  <th style={{ padding: '10px 14px', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {eligibleStaff.map(s => (
                  <tr key={s._id} style={{ borderBottom: '1px solid var(--border-subtle, #27272a)' }}>
                    <td style={{ padding: '10px 14px' }}>
                      <span style={{ fontWeight: '600', color: 'var(--text-primary, #ffffff)', display: 'block' }}>{s.fullName}</span>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted, #a1a1aa)' }}>{s.email}</span>
                    </td>
                    <td style={{ padding: '10px 14px', color: 'var(--text-secondary, #d4d4d8)' }}>
                      {s.department || 'PSGCAS'}
                    </td>
                    <td style={{ padding: '10px 14px', textTransform: 'capitalize', color: 'var(--text-secondary, #d4d4d8)' }}>
                      {s.role}
                    </td>
                    <td style={{ padding: '10px 14px', textAlign: 'right' }}>
                      <button
                        onClick={() => {
                          setSelectedStaffId(s._id);
                          setShowAssignAdminModal(true);
                        }}
                        className="btn-primary"
                        style={{ fontSize: '0.75rem', padding: '4px 10px' }}
                      >
                        Assign as Org Admin
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: AUDIT LOGS */}
      {activeTab === 'audit' && (
        <div className="hive-card" style={{ padding: '20px' }}>
          <h2 className="heading-font" style={{ fontSize: '1rem', fontWeight: '700', color: 'var(--text-primary, #ffffff)', marginBottom: '14px' }}>
            Institutional Audit Trail
          </h2>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem', textAlign: 'left' }}>
              <thead>
                <tr style={{ background: 'var(--bg-surface-secondary, #27272a)', borderBottom: '1px solid var(--border-subtle, #3f3f46)', color: 'var(--text-muted, #a1a1aa)' }}>
                  <th style={{ padding: '10px 14px' }}>Timestamp</th>
                  <th style={{ padding: '10px 14px' }}>Action</th>
                  <th style={{ padding: '10px 14px' }}>Actor</th>
                  <th style={{ padding: '10px 14px' }}>Organization</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.map(log => (
                  <tr key={log._id} style={{ borderBottom: '1px solid var(--border-subtle, #27272a)' }}>
                    <td style={{ padding: '10px 14px', color: 'var(--text-muted, #a1a1aa)' }}>
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td style={{ padding: '10px 14px' }}>
                      <span style={{
                        padding: '2px 6px',
                        borderRadius: '4px',
                        fontSize: '0.72rem',
                        fontFamily: 'monospace',
                        background: 'rgba(245, 158, 11, 0.1)',
                        color: 'var(--primary-color, #f59e0b)'
                      }}>
                        {log.action}
                      </span>
                    </td>
                    <td style={{ padding: '10px 14px', color: 'var(--text-primary, #ffffff)' }}>
                      {log.actor ? log.actor.fullName : 'System'}
                    </td>
                    <td style={{ padding: '10px 14px', color: 'var(--text-secondary, #d4d4d8)' }}>
                      {log.organization ? log.organization.name : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CREATE DEPARTMENT MODAL */}
      {showDeptModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.7)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '16px'
        }}>
          <div className="hive-card" style={{ width: '100%', maxWidth: '480px', padding: '24px', background: '#18181b' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: '700', color: '#ffffff', margin: 0 }}>Create Institutional Department</h3>
              <button onClick={() => setShowDeptModal(false)} style={{ background: 'none', border: 'none', color: '#a1a1aa', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleCreateDepartment} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label style={{ fontSize: '0.75rem', color: '#a1a1aa', display: 'block', marginBottom: '4px' }}>Department Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Department of Biotechnology"
                  value={deptName}
                  onChange={(e) => setDeptName(e.target.value)}
                  className="hive-input"
                />
              </div>

              <div>
                <label style={{ fontSize: '0.75rem', color: '#a1a1aa', display: 'block', marginBottom: '4px' }}>Department Code *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. BIOTECH"
                  value={deptCode}
                  onChange={(e) => setDeptCode(e.target.value)}
                  className="hive-input"
                />
              </div>

              <div>
                <label style={{ fontSize: '0.75rem', color: '#a1a1aa', display: 'block', marginBottom: '4px' }}>Description</label>
                <textarea
                  rows={3}
                  placeholder="Brief description..."
                  value={deptDesc}
                  onChange={(e) => setDeptDesc(e.target.value)}
                  className="hive-input"
                />
              </div>

              <div>
                <label style={{ fontSize: '0.75rem', color: '#a1a1aa', display: 'block', marginBottom: '4px' }}>Head of Department / Staff Lead</label>
                <select
                  value={deptHodId}
                  onChange={(e) => setDeptHodId(e.target.value)}
                  className="hive-input"
                >
                  <option value="">Select Staff / Faculty Member...</option>
                  {eligibleStaff.map(s => (
                    <option key={s._id} value={s._id}>{s.fullName} ({s.department || s.role})</option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '12px' }}>
                <button type="button" onClick={() => setShowDeptModal(false)} className="btn-secondary">Cancel</button>
                <button type="submit" className="btn-primary">Create Department</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CREATE CLUB MODAL */}
      {showClubModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.7)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '16px'
        }}>
          <div className="hive-card" style={{ width: '100%', maxWidth: '480px', padding: '24px', background: '#18181b' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: '700', color: '#ffffff', margin: 0 }}>Create Institutional Club</h3>
              <button onClick={() => setShowClubModal(false)} style={{ background: 'none', border: 'none', color: '#a1a1aa', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleCreateClub} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label style={{ fontSize: '0.75rem', color: '#a1a1aa', display: 'block', marginBottom: '4px' }}>Club Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Robotics & AI Club"
                  value={clubName}
                  onChange={(e) => setClubName(e.target.value)}
                  className="hive-input"
                />
              </div>

              <div>
                <label style={{ fontSize: '0.75rem', color: '#a1a1aa', display: 'block', marginBottom: '4px' }}>Club Code (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. ROBOTICS"
                  value={clubCode}
                  onChange={(e) => setClubCode(e.target.value)}
                  className="hive-input"
                />
              </div>

              <div>
                <label style={{ fontSize: '0.75rem', color: '#a1a1aa', display: 'block', marginBottom: '4px' }}>Description</label>
                <textarea
                  rows={3}
                  placeholder="Brief description..."
                  value={clubDesc}
                  onChange={(e) => setClubDesc(e.target.value)}
                  className="hive-input"
                />
              </div>

              <div>
                <label style={{ fontSize: '0.75rem', color: '#a1a1aa', display: 'block', marginBottom: '4px' }}>Staff Advisor / Club Lead</label>
                <select
                  value={clubLeadId}
                  onChange={(e) => setClubLeadId(e.target.value)}
                  className="hive-input"
                >
                  <option value="">Select Staff / Faculty Member...</option>
                  {eligibleStaff.map(s => (
                    <option key={s._id} value={s._id}>{s.fullName} ({s.department || s.role})</option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '12px' }}>
                <button type="button" onClick={() => setShowClubModal(false)} className="btn-secondary">Cancel</button>
                <button type="submit" className="btn-primary">Create Club</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ASSIGN ORG ADMIN MODAL */}
      {showAssignAdminModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.7)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '16px'
        }}>
          <div className="hive-card" style={{ width: '100%', maxWidth: '480px', padding: '24px', background: '#18181b' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: '700', color: '#ffffff', margin: 0 }}>Assign Organization Administrator</h3>
              <button onClick={() => setShowAssignAdminModal(false)} style={{ background: 'none', border: 'none', color: '#a1a1aa', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleAssignAdmin} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label style={{ fontSize: '0.75rem', color: '#a1a1aa', display: 'block', marginBottom: '4px' }}>Organization *</label>
                <select
                  value={selectedOrgForAdmin?._id || ''}
                  onChange={(e) => {
                    const found = organizations.find(o => o._id === e.target.value);
                    setSelectedOrgForAdmin(found || null);
                  }}
                  className="hive-input"
                  required
                >
                  <option value="">Select Organization...</option>
                  {organizations.map(o => (
                    <option key={o._id} value={o._id}>{o.name} [{o.code}]</option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ fontSize: '0.75rem', color: '#a1a1aa', display: 'block', marginBottom: '4px' }}>Staff Member *</label>
                <select
                  value={selectedStaffId}
                  onChange={(e) => setSelectedStaffId(e.target.value)}
                  className="hive-input"
                  required
                >
                  <option value="">Select Staff / Faculty Member...</option>
                  {eligibleStaff.map(s => (
                    <option key={s._id} value={s._id}>{s.fullName} ({s.email})</option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '12px' }}>
                <button type="button" onClick={() => setShowAssignAdminModal(false)} className="btn-secondary">Cancel</button>
                <button type="submit" className="btn-primary">Appoint Admin</button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};

export default ManagementDashboardPage;
