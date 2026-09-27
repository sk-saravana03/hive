import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import {
  Users,
  Building2,
  Plus,
  Search,
  X
} from 'lucide-react';

const CommunitiesPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const userRole = (user?.role || '').toLowerCase();
  const isManagement = user?.isManagement || user?.role === 'admin' || ['management', 'admin'].includes(userRole);

  const [communities, setCommunities] = useState([]);
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'department' | 'club' | 'interest_group' | 'my'
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);

  // Modal State for creating a new community
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('club');
  const [privacy, setPrivacy] = useState('public');
  const [bannerUrl, setBannerUrl] = useState('');
  const [department, setDepartment] = useState(user?.department || '');
  const [createError, setCreateError] = useState('');
  const [createLoading, setCreateLoading] = useState(false);

  // Toast
  const [toastMsg, setToastMsg] = useState('');

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3500);
  };

  const fetchCommunities = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (activeTab === 'my') {
        params.append('tab', 'my');
      } else if (activeTab !== 'all') {
        params.append('category', activeTab);
      }
      if (searchQuery.trim()) {
        params.append('search', searchQuery.trim());
      }

      const res = await API.get(`/communities?${params.toString()}`);
      if (res.data.success) {
        setCommunities(res.data.communities);
      }
    } catch (err) {
      console.error('Error fetching communities:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCommunities();
  }, [activeTab, searchQuery]);

  // Handle Join / Leave / Request
  const handleToggleJoin = async (e, communityId) => {
    e.stopPropagation();
    try {
      const res = await API.post(`/communities/${communityId}/join`);
      if (res.data.success) {
        setCommunities(prev => prev.map(c => {
          if (c._id === communityId) {
            return {
              ...c,
              isMember: res.data.isMember !== undefined ? res.data.isMember : c.isMember,
              membersCount: res.data.membersCount !== undefined ? res.data.membersCount : c.membersCount,
              hasPendingRequest: res.data.hasPendingRequest !== undefined ? res.data.hasPendingRequest : c.hasPendingRequest
            };
          }
          return c;
        }));
        showToast(res.data.message);
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Action failed.');
    }
  };

  // Create Community Submit
  const handleCreateCommunity = async (e) => {
    e.preventDefault();
    if (!name.trim() || !description.trim()) {
      setCreateError('Please provide a community name and description.');
      return;
    }

    try {
      setCreateLoading(true);
      setCreateError('');
      const res = await API.post('/communities', {
        name: name.trim(),
        description: description.trim(),
        category,
        privacy,
        department: category === 'department' ? (department || user?.department || '') : undefined,
        bannerUrl: bannerUrl.trim() || undefined,
        rules: ['Be respectful and follow campus guidelines.']
      });

      if (res.data.success && res.data.community) {
        setShowCreateModal(false);
        setName('');
        setDescription('');
        setBannerUrl('');
        showToast(`Created community "${res.data.community.name}"!`);
        fetchCommunities();
      }
    } catch (err) {
      setCreateError(err.response?.data?.message || 'Failed to create community.');
    } finally {
      setCreateLoading(false);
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
          background: 'var(--bg-surface-elevated)',
          border: '1px solid var(--border-medium)',
          color: 'var(--text-primary)',
          padding: '8px 14px',
          borderRadius: '6px',
          fontSize: '0.82rem'
        }}>
          {toastMsg}
        </div>
      )}

      {/* HEADER BAR */}
      <div className="hive-card" style={{ padding: '24px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '16px' }}>
        <div>
          <h1 className="heading-font" style={{ fontSize: '1.4rem', fontWeight: '800', color: 'var(--text-primary)', marginBottom: '4px' }}>
            Campus Communities
          </h1>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            Find departments, clubs and groups across campus.
          </p>
        </div>

        {isManagement && (
          <button
            onClick={() => setShowCreateModal(true)}
            className="btn-primary"
            style={{ gap: '6px' }}
          >
            <Plus size={16} />
            <span>Create Community</span>
          </button>
        )}
      </div>

      {/* FILTER & SEARCH ROW */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', justifyContent: 'space-between', alignItems: 'center' }}>
        
        {/* Category Tabs */}
        <div style={{ display: 'flex', gap: '6px', overflowX: 'auto' }}>
          {[
            { id: 'all', label: 'All' },
            { id: 'department', label: 'Departments' },
            { id: 'club', label: 'Clubs & Societies' },
            { id: 'interest_group', label: 'Student Groups' },
            { id: 'my', label: 'My Communities' }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              style={{
                padding: '6px 12px',
                borderRadius: '6px',
                border: '1px solid transparent',
                background: activeTab === tab.id ? 'var(--bg-surface-hover)' : 'transparent',
                color: activeTab === tab.id ? 'var(--text-primary)' : 'var(--text-muted)',
                fontWeight: activeTab === tab.id ? '600' : '400',
                fontSize: '0.82rem',
                cursor: 'pointer',
                whiteSpace: 'nowrap'
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Search */}
        <div style={{ position: 'relative', width: '100%', maxWidth: '240px' }}>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search communities..."
            className="hive-input"
            style={{ paddingLeft: '32px', fontSize: '0.82rem' }}
          />
          <Search size={14} color="var(--text-muted)" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)' }} />
        </div>
      </div>

      {/* COMMUNITIES GRID */}
      {loading ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '14px' }}>
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="hive-card" style={{ height: '140px', padding: '16px' }}>
              <div className="skeleton-box" style={{ width: '100%', height: '100%' }} />
            </div>
          ))}
        </div>
      ) : communities.length === 0 ? (
        <div className="hive-card" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
          No communities found matching your criteria.
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '14px' }}>
          {communities.map((c) => (
            <div
              key={c._id}
              onClick={() => navigate(`/communities/${c.slug || c._id}`)}
              className="hive-card-interactive"
              style={{ padding: '16px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minHeight: '150px' }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div style={{
                      width: '32px',
                      height: '32px',
                      borderRadius: '6px',
                      background: 'var(--bg-surface-secondary)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      border: '1px solid var(--border-medium)'
                    }}>
                      <Building2 size={16} color="var(--text-primary)" />
                    </div>
                    <div>
                      <h3 style={{ fontSize: '0.9rem', fontWeight: '700', color: 'var(--text-primary)', lineHeight: '1.2' }}>
                        {c.name}
                      </h3>
                      <span className="badge-royal" style={{ marginTop: '2px', textTransform: 'capitalize' }}>
                        {c.category?.replace('_', ' ') || 'Community'}
                      </span>
                    </div>
                  </div>
                </div>

                <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: '1.4', marginBottom: '10px', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                  {c.description}
                </p>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border-subtle)', paddingTop: '8px' }}>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  {c.membersCount || (c.members?.length || 0)} members
                </span>

                <button
                  onClick={(e) => handleToggleJoin(e, c._id)}
                  className={c.isMember ? 'btn-secondary' : 'btn-primary'}
                  style={{ padding: '4px 8px', fontSize: '0.75rem' }}
                >
                  {c.isMember ? 'Joined' : c.hasPendingRequest ? 'Pending' : 'Join'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* CREATE COMMUNITY MODAL (MANAGEMENT ONLY) */}
      {showCreateModal && isManagement && (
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
            maxWidth: '440px',
            width: '100%',
            padding: '24px',
            position: 'relative'
          }}>
            <button
              onClick={() => setShowCreateModal(false)}
              style={{ position: 'absolute', top: '14px', right: '14px', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
            >
              <X size={18} />
            </button>

            <h3 className="heading-font" style={{ fontSize: '1.05rem', fontWeight: '700', color: 'var(--text-primary)', marginBottom: '14px' }}>
              Create Campus Community
            </h3>

            {createError && (
              <div style={{
                background: 'var(--bg-surface-secondary)',
                border: '1px solid var(--border-medium)',
                color: 'var(--text-primary)',
                padding: '8px 10px',
                borderRadius: '6px',
                marginBottom: '12px',
                fontSize: '0.78rem'
              }}>
                {createError}
              </div>
            )}

            <form onSubmit={handleCreateCommunity} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block', marginBottom: '2px' }}>Community Name *</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Computer Applications (MCA)"
                  className="hive-input"
                  required
                />
              </div>

              <div>
                <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block', marginBottom: '2px' }}>Description *</label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe the purpose and goals of this official community..."
                  className="hive-input"
                  rows={3}
                  required
                />
              </div>

              <div>
                <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block', marginBottom: '2px' }}>Community Type *</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="hive-input"
                >
                  <option value="department">Department</option>
                  <option value="club">Club & Society</option>
                  <option value="interest_group">Other / Student Group</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Visibility *</label>
                <div style={{ display: 'flex', gap: '16px', fontSize: '0.82rem', color: 'var(--text-primary)' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                    <input
                      type="radio"
                      name="privacy"
                      value="public"
                      checked={privacy === 'public'}
                      onChange={() => setPrivacy('public')}
                    />
                    <span>Public</span>
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                    <input
                      type="radio"
                      name="privacy"
                      value="private"
                      checked={privacy === 'private'}
                      onChange={() => setPrivacy('private')}
                    />
                    <span>Private</span>
                  </label>
                </div>
              </div>

              <div>
                <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block', marginBottom: '2px' }}>Banner Image URL (Optional)</label>
                <input
                  type="text"
                  value={bannerUrl}
                  onChange={(e) => setBannerUrl(e.target.value)}
                  placeholder="https://images.unsplash.com/..."
                  className="hive-input"
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
                <button type="button" onClick={() => setShowCreateModal(false)} className="btn-secondary" style={{ padding: '6px 12px', fontSize: '0.78rem' }}>
                  Cancel
                </button>
                <button type="submit" disabled={createLoading} className="btn-primary" style={{ padding: '6px 14px', fontSize: '0.78rem' }}>
                  {createLoading ? 'Creating...' : 'Create Community'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}


    </div>
  );
};

export default CommunitiesPage;
