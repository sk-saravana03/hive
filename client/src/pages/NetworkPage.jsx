import React, { useState, useEffect } from 'react';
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
  ShieldAlert,
  Building,
  GraduationCap
} from 'lucide-react';
import API from '../services/api';

export default function NetworkPage() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('connections'); // 'connections' | 'incoming' | 'sent' | 'suggestions'

  const [connections, setConnections] = useState([]);
  const [incomingRequests, setIncomingRequests] = useState([]);
  const [sentRequests, setSentRequests] = useState([]);
  const [suggestions, setSuggestions] = useState([]);

  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState({});
  const [search, setSearch] = useState('');

  useEffect(() => {
    fetchNetworkData();
  }, [activeTab]);

  const fetchNetworkData = async () => {
    setLoading(true);
    try {
      if (activeTab === 'connections') {
        const res = await API.get('/connections/my', { params: { search: search || undefined } });
        if (res.data.success) setConnections(res.data.connections || []);
      } else if (activeTab === 'incoming') {
        const res = await API.get('/connections/requests/incoming');
        if (res.data.success) setIncomingRequests(res.data.requests || []);
      } else if (activeTab === 'sent') {
        const res = await API.get('/connections/requests/outgoing');
        if (res.data.success) setSentRequests(res.data.requests || []);
      } else if (activeTab === 'suggestions') {
        const res = await API.get('/connections/suggestions');
        if (res.data.success) setSuggestions(res.data.suggestions || []);
      }
    } catch (err) {
      console.error('Error fetching network data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchNetworkData();
  };

  const handleSendRequest = async (targetUserId) => {
    setActionLoading(prev => ({ ...prev, [targetUserId]: true }));
    try {
      const res = await API.post(`/connections/request/${targetUserId}`);
      if (res.data.success) {
        setSuggestions(prev => prev.filter(u => u._id !== targetUserId));
        // Refresh outgoing sent requests tab
        if (activeTab === 'sent') fetchNetworkData();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to send connection request.');
    } finally {
      setActionLoading(prev => ({ ...prev, [targetUserId]: false }));
    }
  };

  const handleAcceptRequest = async (requestId) => {
    setActionLoading(prev => ({ ...prev, [requestId]: true }));
    try {
      const res = await API.post(`/connections/accept/${requestId}`);
      if (res.data.success) {
        setIncomingRequests(prev => prev.filter(r => r._id !== requestId));
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to accept request.');
    } finally {
      setActionLoading(prev => ({ ...prev, [requestId]: false }));
    }
  };

  const handleRejectRequest = async (requestId) => {
    setActionLoading(prev => ({ ...prev, [requestId]: true }));
    try {
      const res = await API.post(`/connections/reject/${requestId}`);
      if (res.data.success) {
        setIncomingRequests(prev => prev.filter(r => r._id !== requestId));
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to reject request.');
    } finally {
      setActionLoading(prev => ({ ...prev, [requestId]: false }));
    }
  };

  const handleCancelSentRequest = async (requestId) => {
    setActionLoading(prev => ({ ...prev, [requestId]: true }));
    try {
      const res = await API.post(`/connections/cancel/${requestId}`);
      if (res.data.success) {
        setSentRequests(prev => prev.filter(r => r._id !== requestId));
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to cancel request.');
    } finally {
      setActionLoading(prev => ({ ...prev, [requestId]: false }));
    }
  };

  const handleRemoveConnection = async (targetUserId) => {
    if (!window.confirm('Are you sure you want to remove this connection?')) return;
    setActionLoading(prev => ({ ...prev, [targetUserId]: true }));
    try {
      const res = await API.delete(`/connections/${targetUserId}`);
      if (res.data.success) {
        setConnections(prev => prev.filter(u => u._id !== targetUserId));
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to remove connection.');
    } finally {
      setActionLoading(prev => ({ ...prev, [targetUserId]: false }));
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
      {/* Network Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-purple-950 border border-slate-800 rounded-2xl p-6 sm:p-8 text-white shadow-xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight flex items-center gap-3">
            <Users className="w-8 h-8 text-blue-400" /> My Professional Network
          </h1>
          <p className="mt-2 text-slate-300 max-w-2xl text-sm sm:text-base">
            Connect with students, faculty, department peers, and alumni across PSG CAS.
          </p>
        </div>
      </div>

      {/* Tabs & Search Toolbar */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-md space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'connections', label: 'My Connections', count: connections.length },
              { id: 'incoming', label: 'Incoming Requests', count: incomingRequests.length, badge: true },
              { id: 'sent', label: 'Sent Requests', count: sentRequests.length },
              { id: 'suggestions', label: 'Discover People', icon: Sparkles }
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all flex items-center gap-2 ${
                  activeTab === tab.id
                    ? 'bg-blue-600 text-white shadow-md'
                    : 'bg-slate-800 text-slate-400 hover:bg-slate-700 hover:text-white'
                }`}
              >
                {tab.icon && <tab.icon className="w-4 h-4 text-yellow-400" />}
                {tab.label}
                {tab.count !== undefined && tab.count > 0 && (
                  <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                    tab.badge ? 'bg-red-500 text-white' : 'bg-slate-700 text-slate-200'
                  }`}>
                    {tab.count}
                  </span>
                )}
              </button>
            ))}
          </div>

          {activeTab === 'connections' && (
            <form onSubmit={handleSearchSubmit} className="relative w-full sm:w-64">
              <input
                type="text"
                placeholder="Search connections..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500"
              />
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2" />
            </form>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      {loading ? (
        <div className="text-center py-16">
          <div className="animate-spin w-10 h-10 border-4 border-blue-500 border-t-transparent rounded-full mx-auto"></div>
          <p className="mt-4 text-slate-400 text-sm">Loading network updates...</p>
        </div>
      ) : activeTab === 'connections' ? (
        connections.length === 0 ? (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-12 text-center">
            <Users className="w-16 h-16 text-slate-700 mx-auto mb-3" />
            <h3 className="text-lg font-semibold text-slate-200">No connections yet</h3>
            <p className="text-slate-400 text-sm mt-1">Start connecting with campus peers, alumni, and faculty.</p>
            <button
              onClick={() => setActiveTab('suggestions')}
              className="mt-4 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl shadow transition"
            >
              Discover People
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {connections.map((u) => (
              <div key={u._id} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col justify-between hover:border-slate-700 transition shadow">
                <div className="flex items-start gap-3">
                  <img
                    src={u.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${u._id}`}
                    alt={u.fullName}
                    className="w-12 h-12 rounded-full border border-slate-700 object-cover cursor-pointer"
                    onClick={() => navigate(`/profile/${u._id}`)}
                  />
                  <div className="flex-1 min-w-0">
                    <h4
                      onClick={() => navigate(`/profile/${u._id}`)}
                      className="text-sm font-bold text-white truncate cursor-pointer hover:text-blue-400 transition"
                    >
                      {u.fullName}
                    </h4>
                    <p className="text-xs text-slate-400 capitalize">{u.role} • {u.department || 'Academic Member'}</p>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">{u.titleOrDesignation || u.bio || 'Campus Network Member'}</p>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2">
                  <button
                    onClick={() => navigate(`/messages`)}
                    className="flex-1 py-1.5 bg-blue-600/20 hover:bg-blue-600 text-blue-400 hover:text-white border border-blue-500/30 rounded-lg text-xs font-semibold transition flex items-center justify-center gap-1.5"
                  >
                    <MessageSquare className="w-3.5 h-3.5" /> Message
                  </button>
                  <button
                    onClick={() => handleRemoveConnection(u._id)}
                    disabled={actionLoading[u._id]}
                    className="px-3 py-1.5 bg-slate-800 hover:bg-red-600/20 text-slate-400 hover:text-red-400 border border-slate-700 rounded-lg text-xs font-medium transition"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : activeTab === 'incoming' ? (
        incomingRequests.length === 0 ? (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-12 text-center">
            <UserCheck className="w-16 h-16 text-slate-700 mx-auto mb-3" />
            <h3 className="text-lg font-semibold text-slate-200">No incoming requests</h3>
            <p className="text-slate-400 text-sm mt-1">You're all caught up on connection invitations.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {incomingRequests.map((req) => {
              const u = req.requester;
              return (
                <div key={req._id} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex items-center justify-between gap-4 shadow">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={u?.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${u?._id}`}
                      alt={u?.fullName}
                      className="w-12 h-12 rounded-full border border-slate-700 object-cover cursor-pointer"
                      onClick={() => navigate(`/profile/${u?._id}`)}
                    />
                    <div className="min-w-0">
                      <h4
                        onClick={() => navigate(`/profile/${u?._id}`)}
                        className="text-sm font-bold text-white truncate cursor-pointer hover:text-blue-400 transition"
                      >
                        {u?.fullName}
                      </h4>
                      <p className="text-xs text-slate-400 capitalize">{u?.role} • {u?.department}</p>
                      <span className="text-[10px] text-slate-500 flex items-center gap-1 mt-0.5">
                        <Clock className="w-3 h-3" /> {new Date(req.requestedAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleAcceptRequest(req._id)}
                      disabled={actionLoading[req._id]}
                      className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-xl shadow transition flex items-center gap-1"
                    >
                      <Check className="w-4 h-4" /> Accept
                    </button>
                    <button
                      onClick={() => handleRejectRequest(req._id)}
                      disabled={actionLoading[req._id]}
                      className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-xl transition flex items-center gap-1"
                    >
                      <X className="w-4 h-4" /> Decline
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : activeTab === 'sent' ? (
        sentRequests.length === 0 ? (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-12 text-center">
            <UserPlus className="w-16 h-16 text-slate-700 mx-auto mb-3" />
            <h3 className="text-lg font-semibold text-slate-200">No pending sent requests</h3>
            <p className="text-slate-400 text-sm mt-1">Connection requests you send will appear here.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {sentRequests.map((req) => {
              const u = req.recipient;
              return (
                <div key={req._id} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex items-center justify-between gap-4 shadow">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={u?.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${u?._id}`}
                      alt={u?.fullName}
                      className="w-12 h-12 rounded-full border border-slate-700 object-cover cursor-pointer"
                      onClick={() => navigate(`/profile/${u?._id}`)}
                    />
                    <div className="min-w-0">
                      <h4
                        onClick={() => navigate(`/profile/${u?._id}`)}
                        className="text-sm font-bold text-white truncate cursor-pointer hover:text-blue-400 transition"
                      >
                        {u?.fullName}
                      </h4>
                      <p className="text-xs text-slate-400 capitalize">{u?.role} • {u?.department}</p>
                      <span className="text-[10px] text-yellow-500 font-medium flex items-center gap-1 mt-0.5">
                        <Clock className="w-3 h-3" /> Pending Acceptance
                      </span>
                    </div>
                  </div>

                  <button
                    onClick={() => handleCancelSentRequest(req._id)}
                    disabled={actionLoading[req._id]}
                    className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-xl transition"
                  >
                    Cancel Request
                  </button>
                </div>
              );
            })}
          </div>
        )
      ) : (
        /* Suggestions Tab */
        suggestions.length === 0 ? (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-12 text-center">
            <Sparkles className="w-16 h-16 text-slate-700 mx-auto mb-3" />
            <h3 className="text-lg font-semibold text-slate-200">No suggestions available</h3>
            <p className="text-slate-400 text-sm mt-1">Check back later as new members join the campus network.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {suggestions.map((u) => (
              <div key={u._id} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col justify-between hover:border-slate-700 transition shadow">
                <div>
                  <div className="flex items-start gap-3">
                    <img
                      src={u.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${u._id}`}
                      alt={u.fullName}
                      className="w-12 h-12 rounded-full border border-slate-700 object-cover cursor-pointer"
                      onClick={() => navigate(`/profile/${u._id}`)}
                    />
                    <div className="flex-1 min-w-0">
                      <h4
                        onClick={() => navigate(`/profile/${u._id}`)}
                        className="text-sm font-bold text-white truncate cursor-pointer hover:text-blue-400 transition"
                      >
                        {u.fullName}
                      </h4>
                      <p className="text-xs text-slate-400 capitalize">{u.role} • {u.department || 'PSG Member'}</p>
                      <span className="inline-block mt-1 px-2 py-0.5 bg-blue-950 text-blue-300 border border-blue-800/60 rounded text-[10px] font-semibold truncate max-w-full">
                        {u.suggestionReason}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between">
                  <span className="text-[11px] text-slate-500 truncate max-w-[50%]">
                    {u.titleOrDesignation || 'Campus Member'}
                  </span>
                  <button
                    onClick={() => handleSendRequest(u._id)}
                    disabled={actionLoading[u._id]}
                    className="px-4 py-1.5 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-xl shadow transition flex items-center gap-1.5"
                  >
                    <UserPlus className="w-3.5 h-3.5" /> Connect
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

