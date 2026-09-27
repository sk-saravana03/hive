import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import {
  ShieldCheck,
  Users,
  Building,
  Flag,
  CheckCircle,
  XCircle,
  Trash2,
  Plus,
  RefreshCw,
  Search,
  ChevronRight,
  FileText,
  Eye,
  AlertTriangle,
  X
} from 'lucide-react';

const AdminPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'users' | 'orgs' | 'reports' | 'audit'
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  // User Management state
  const [usersList, setUsersList] = useState([]);
  const [usersTotal, setUsersTotal] = useState(0);
  const [userRoleFilter, setUserRoleFilter] = useState('all');
  const [userStatusFilter, setUserStatusFilter] = useState('all');
  const [userSearch, setUserSearch] = useState('');
  const [usersLoading, setUsersLoading] = useState(false);
  const [inspectUser, setInspectUser] = useState(null);
  const [inspectLoading, setInspectLoading] = useState(false);

  // Organization Provisioning state
  const [orgsList, setOrgsList] = useState([]);
  const [showCreateOrg, setShowCreateOrg] = useState(false);
  const [orgForm, setOrgForm] = useState({
    name: '',
    code: '',
    type: 'department',
    department: '',
    description: ''
  });
  const [orgCreating, setOrgCreating] = useState(false);

  // Reports state
  const [reportsList, setReportsList] = useState([]);
  const [reportFilter, setReportFilter] = useState('pending');
  const [reportsLoading, setReportsLoading] = useState(false);

  // Audit Logs state
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditLoading, setAuditLoading] = useState(false);

  // Toast
  const [toastMsg, setToastMsg] = useState('');

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3500);
  };

  // Fetch Dashboard Stats
  const fetchDashboardStats = async () => {
    try {
      setLoading(true);
      const res = await API.get('/admin/dashboard');
      if (res.data.success) {
        setStats(res.data.stats);
      }
    } catch (err) {
      console.error('Error fetching admin dashboard stats:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardStats();
  }, []);

  // Fetch Users List
  const fetchUsers = async () => {
    try {
      setUsersLoading(true);
      const params = new URLSearchParams();
      if (userRoleFilter !== 'all') params.append('role', userRoleFilter);
      if (userStatusFilter !== 'all') params.append('status', userStatusFilter);
      if (userSearch) params.append('search', userSearch);

      const res = await API.get(`/admin/users?${params.toString()}`);
      if (res.data.success) {
        setUsersList(res.data.users);
        setUsersTotal(res.data.total);
      }
    } catch (err) {
      console.error('Error fetching users list:', err);
    } finally {
      setUsersLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'users') {
      fetchUsers();
    }
  }, [activeTab, userRoleFilter, userStatusFilter, userSearch]);

  // Fetch Organizations List
  const fetchOrganizations = async () => {
    try {
      const res = await API.get('/admin/organizations');
      if (res.data.success) {
        setOrgsList(res.data.organizations);
      }
    } catch (err) {
      console.error('Error fetching organizations:', err);
    }
  };

  useEffect(() => {
    if (activeTab === 'orgs') {
      fetchOrganizations();
    }
  }, [activeTab]);

  // Fetch Reports List
  const fetchReports = async () => {
    try {
      setReportsLoading(true);
      const res = await API.get(`/admin/reports?status=${reportFilter}`);
      if (res.data.success) {
        setReportsList(res.data.reports);
      }
    } catch (err) {
      console.error('Error fetching reports:', err);
    } finally {
      setReportsLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'reports') {
      fetchReports();
    }
  }, [activeTab, reportFilter]);

  // Fetch Audit Logs
  const fetchAuditLogs = async () => {
    try {
      setAuditLoading(true);
      const res = await API.get('/admin/audit-logs');
      if (res.data.success) {
        setAuditLogs(res.data.logs || []);
      }
    } catch (err) {
      console.error('Error fetching audit logs:', err);
    } finally {
      setAuditLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'audit') {
      fetchAuditLogs();
    }
  }, [activeTab]);

  // Handle Role Change
  const handleUpdateRole = async (userId, newRole) => {
    try {
      const res = await API.put(`/admin/users/${userId}/role`, { role: newRole });
      if (res.data.success) {
        setUsersList(prev => prev.map(u => u._id === userId ? { ...u, role: newRole } : u));
        showToast(res.data.message || `Role updated to ${newRole}`);
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to update role');
    }
  };

  // Handle Status Toggle (Activate/Suspend with session revocation)
  const handleToggleStatus = async (userId) => {
    try {
      const res = await API.put(`/admin/users/${userId}/status`);
      if (res.data.success) {
        setUsersList(prev => prev.map(u => u._id === userId ? { ...u, isActive: res.data.isActive } : u));
        showToast(res.data.message);
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to change user status');
    }
  };

  // Handle User Inspection
  const handleInspectUser = async (userId) => {
    try {
      setInspectLoading(true);
      const res = await API.get(`/admin/users/${userId}`);
      if (res.data.success) {
        setInspectUser(res.data);
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to inspect user');
    } finally {
      setInspectLoading(false);
    }
  };

  // Handle Create Organization
  const handleCreateOrg = async (e) => {
    e.preventDefault();
    if (!orgForm.name) {
      showToast('Please provide Organization Name.');
      return;
    }

    try {
      setOrgCreating(true);
      const res = await API.post('/admin/organizations', orgForm);
      if (res.data.success) {
        showToast('Organization provisioned successfully');
        setShowCreateOrg(false);
        setOrgForm({ name: '', code: '', type: 'department', department: '', description: '' });
        fetchOrganizations();
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to provision organization');
    } finally {
      setOrgCreating(false);
    }
  };

  // Handle Report Status Update
  const handleUpdateReport = async (reportId, status, notes = '') => {
    try {
      const res = await API.put(`/admin/reports/${reportId}`, { status, resolutionNotes: notes });
      if (res.data.success) {
        setReportsList(prev => prev.map(r => r._id === reportId ? { ...r, status } : r));
        showToast(`Report updated to ${status}`);
        fetchReports();
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to update report');
    }
  };

  // Handle Delete Reported Content
  const handleDeleteContent = async (reportId) => {
    if (!window.confirm('Are you sure you want to delete this reported content?')) return;
    try {
      const res = await API.delete(`/admin/reports/${reportId}/content`);
      if (res.data.success) {
        setReportsList(prev => prev.map(r => r._id === reportId ? { ...r, status: 'resolved' } : r));
        showToast('Reported content deleted and report resolved');
        fetchReports();
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to delete content');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      
      {/* TOAST BANNER */}
      {toastMsg && (
        <div style={{
          position: 'fixed',
          top: '20px',
          right: '20px',
          zIndex: 9999,
          background: 'var(--bg-surface-elevated, #27272a)',
          border: '1px solid var(--border-medium, #3f3f46)',
          color: 'var(--text-primary, #ffffff)',
          padding: '10px 16px',
          borderRadius: '6px',
          fontSize: '0.85rem',
          boxShadow: 'var(--shadow-md, 0 4px 6px -1px rgba(0,0,0,0.5))'
        }}>
          {toastMsg}
        </div>
      )}

      {/* ADMIN HEADER CARD */}
      <div className="hive-card" style={{ padding: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{
            width: '40px',
            height: '40px',
            borderRadius: '8px',
            background: 'var(--bg-surface-secondary, #27272a)',
            border: '1px solid var(--border-medium, #3f3f46)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}>
            <ShieldCheck size={22} color="var(--text-primary, #ffffff)" />
          </div>
          <div>
            <h1 className="heading-font" style={{ fontSize: '1.25rem', fontWeight: '800', color: 'var(--text-primary, #ffffff)', margin: 0 }}>
              HIVE Administration Console
            </h1>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted, #a1a1aa)' }}>
              System Governance, User Account Management & Content Moderation Portal
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '8px' }}>
          <button onClick={() => navigate('/analytics')} className="btn-secondary" style={{ fontSize: '0.8rem', padding: '6px 12px' }}>
            Analytics Hub
          </button>
          <button onClick={() => navigate('/reports')} className="btn-secondary" style={{ fontSize: '0.8rem', padding: '6px 12px' }}>
            Reports Hub
          </button>
          <button onClick={fetchDashboardStats} className="btn-ghost" style={{ fontSize: '0.8rem', padding: '6px 12px' }}>
            <RefreshCw size={14} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* NAVIGATION TABS */}
      <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid var(--border-subtle, #27272a)', overflowX: 'auto' }}>
        {[
          { id: 'overview', label: 'Platform Metrics', icon: ShieldCheck },
          { id: 'users', label: 'User Directory', icon: Users },
          { id: 'orgs', label: 'Organizations', icon: Building },
          { id: 'reports', label: 'Moderation Queue', icon: Flag },
          { id: 'audit', label: 'System Audit Logs', icon: FileText }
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
                borderRadius: '6px 6px 0 0',
                border: 'none',
                background: isActive ? 'var(--bg-surface-hover, #27272a)' : 'transparent',
                color: isActive ? 'var(--text-primary, #ffffff)' : 'var(--text-muted, #a1a1aa)',
                fontWeight: isActive ? '600' : '400',
                fontSize: '0.85rem',
                cursor: 'pointer',
                whiteSpace: 'nowrap'
              }}
            >
              <Icon size={15} color={isActive ? 'var(--text-primary, #ffffff)' : 'var(--text-muted, #a1a1aa)'} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB CONTENT: OVERVIEW */}
      {activeTab === 'overview' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {loading ? (
            <div style={{ fontSize: '0.85rem', color: 'var(--text-muted, #a1a1aa)', textAlign: 'center', padding: '20px' }}>
              Loading platform metrics...
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px' }}>
              <div className="hive-card" style={{ padding: '16px' }}>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted, #a1a1aa)', fontWeight: '600', textTransform: 'uppercase' }}>Total Users</span>
                <div style={{ fontSize: '1.8rem', fontWeight: '800', color: 'var(--text-primary, #ffffff)', marginTop: '4px' }}>
                  {stats?.totalUsers || 0}
                </div>
                <span style={{ fontSize: '0.72rem', color: '#10b981' }}>{stats?.activeUsers || 0} Active / {stats?.deactivatedUsers || 0} Suspended</span>
              </div>

              <div className="hive-card" style={{ padding: '16px' }}>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted, #a1a1aa)', fontWeight: '600', textTransform: 'uppercase' }}>Students</span>
                <div style={{ fontSize: '1.8rem', fontWeight: '800', color: 'var(--text-primary, #ffffff)', marginTop: '4px' }}>
                  {stats?.studentCount || 0}
                </div>
              </div>

              <div className="hive-card" style={{ padding: '16px' }}>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted, #a1a1aa)', fontWeight: '600', textTransform: 'uppercase' }}>Faculty & Staff</span>
                <div style={{ fontSize: '1.8rem', fontWeight: '800', color: 'var(--text-primary, #ffffff)', marginTop: '4px' }}>
                  {(stats?.facultyCount || 0) + (stats?.staffCount || 0)}
                </div>
              </div>

              <div className="hive-card" style={{ padding: '16px' }}>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted, #a1a1aa)', fontWeight: '600', textTransform: 'uppercase' }}>Alumni</span>
                <div style={{ fontSize: '1.8rem', fontWeight: '800', color: 'var(--text-primary, #ffffff)', marginTop: '4px' }}>
                  {stats?.alumniCount || 0}
                </div>
              </div>

              <div className="hive-card" style={{ padding: '16px' }}>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted, #a1a1aa)', fontWeight: '600', textTransform: 'uppercase' }}>Organizations</span>
                <div style={{ fontSize: '1.8rem', fontWeight: '800', color: 'var(--text-primary, #ffffff)', marginTop: '4px' }}>
                  {stats?.orgCount || 0}
                </div>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted, #a1a1aa)' }}>{stats?.departmentCount || 0} Departments / {stats?.clubCount || 0} Clubs</span>
              </div>

              <div className="hive-card" style={{ padding: '16px' }}>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted, #a1a1aa)', fontWeight: '600', textTransform: 'uppercase' }}>Pending Reports</span>
                <div style={{ fontSize: '1.8rem', fontWeight: '800', color: (stats?.pendingReportsCount || 0) > 0 ? '#ef4444' : 'var(--text-primary, #ffffff)', marginTop: '4px' }}>
                  {stats?.pendingReportsCount || 0}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB CONTENT: USERS DIRECTORY */}
      {activeTab === 'users' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Filter Bar */}
          <div className="hive-card" style={{ padding: '14px', display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
            <div style={{ flex: 1, minWidth: '200px', position: 'relative' }}>
              <input
                type="text"
                placeholder="Search by name, email, department or roll number..."
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                className="hive-input"
                style={{ fontSize: '0.82rem', paddingLeft: '32px' }}
              />
              <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted, #a1a1aa)' }} />
            </div>

            <select
              value={userRoleFilter}
              onChange={(e) => setUserRoleFilter(e.target.value)}
              className="hive-input"
              style={{ width: 'auto', fontSize: '0.82rem', padding: '6px 10px' }}
            >
              <option value="all">All Roles ({usersTotal})</option>
              <option value="student">Student</option>
              <option value="staff">Staff</option>
              <option value="faculty">Faculty</option>
              <option value="alumni">Alumni</option>
              <option value="admin">Administrator</option>
            </select>

            <select
              value={userStatusFilter}
              onChange={(e) => setUserStatusFilter(e.target.value)}
              className="hive-input"
              style={{ width: 'auto', fontSize: '0.82rem', padding: '6px 10px' }}
            >
              <option value="all">All Statuses</option>
              <option value="active">Active Accounts</option>
              <option value="deactivated">Suspended Accounts</option>
            </select>
          </div>

          {/* Users Table */}
          <div className="hive-card" style={{ padding: 0, overflowX: 'auto' }}>
            {usersLoading ? (
              <div style={{ padding: '24px', textAlign: 'center', fontSize: '0.85rem', color: 'var(--text-muted, #a1a1aa)' }}>
                Loading users directory...
              </div>
            ) : usersList.length === 0 ? (
              <div style={{ padding: '24px', textAlign: 'center', fontSize: '0.85rem', color: 'var(--text-muted, #a1a1aa)' }}>
                No users found matching query.
              </div>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem', textAlign: 'left' }}>
                <thead>
                  <tr style={{ background: 'var(--bg-surface-secondary, #27272a)', borderBottom: '1px solid var(--border-subtle, #3f3f46)', color: 'var(--text-muted, #a1a1aa)' }}>
                    <th style={{ padding: '10px 14px' }}>User</th>
                    <th style={{ padding: '10px 14px' }}>Department</th>
                    <th style={{ padding: '10px 14px' }}>Role</th>
                    <th style={{ padding: '10px 14px' }}>Status</th>
                    <th style={{ padding: '10px 14px', textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {usersList.map((u) => (
                    <tr key={u._id} style={{ borderBottom: '1px solid var(--border-subtle, #27272a)' }}>
                      <td style={{ padding: '10px 14px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <img
                            src={u.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${u.email}`}
                            alt={u.fullName}
                            style={{ width: '32px', height: '32px', borderRadius: '50%', border: '1px solid var(--border-medium, #3f3f46)' }}
                          />
                          <div>
                            <span style={{ fontWeight: '600', color: 'var(--text-primary, #ffffff)', display: 'block' }}>{u.fullName}</span>
                            <span style={{ fontSize: '0.72rem', color: 'var(--text-muted, #a1a1aa)' }}>{u.email}</span>
                          </div>
                        </div>
                      </td>
                      <td style={{ padding: '10px 14px', color: 'var(--text-secondary, #d4d4d8)' }}>
                        {u.department || 'PSGCAS'}
                      </td>
                      <td style={{ padding: '10px 14px' }}>
                        <select
                          value={u.role}
                          onChange={(e) => handleUpdateRole(u._id, e.target.value)}
                          className="hive-input"
                          style={{ fontSize: '0.75rem', padding: '3px 6px', width: 'auto' }}
                        >
                          <option value="student">student</option>
                          <option value="staff">staff</option>
                          <option value="faculty">faculty</option>
                          <option value="alumni">alumni</option>
                          <option value="admin">admin</option>
                        </select>
                      </td>
                      <td style={{ padding: '10px 14px' }}>
                        <span style={{
                          padding: '2px 8px',
                          borderRadius: '12px',
                          fontSize: '0.72rem',
                          fontWeight: '600',
                          background: u.isActive ? 'rgba(34, 197, 94, 0.1)' : 'rgba(239, 68, 68, 0.1)',
                          color: u.isActive ? '#22c55e' : '#ef4444'
                        }}>
                          {u.isActive ? 'Active' : 'Suspended'}
                        </span>
                      </td>
                      <td style={{ padding: '10px 14px', textAlign: 'right' }}>
                        <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
                          <button
                            onClick={() => handleInspectUser(u._id)}
                            className="btn-ghost"
                            style={{ fontSize: '0.75rem', padding: '4px 8px' }}
                          >
                            <Eye size={12} style={{ marginRight: '4px' }} />
                            <span>Inspect</span>
                          </button>
                          <button
                            onClick={() => handleToggleStatus(u._id)}
                            style={{
                              fontSize: '0.75rem',
                              padding: '4px 8px',
                              borderRadius: '4px',
                              border: 'none',
                              cursor: 'pointer',
                              background: u.isActive ? 'rgba(239, 68, 68, 0.1)' : 'rgba(34, 197, 94, 0.1)',
                              color: u.isActive ? '#ef4444' : '#22c55e'
                            }}
                          >
                            {u.isActive ? 'Suspend' : 'Activate'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* TAB CONTENT: ORGANIZATIONS */}
      {activeTab === 'orgs' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 className="heading-font" style={{ fontSize: '1rem', fontWeight: '700', color: 'var(--text-primary, #ffffff)', margin: 0 }}>
              Official Campus Organizations ({orgsList.length})
            </h2>
            <button onClick={() => setShowCreateOrg(!showCreateOrg)} className="btn-primary" style={{ padding: '6px 12px', fontSize: '0.8rem' }}>
              <Plus size={14} />
              <span>Provision Organization</span>
            </button>
          </div>

          {/* Provisioning Form */}
          {showCreateOrg && (
            <form onSubmit={handleCreateOrg} className="hive-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <h3 style={{ fontSize: '0.9rem', fontWeight: '700', color: 'var(--text-primary, #ffffff)', margin: 0 }}>
                Provision Official Organization
              </h3>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
                <div>
                  <label style={{ fontSize: '0.72rem', color: 'var(--text-muted, #a1a1aa)', display: 'block', marginBottom: '2px' }}>Organization Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Department of Computer Science"
                    value={orgForm.name}
                    onChange={(e) => setOrgForm({ ...orgForm, name: e.target.value })}
                    className="hive-input"
                  />
                </div>

                <div>
                  <label style={{ fontSize: '0.72rem', color: 'var(--text-muted, #a1a1aa)', display: 'block', marginBottom: '2px' }}>Organization Code (Optional)</label>
                  <input
                    type="text"
                    placeholder="e.g. CS_DEPT"
                    value={orgForm.code}
                    onChange={(e) => setOrgForm({ ...orgForm, code: e.target.value })}
                    className="hive-input"
                  />
                </div>

                <div>
                  <label style={{ fontSize: '0.72rem', color: 'var(--text-muted, #a1a1aa)', display: 'block', marginBottom: '2px' }}>Organization Type</label>
                  <select
                    value={orgForm.type}
                    onChange={(e) => setOrgForm({ ...orgForm, type: e.target.value })}
                    className="hive-input"
                  >
                    <option value="department">Department</option>
                    <option value="club">Club / Society</option>
                    <option value="institutional">Institutional</option>
                    <option value="management">Management</option>
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: '0.72rem', color: 'var(--text-muted, #a1a1aa)', display: 'block', marginBottom: '2px' }}>Description</label>
                  <input
                    type="text"
                    placeholder="Brief description of organization"
                    value={orgForm.description}
                    onChange={(e) => setOrgForm({ ...orgForm, description: e.target.value })}
                    className="hive-input"
                  />
                </div>
              </div>

              <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '8px' }}>
                <button type="button" onClick={() => setShowCreateOrg(false)} className="btn-secondary" style={{ padding: '6px 12px', fontSize: '0.8rem' }}>
                  Cancel
                </button>
                <button type="submit" disabled={orgCreating} className="btn-primary" style={{ padding: '6px 12px', fontSize: '0.8rem' }}>
                  <span>{orgCreating ? 'Creating...' : 'Provision'}</span>
                </button>
              </div>
            </form>
          )}

          {/* Org Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '14px' }}>
            {orgsList.map((org) => (
              <div key={org._id} className="hive-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <img
                    src={org.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${org.code}`}
                    alt={org.name}
                    style={{ width: '36px', height: '36px', borderRadius: '6px', border: '1px solid var(--border-medium, #3f3f46)' }}
                  />
                  <div>
                    <span style={{ fontWeight: '700', color: 'var(--text-primary, #ffffff)', fontSize: '0.88rem' }}>{org.name}</span>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted, #a1a1aa)', display: 'block' }}>[{org.code}] • {org.type}</span>
                  </div>
                </div>
                <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary, #d4d4d8)', margin: 0 }}>
                  {org.description || 'Institutional organization portal on Hive.'}
                </p>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '4px', fontSize: '0.72rem', color: 'var(--text-muted, #a1a1aa)' }}>
                  <span>Status: <strong style={{ color: org.status === 'active' ? '#22c55e' : '#ef4444' }}>{org.status}</strong></span>
                  <span>Members: {org.membersCount || 0}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB CONTENT: MODERATION REPORTS */}
      {activeTab === 'reports' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="hive-card" style={{ padding: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 className="heading-font" style={{ fontSize: '1rem', fontWeight: '700', color: 'var(--text-primary, #ffffff)', margin: 0 }}>
              Moderation Reports Queue
            </h2>
            <select
              value={reportFilter}
              onChange={(e) => setReportFilter(e.target.value)}
              className="hive-input"
              style={{ width: 'auto', fontSize: '0.82rem', padding: '6px 10px' }}
            >
              <option value="pending">Pending Reports</option>
              <option value="reviewed">Under Review</option>
              <option value="resolved">Resolved</option>
              <option value="dismissed">Dismissed</option>
              <option value="all">All Reports</option>
            </select>
          </div>

          <div className="hive-card" style={{ padding: 0, overflowX: 'auto' }}>
            {reportsLoading ? (
              <div style={{ padding: '24px', textAlign: 'center', fontSize: '0.85rem', color: 'var(--text-muted, #a1a1aa)' }}>
                Loading moderation reports...
              </div>
            ) : reportsList.length === 0 ? (
              <div style={{ padding: '24px', textAlign: 'center', fontSize: '0.85rem', color: 'var(--text-muted, #a1a1aa)' }}>
                No reports found in this queue.
              </div>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem', textAlign: 'left' }}>
                <thead>
                  <tr style={{ background: 'var(--bg-surface-secondary, #27272a)', borderBottom: '1px solid var(--border-subtle, #3f3f46)', color: 'var(--text-muted, #a1a1aa)' }}>
                    <th style={{ padding: '10px 14px' }}>Reporter</th>
                    <th style={{ padding: '10px 14px' }}>Reason</th>
                    <th style={{ padding: '10px 14px' }}>Content Snippet</th>
                    <th style={{ padding: '10px 14px' }}>Status</th>
                    <th style={{ padding: '10px 14px', textAlign: 'right' }}>Moderation Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {reportsList.map((r) => (
                    <tr key={r._id} style={{ borderBottom: '1px solid var(--border-subtle, #27272a)' }}>
                      <td style={{ padding: '10px 14px' }}>
                        <span style={{ fontWeight: '600', color: 'var(--text-primary, #ffffff)' }}>{r.reporter?.fullName || 'Anonymous'}</span>
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted, #a1a1aa)', display: 'block' }}>{r.reporter?.role}</span>
                      </td>
                      <td style={{ padding: '10px 14px', color: '#ef4444', fontWeight: '500' }}>
                        {r.reason}
                      </td>
                      <td style={{ padding: '10px 14px', color: 'var(--text-secondary, #d4d4d8)', maxWidth: '280px' }}>
                        {r.post ? (r.post.content ? r.post.content.slice(0, 80) + '...' : '[Post attachment]') : '[Comment/User report]'}
                      </td>
                      <td style={{ padding: '10px 14px' }}>
                        <span style={{
                          padding: '2px 8px',
                          borderRadius: '12px',
                          fontSize: '0.72rem',
                          fontWeight: '600',
                          background: r.status === 'pending' ? 'rgba(239, 68, 68, 0.1)' : 'rgba(34, 197, 94, 0.1)',
                          color: r.status === 'pending' ? '#ef4444' : '#22c55e'
                        }}>
                          {r.status}
                        </span>
                      </td>
                      <td style={{ padding: '10px 14px', textAlign: 'right' }}>
                        <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
                          <button
                            onClick={() => handleUpdateReport(r._id, 'reviewed')}
                            className="btn-ghost"
                            style={{ fontSize: '0.72rem', padding: '4px 8px' }}
                          >
                            Review
                          </button>
                          <button
                            onClick={() => handleUpdateReport(r._id, 'dismissed', 'Dismissed by admin')}
                            className="btn-ghost"
                            style={{ fontSize: '0.72rem', padding: '4px 8px' }}
                          >
                            Dismiss
                          </button>
                          <button
                            onClick={() => handleDeleteContent(r._id)}
                            style={{
                              fontSize: '0.72rem',
                              padding: '4px 8px',
                              borderRadius: '4px',
                              border: 'none',
                              cursor: 'pointer',
                              background: 'rgba(239, 68, 68, 0.1)',
                              color: '#ef4444'
                            }}
                          >
                            Delete Content
                          </button>
                          <button
                            onClick={() => handleUpdateReport(r._id, 'resolved', 'Resolved by admin')}
                            className="btn-primary"
                            style={{ fontSize: '0.72rem', padding: '4px 8px' }}
                          >
                            Resolve
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* TAB CONTENT: AUDIT LOGS */}
      {activeTab === 'audit' && (
        <div className="hive-card" style={{ padding: '20px' }}>
          <h2 className="heading-font" style={{ fontSize: '1rem', fontWeight: '700', color: 'var(--text-primary, #ffffff)', marginBottom: '14px' }}>
            Platform System-Wide Audit Trail
          </h2>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem', textAlign: 'left' }}>
              <thead>
                <tr style={{ background: 'var(--bg-surface-secondary, #27272a)', borderBottom: '1px solid var(--border-subtle, #3f3f46)', color: 'var(--text-muted, #a1a1aa)' }}>
                  <th style={{ padding: '10px 14px' }}>Timestamp</th>
                  <th style={{ padding: '10px 14px' }}>Action</th>
                  <th style={{ padding: '10px 14px' }}>Actor</th>
                  <th style={{ padding: '10px 14px' }}>Target</th>
                  <th style={{ padding: '10px 14px' }}>Organization</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.map((log) => (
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
                      {log.targetType}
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

      {/* USER INSPECTION MODAL */}
      {inspectUser && (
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
          <div className="hive-card" style={{ width: '100%', maxWidth: '520px', padding: '24px', background: '#18181b' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ fontSize: '1.2rem', fontWeight: '700', color: '#ffffff' }}>Account Security Profile</h3>
              <button onClick={() => setInspectUser(null)} style={{ background: 'none', border: 'none', color: '#a1a1aa', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '0.85rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <img
                  src={inspectUser.user.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${inspectUser.user.email}`}
                  alt=""
                  style={{ width: '48px', height: '48px', borderRadius: '50%' }}
                />
                <div>
                  <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: '700', color: '#ffffff' }}>{inspectUser.user.fullName}</h4>
                  <span style={{ color: 'var(--text-muted, #a1a1aa)' }}>{inspectUser.user.email}</span>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', padding: '12px', background: 'var(--bg-secondary, #27272a)', borderRadius: '8px' }}>
                <div>
                  <span style={{ color: 'var(--text-muted, #a1a1aa)', fontSize: '0.75rem' }}>Role:</span>
                  <div style={{ fontWeight: '600', textTransform: 'capitalize', color: '#ffffff' }}>{inspectUser.user.role}</div>
                </div>
                <div>
                  <span style={{ color: 'var(--text-muted, #a1a1aa)', fontSize: '0.75rem' }}>Department:</span>
                  <div style={{ fontWeight: '600', color: '#ffffff' }}>{inspectUser.user.department || '—'}</div>
                </div>
                <div>
                  <span style={{ color: 'var(--text-muted, #a1a1aa)', fontSize: '0.75rem' }}>Account Status:</span>
                  <div style={{ fontWeight: '600', color: inspectUser.user.isActive ? '#22c55e' : '#ef4444' }}>
                    {inspectUser.user.isActive ? 'Active' : 'Suspended'}
                  </div>
                </div>
                <div>
                  <span style={{ color: 'var(--text-muted, #a1a1aa)', fontSize: '0.75rem' }}>Active Sessions:</span>
                  <div style={{ fontWeight: '600', color: '#ffffff' }}>{inspectUser.user.activeSessionsCount || 0}</div>
                </div>
              </div>

              <div>
                <span style={{ color: 'var(--text-muted, #a1a1aa)', fontSize: '0.75rem', display: 'block', marginBottom: '4px' }}>
                  Associated Institutional Organizations:
                </span>
                {inspectUser.organizations && inspectUser.organizations.length > 0 ? (
                  <ul style={{ margin: 0, paddingLeft: '16px', color: 'var(--text-secondary, #d4d4d8)' }}>
                    {inspectUser.organizations.map(m => (
                      <li key={m._id}>{m.organization?.name} ({m.role})</li>
                    ))}
                  </ul>
                ) : (
                  <span style={{ color: 'var(--text-muted, #a1a1aa)', fontStyle: 'italic' }}>No formal organization memberships.</span>
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '8px' }}>
                <button onClick={() => setInspectUser(null)} className="btn-secondary">Close</button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default AdminPage;
