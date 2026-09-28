import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Users,
  UserPlus,
  UserCheck,
  UserX,
  Search,
  Check,
  X,
  Clock,
  Sparkles,
  MessageSquare,
  Building,
  GraduationCap,
  ExternalLink,
  ShieldCheck,
  UserMinus
} from 'lucide-react';
import API from '../services/api';
import { useNotifications } from '../context/NotificationContext';
import { useAuth } from '../context/AuthContext';

export default function NetworkPage() {
  const navigate = useNavigate();
  const { user: currentUser } = useAuth();
  const { socket } = useNotifications();

  // Active Tab: 'connections' | 'followers' | 'following' | 'requests' | 'suggestions'
  const [activeTab, setActiveTab] = useState('connections');

  // Network Lists
  const [connections, setConnections] = useState([]);
  const [followers, setFollowers] = useState([]);
  const [following, setFollowing] = useState([]);
  const [incomingRequests, setIncomingRequests] = useState([]);
  const [suggestions, setSuggestions] = useState([]);

  // Counts
  const [counts, setCounts] = useState({
    connections: 0,
    followers: 0,
    following: 0,
    requests: 0
  });

  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState({});
  const [search, setSearch] = useState('');

  // Fetch Authoritative Circle Counts
  const fetchCounts = useCallback(async () => {
    try {
      const res = await API.get('/connections/circle/counts');
      if (res.data?.success) {
        setCounts(res.data.counts || { connections: 0, followers: 0, following: 0, requests: 0 });
      }
    } catch (err) {
      console.warn('Error fetching circle counts:', err.message);
    }
  }, []);

  // Fetch Tab Specific Data
  const fetchNetworkData = useCallback(async () => {
    setLoading(true);
    try {
      if (activeTab === 'connections') {
        const res = await API.get('/connections/my', { params: { search: search || undefined } });
        if (res.data?.success) setConnections(res.data.connections || []);
      } else if (activeTab === 'followers') {
        const res = await API.get('/connections/followers');
        if (res.data?.success) setFollowers(res.data.followers || []);
      } else if (activeTab === 'following') {
        const res = await API.get('/connections/following');
        if (res.data?.success) setFollowing(res.data.following || []);
      } else if (activeTab === 'requests') {
        const res = await API.get('/connections/requests/incoming');
        if (res.data?.success) setIncomingRequests(res.data.requests || []);
      } else if (activeTab === 'suggestions') {
        const res = await API.get('/connections/suggestions');
        if (res.data?.success) setSuggestions(res.data.suggestions || []);
      }
    } catch (err) {
      console.error('Error fetching network data:', err);
    } finally {
      setLoading(false);
    }
  }, [activeTab, search]);

  useEffect(() => {
    fetchCounts();
  }, [fetchCounts]);

  useEffect(() => {
    fetchNetworkData();
  }, [fetchNetworkData]);

  // Real-time Socket.IO Listeners
  useEffect(() => {
    if (!socket) return;

    const handleConnectionRequest = () => {
      fetchCounts();
      if (activeTab === 'requests') fetchNetworkData();
    };

    const handleConnectionAccepted = () => {
      fetchCounts();
      if (activeTab === 'connections' || activeTab === 'requests') fetchNetworkData();
    };

    const handleConnectionRejected = () => {
      fetchCounts();
      if (activeTab === 'requests') fetchNetworkData();
    };

    const handleConnectionRemoved = () => {
      fetchCounts();
      if (activeTab === 'connections' || activeTab === 'followers' || activeTab === 'following') {
        fetchNetworkData();
      }
    };

    const handleFollowUpdated = () => {
      fetchCounts();
      if (activeTab === 'followers' || activeTab === 'following') {
        fetchNetworkData();
      }
    };

    socket.on('connection:request', handleConnectionRequest);
    socket.on('connection:accepted', handleConnectionAccepted);
    socket.on('connection:rejected', handleConnectionRejected);
    socket.on('connection:removed', handleConnectionRemoved);
    socket.on('connection:update', handleConnectionRemoved);
    socket.on('user:follow-updated', handleFollowUpdated);

    return () => {
      socket.off('connection:request', handleConnectionRequest);
      socket.off('connection:accepted', handleConnectionAccepted);
      socket.off('connection:rejected', handleConnectionRejected);
      socket.off('connection:removed', handleConnectionRemoved);
      socket.off('connection:update', handleConnectionRemoved);
      socket.off('user:follow-updated', handleFollowUpdated);
    };
  }, [socket, activeTab, fetchCounts, fetchNetworkData]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchNetworkData();
  };

  // Action: Send Connection Request (e.g. from Followers tab or Suggestions tab)
  const handleSendRequest = async (targetUserId) => {
    setActionLoading(prev => ({ ...prev, [targetUserId]: true }));
    try {
      const res = await API.post(`/connections/request/${targetUserId}`);
      if (res.data?.success) {
        // Update local status in followers list
        setFollowers(prev => prev.map(u => u._id === targetUserId ? { ...u, connectionStatus: 'pending_sent' } : u));
        setSuggestions(prev => prev.filter(u => u._id !== targetUserId));
        fetchCounts();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to send connection request.');
    } finally {
      setActionLoading(prev => ({ ...prev, [targetUserId]: false }));
    }
  };

  // Action: Accept Connection Request
  const handleAcceptRequest = async (requestId) => {
    setActionLoading(prev => ({ ...prev, [requestId]: true }));
    try {
      const res = await API.post(`/connections/accept/${requestId}`);
      if (res.data?.success) {
        setIncomingRequests(prev => prev.filter(r => r._id !== requestId));
        setCounts(prev => ({
          ...prev,
          requests: Math.max(0, prev.requests - 1),
          connections: prev.connections + 1
        }));
        fetchCounts();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to accept request.');
    } finally {
      setActionLoading(prev => ({ ...prev, [requestId]: false }));
    }
  };

  // Action: Reject Connection Request
  const handleRejectRequest = async (requestId) => {
    setActionLoading(prev => ({ ...prev, [requestId]: true }));
    try {
      const res = await API.post(`/connections/reject/${requestId}`);
      if (res.data?.success) {
        setIncomingRequests(prev => prev.filter(r => r._id !== requestId));
        setCounts(prev => ({
          ...prev,
          requests: Math.max(0, prev.requests - 1)
        }));
        fetchCounts();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to reject request.');
    } finally {
      setActionLoading(prev => ({ ...prev, [requestId]: false }));
    }
  };

  // Action: Disconnect / Remove Connection
  const handleRemoveConnection = async (targetUserId) => {
    if (!window.confirm('Are you sure you want to disconnect from this member?')) return;
    setActionLoading(prev => ({ ...prev, [targetUserId]: true }));
    try {
      const res = await API.delete(`/connections/${targetUserId}`);
      if (res.data?.success) {
        setConnections(prev => prev.filter(u => u._id !== targetUserId));
        setCounts(prev => ({
          ...prev,
          connections: Math.max(0, prev.connections - 1)
        }));
        fetchCounts();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to remove connection.');
    } finally {
      setActionLoading(prev => ({ ...prev, [targetUserId]: false }));
    }
  };

  // Action: Toggle Follow / Unfollow
  const handleToggleFollow = async (targetUserId) => {
    setActionLoading(prev => ({ ...prev, [`follow_${targetUserId}`]: true }));
    try {
      const res = await API.post(`/users/${targetUserId}/follow`);
      if (res.data?.success) {
        const isNowFollowing = res.data.isFollowing;

        // If on following tab and unfollowed, remove item from list
        if (activeTab === 'following' && !isNowFollowing) {
          setFollowing(prev => prev.filter(u => u._id !== targetUserId));
        }

        // If on followers tab, toggle isFollowing state
        setFollowers(prev => prev.map(u => u._id === targetUserId ? { ...u, isFollowing: isNowFollowing } : u));

        fetchCounts();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update follow status.');
    } finally {
      setActionLoading(prev => ({ ...prev, [`follow_${targetUserId}`]: false }));
    }
  };

  return (
    <div style={{ width: '100%', maxWidth: '1100px', margin: '0 auto', paddingBottom: '60px' }} className="space-y-6">
      {/* Network Header Banner */}
      <div className="hive-card" style={{ padding: '24px 28px', borderRadius: '20px', background: 'var(--bg-surface)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: 'var(--accent-light-blue)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Users size={24} color="var(--accent-primary)" />
            </div>
            <div>
              <h1 className="heading-font" style={{ fontSize: '1.4rem', fontWeight: '800', color: 'var(--text-primary)', margin: 0 }}>
                Circle — Network Management
              </h1>
              <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', margin: 0 }}>
                Manage your campus connections, followers, following list, and incoming requests.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs Toolbar */}
      <div className="hive-card" style={{ padding: '12px 18px', borderRadius: '16px', background: 'var(--bg-surface)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {[
              { id: 'connections', label: `Connections (${counts.connections})`, icon: Users },
              { id: 'followers', label: `Followers (${counts.followers})`, icon: UserCheck },
              { id: 'following', label: `Following (${counts.following})`, icon: UserPlus },
              { id: 'requests', label: `Requests (${counts.requests})`, icon: Clock, badge: counts.requests > 0 },
              { id: 'suggestions', label: 'Discover', icon: Sparkles }
            ].map((tab) => {
              const isActive = activeTab === tab.id;
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={isActive ? 'btn-primary' : 'btn-secondary'}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '7px',
                    padding: '8px 16px',
                    borderRadius: '12px',
                    fontSize: '0.82rem',
                    fontWeight: '700',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <Icon size={15} />
                  <span>{tab.label}</span>
                  {tab.badge && (
                    <span style={{
                      background: '#ef4444',
                      color: '#ffffff',
                      borderRadius: '10px',
                      padding: '1px 6px',
                      fontSize: '0.7rem',
                      fontWeight: '800'
                    }}>
                      {counts.requests}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {activeTab === 'connections' && (
            <form onSubmit={handleSearchSubmit} style={{ position: 'relative', width: '240px' }}>
              <Search size={14} color="var(--text-muted)" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="text"
                placeholder="Search connections..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{
                  width: '100%',
                  padding: '7px 12px 7px 32px',
                  borderRadius: '10px',
                  border: '1px solid var(--border-subtle-gray)',
                  background: 'var(--bg-surface-secondary)',
                  color: 'var(--text-primary)',
                  fontSize: '0.78rem',
                  outline: 'none'
                }}
              />
            </form>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      {loading ? (
        <div className="hive-card" style={{ padding: '60px 24px', textAlign: 'center', borderRadius: '16px', background: 'var(--bg-surface)' }}>
          <div style={{ display: 'inline-block', width: '28px', height: '28px', border: '3px solid var(--border-subtle-gray)', borderTopColor: 'var(--accent-primary)', borderRadius: '50%', animation: 'spin 1s linear infinite', marginBottom: '12px' }} />
          <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', margin: 0 }}>Loading Circle members...</p>
        </div>
      ) : activeTab === 'connections' ? (
        /* TAB 1: CONNECTIONS */
        connections.length === 0 ? (
          <div className="hive-card" style={{ padding: '48px 24px', textAlign: 'center', borderRadius: '16px', background: 'var(--bg-surface)' }}>
            <Users size={36} color="var(--text-muted)" style={{ marginBottom: '12px' }} />
            <h3 className="heading-font" style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-primary)', marginBottom: '6px' }}>
              No connections found
            </h3>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', maxWidth: '400px', margin: '0 auto 18px' }}>
              {search ? 'No connections match your search query.' : 'Connect with students, alumni, and faculty to build your campus network.'}
            </p>
            <button onClick={() => setActiveTab('suggestions')} className="btn-primary" style={{ padding: '8px 18px', borderRadius: '10px', fontSize: '0.82rem', fontWeight: '700' }}>
              Discover People
            </button>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '14px' }}>
            {connections.map((u) => (
              <div key={u._id} className="hive-card" style={{ padding: '18px', borderRadius: '16px', background: 'var(--bg-surface)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '14px' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                  <img
                    src={u.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${u._id}`}
                    alt={u.fullName}
                    style={{ width: '48px', height: '48px', borderRadius: '50%', objectFit: 'cover', cursor: 'pointer' }}
                    onClick={() => navigate(`/profile/${u._id}`)}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <h4
                      onClick={() => navigate(`/profile/${u._id}`)}
                      style={{ fontSize: '0.94rem', fontWeight: '800', color: 'var(--text-primary)', margin: 0, cursor: 'pointer', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                    >
                      {u.fullName}
                    </h4>
                    <span style={{ fontSize: '0.78rem', color: 'var(--accent-primary)', fontWeight: '600', display: 'block' }}>
                      {u.titleOrDesignation || u.role}
                    </span>
                    <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'block' }}>
                      {u.department || 'PSGCAS'}
                    </span>
                  </div>
                </div>

                {/* Quick actions: View Profile, Message, Disconnect */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', paddingTop: '10px', borderTop: '1px solid var(--border-subtle-gray)' }}>
                  <button
                    onClick={() => navigate(`/profile/${u._id}`)}
                    className="btn-secondary"
                    style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px', padding: '6px 10px', fontSize: '0.76rem', fontWeight: '700', borderRadius: '8px' }}
                  >
                    <ExternalLink size={13} /> View
                  </button>
                  <button
                    onClick={() => navigate(`/messages?dm=${u._id}`)}
                    className="btn-primary"
                    style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px', padding: '6px 10px', fontSize: '0.76rem', fontWeight: '700', borderRadius: '8px' }}
                  >
                    <MessageSquare size={13} /> Message
                  </button>
                  <button
                    onClick={() => handleRemoveConnection(u._id)}
                    disabled={actionLoading[u._id]}
                    className="btn-secondary"
                    style={{ padding: '6px 10px', fontSize: '0.76rem', fontWeight: '700', borderRadius: '8px', color: '#ef4444' }}
                    title="Disconnect connection"
                  >
                    <UserX size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : activeTab === 'followers' ? (
        /* TAB 2: FOLLOWERS */
        followers.length === 0 ? (
          <div className="hive-card" style={{ padding: '48px 24px', textAlign: 'center', borderRadius: '16px', background: 'var(--bg-surface)' }}>
            <UserCheck size={36} color="var(--text-muted)" style={{ marginBottom: '12px' }} />
            <h3 className="heading-font" style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-primary)', marginBottom: '6px' }}>
              No followers yet
            </h3>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', maxWidth: '400px', margin: '0 auto' }}>
              When campus peers and students start following you, they will appear here.
            </p>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '14px' }}>
            {followers.map((u) => (
              <div key={u._id} className="hive-card" style={{ padding: '18px', borderRadius: '16px', background: 'var(--bg-surface)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '14px' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                  <img
                    src={u.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${u._id}`}
                    alt={u.fullName}
                    style={{ width: '48px', height: '48px', borderRadius: '50%', objectFit: 'cover', cursor: 'pointer' }}
                    onClick={() => navigate(`/profile/${u._id}`)}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <h4
                      onClick={() => navigate(`/profile/${u._id}`)}
                      style={{ fontSize: '0.94rem', fontWeight: '800', color: 'var(--text-primary)', margin: 0, cursor: 'pointer', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                    >
                      {u.fullName}
                    </h4>
                    <span style={{ fontSize: '0.78rem', color: 'var(--accent-primary)', fontWeight: '600', display: 'block' }}>
                      {u.titleOrDesignation || u.role}
                    </span>
                    <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'block' }}>
                      {u.department || 'PSGCAS'}
                    </span>
                  </div>
                </div>

                {/* Quick actions: View Profile, Follow back / Following, Connect */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', paddingTop: '10px', borderTop: '1px solid var(--border-subtle-gray)', flexWrap: 'wrap' }}>
                  <button
                    onClick={() => navigate(`/profile/${u._id}`)}
                    className="btn-secondary"
                    style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px', padding: '6px 10px', fontSize: '0.76rem', fontWeight: '700', borderRadius: '8px' }}
                  >
                    <ExternalLink size={13} /> View
                  </button>

                  {/* Follow back button */}
                  <button
                    onClick={() => handleToggleFollow(u._id)}
                    disabled={actionLoading[`follow_${u._id}`]}
                    className={u.isFollowing ? 'btn-secondary' : 'btn-primary'}
                    style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px', padding: '6px 10px', fontSize: '0.76rem', fontWeight: '700', borderRadius: '8px' }}
                  >
                    {u.isFollowing ? (
                      <>
                        <UserCheck size={13} /> Following
                      </>
                    ) : (
                      <>
                        <UserPlus size={13} /> Follow Back
                      </>
                    )}
                  </button>

                  {/* Connect button */}
                  {u.connectionStatus === 'connected' ? (
                    <span style={{ fontSize: '0.74rem', color: 'var(--accent-primary)', fontWeight: '700', padding: '0 4px' }}>
                      🤝 Connected
                    </span>
                  ) : u.connectionStatus === 'pending_sent' ? (
                    <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: '600', padding: '0 4px' }}>
                      ⏳ Request Sent
                    </span>
                  ) : (
                    <button
                      onClick={() => handleSendRequest(u._id)}
                      disabled={actionLoading[u._id]}
                      className="btn-primary"
                      style={{ padding: '6px 12px', fontSize: '0.76rem', fontWeight: '700', borderRadius: '8px' }}
                      title="Send Connection Request"
                    >
                      Connect
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )
      ) : activeTab === 'following' ? (
        /* TAB 3: FOLLOWING */
        following.length === 0 ? (
          <div className="hive-card" style={{ padding: '48px 24px', textAlign: 'center', borderRadius: '16px', background: 'var(--bg-surface)' }}>
            <UserPlus size={36} color="var(--text-muted)" style={{ marginBottom: '12px' }} />
            <h3 className="heading-font" style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-primary)', marginBottom: '6px' }}>
              Not following anyone yet
            </h3>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', maxWidth: '400px', margin: '0 auto 18px' }}>
              Follow students, faculty, and alumni to see their updates in your campus feed.
            </p>
            <button onClick={() => setActiveTab('suggestions')} className="btn-primary" style={{ padding: '8px 18px', borderRadius: '10px', fontSize: '0.82rem', fontWeight: '700' }}>
              Discover People
            </button>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '14px' }}>
            {following.map((u) => (
              <div key={u._id} className="hive-card" style={{ padding: '18px', borderRadius: '16px', background: 'var(--bg-surface)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '14px' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                  <img
                    src={u.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${u._id}`}
                    alt={u.fullName}
                    style={{ width: '48px', height: '48px', borderRadius: '50%', objectFit: 'cover', cursor: 'pointer' }}
                    onClick={() => navigate(`/profile/${u._id}`)}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <h4
                      onClick={() => navigate(`/profile/${u._id}`)}
                      style={{ fontSize: '0.94rem', fontWeight: '800', color: 'var(--text-primary)', margin: 0, cursor: 'pointer', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                    >
                      {u.fullName}
                    </h4>
                    <span style={{ fontSize: '0.78rem', color: 'var(--accent-primary)', fontWeight: '600', display: 'block' }}>
                      {u.titleOrDesignation || u.role}
                    </span>
                    <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'block' }}>
                      {u.department || 'PSGCAS'}
                    </span>
                  </div>
                </div>

                {/* Quick actions: View Profile, Unfollow */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', paddingTop: '10px', borderTop: '1px solid var(--border-subtle-gray)' }}>
                  <button
                    onClick={() => navigate(`/profile/${u._id}`)}
                    className="btn-secondary"
                    style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px', padding: '6px 10px', fontSize: '0.76rem', fontWeight: '700', borderRadius: '8px' }}
                  >
                    <ExternalLink size={13} /> View Profile
                  </button>
                  <button
                    onClick={() => handleToggleFollow(u._id)}
                    disabled={actionLoading[`follow_${u._id}`]}
                    className="btn-secondary"
                    style={{ display: 'flex', alignItems: 'center', gap: '4px', padding: '6px 12px', fontSize: '0.76rem', fontWeight: '700', borderRadius: '8px', color: '#ef4444' }}
                    title="Unfollow"
                  >
                    <UserMinus size={13} /> Unfollow
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : activeTab === 'requests' ? (
        /* TAB 4: CONNECTION REQUESTS */
        incomingRequests.length === 0 ? (
          <div className="hive-card" style={{ padding: '48px 24px', textAlign: 'center', borderRadius: '16px', background: 'var(--bg-surface)' }}>
            <UserCheck size={36} color="var(--text-muted)" style={{ marginBottom: '12px' }} />
            <h3 className="heading-font" style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-primary)', marginBottom: '6px' }}>
              No incoming connection requests
            </h3>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', maxWidth: '400px', margin: '0 auto' }}>
              You are all caught up! When other members invite you to connect, their requests will appear here.
            </p>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))', gap: '14px' }}>
            {incomingRequests.map((req) => {
              const u = req.requester;
              if (!u) return null;
              return (
                <div key={req._id} className="hive-card" style={{ padding: '18px', borderRadius: '16px', background: 'var(--bg-surface)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '14px' }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                    <img
                      src={u.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${u._id}`}
                      alt={u.fullName}
                      style={{ width: '48px', height: '48px', borderRadius: '50%', objectFit: 'cover', cursor: 'pointer' }}
                      onClick={() => navigate(`/profile/${u._id}`)}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <h4
                        onClick={() => navigate(`/profile/${u._id}`)}
                        style={{ fontSize: '0.94rem', fontWeight: '800', color: 'var(--text-primary)', margin: 0, cursor: 'pointer', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                      >
                        {u.fullName}
                      </h4>
                      <span style={{ fontSize: '0.78rem', color: 'var(--accent-primary)', fontWeight: '600', display: 'block' }}>
                        {u.titleOrDesignation || u.role}
                      </span>
                      <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'block' }}>
                        {u.department || 'PSGCAS'}
                      </span>
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px', marginTop: '4px' }}>
                        <Clock size={11} /> {new Date(req.requestedAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>

                  {/* Actions: Accept, Reject */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', paddingTop: '10px', borderTop: '1px solid var(--border-subtle-gray)' }}>
                    <button
                      onClick={() => handleAcceptRequest(req._id)}
                      disabled={actionLoading[req._id]}
                      className="btn-primary"
                      style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', padding: '8px 14px', fontSize: '0.8rem', fontWeight: '700', borderRadius: '10px' }}
                    >
                      <Check size={14} /> <span>Accept</span>
                    </button>
                    <button
                      onClick={() => handleRejectRequest(req._id)}
                      disabled={actionLoading[req._id]}
                      className="btn-secondary"
                      style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', padding: '8px 14px', fontSize: '0.8rem', fontWeight: '700', borderRadius: '10px', color: '#ef4444' }}
                    >
                      <X size={14} /> <span>Decline</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        /* TAB 5: SUGGESTIONS / DISCOVERY */
        suggestions.length === 0 ? (
          <div className="hive-card" style={{ padding: '48px 24px', textAlign: 'center', borderRadius: '16px', background: 'var(--bg-surface)' }}>
            <Sparkles size={36} color="var(--text-muted)" style={{ marginBottom: '12px' }} />
            <h3 className="heading-font" style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-primary)', marginBottom: '6px' }}>
              No new recommendations
            </h3>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', maxWidth: '400px', margin: '0 auto' }}>
              Check back soon as new students and faculty join the college network.
            </p>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '14px' }}>
            {suggestions.map((u) => (
              <div key={u._id} className="hive-card" style={{ padding: '18px', borderRadius: '16px', background: 'var(--bg-surface)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '14px' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                  <img
                    src={u.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${u._id}`}
                    alt={u.fullName}
                    style={{ width: '48px', height: '48px', borderRadius: '50%', objectFit: 'cover', cursor: 'pointer' }}
                    onClick={() => navigate(`/profile/${u._id}`)}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <h4
                      onClick={() => navigate(`/profile/${u._id}`)}
                      style={{ fontSize: '0.94rem', fontWeight: '800', color: 'var(--text-primary)', margin: 0, cursor: 'pointer', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                    >
                      {u.fullName}
                    </h4>
                    <span style={{ fontSize: '0.78rem', color: 'var(--accent-primary)', fontWeight: '600', display: 'block' }}>
                      {u.titleOrDesignation || u.role}
                    </span>
                    <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'block' }}>
                      {u.department || 'PSGCAS'}
                    </span>
                    {u.suggestionReason && (
                      <span style={{ display: 'inline-block', marginTop: '4px', padding: '2px 8px', borderRadius: '6px', background: 'var(--accent-light-blue)', color: 'var(--accent-primary)', fontSize: '0.7rem', fontWeight: '700' }}>
                        {u.suggestionReason}
                      </span>
                    )}
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: '10px', borderTop: '1px solid var(--border-subtle-gray)' }}>
                  <button
                    onClick={() => navigate(`/profile/${u._id}`)}
                    className="btn-secondary"
                    style={{ display: 'flex', alignItems: 'center', gap: '4px', padding: '6px 12px', fontSize: '0.76rem', fontWeight: '700', borderRadius: '8px' }}
                  >
                    <ExternalLink size={13} /> Profile
                  </button>
                  <button
                    onClick={() => handleSendRequest(u._id)}
                    disabled={actionLoading[u._id]}
                    className="btn-primary"
                    style={{ display: 'flex', alignItems: 'center', gap: '5px', padding: '6px 14px', fontSize: '0.76rem', fontWeight: '700', borderRadius: '8px' }}
                  >
                    <UserPlus size={13} /> Connect
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      )}
    </div>
  );
}
