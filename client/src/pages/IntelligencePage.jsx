import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import {
  Sparkles,
  Users,
  Compass,
  Calendar,
  Briefcase,
  Award,
  TrendingUp,
  TrendingDown,
  Minus,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Info,
  RefreshCw,
  ExternalLink,
  ShieldCheck,
  Building2,
  UserPlus,
  Heart,
  MessageSquare,
  BookOpen
} from 'lucide-react';

const IntelligencePage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'people' | 'communities' | 'events' | 'opportunities' | 'mentors' | 'institutional'
  const [period, setPeriod] = useState('30d');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  // Data states
  const [personalIntel, setPersonalIntel] = useState(null);
  const [peopleRecs, setPeopleRecs] = useState([]);
  const [commRecs, setCommRecs] = useState([]);
  const [eventRecs, setEventRecs] = useState([]);
  const [oppRecs, setOppRecs] = useState([]);
  const [mentorRecs, setMentorRecs] = useState([]);
  const [mgmtIntel, setMgmtIntel] = useState(null);

  const isManagementOrAdmin = user?.role === 'admin' || user?.role === 'management' || user?.isManagementUser;

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3500);
  };

  // Load All Intelligence Data
  const loadIntelligence = async () => {
    try {
      setErrorMsg('');
      const [pRes, peopRes, cRes, evRes, oppRes, mRes] = await Promise.all([
        API.get(`/intelligence/personal?period=${period}`).catch((err) => ({ data: null })),
        API.get('/intelligence/people?limit=8').catch((err) => ({ data: null })),
        API.get('/intelligence/communities?limit=6').catch((err) => ({ data: null })),
        API.get('/intelligence/events?limit=6').catch((err) => ({ data: null })),
        API.get('/intelligence/opportunities?limit=6').catch((err) => ({ data: null })),
        API.get('/intelligence/mentors?limit=6').catch((err) => ({ data: null }))
      ]);

      if (pRes?.data?.success) setPersonalIntel(pRes.data);
      if (peopRes?.data?.success) setPeopleRecs(peopRes.data.recommendations || []);
      if (cRes?.data?.success) setCommRecs(cRes.data.recommendations || []);
      if (evRes?.data?.success) setEventRecs(evRes.data.recommendations || []);
      if (oppRes?.data?.success) setOppRecs(oppRes.data.recommendations || []);
      if (mRes?.data?.success) setMentorRecs(mRes.data.recommendations || []);

      if (isManagementOrAdmin) {
        const mgmtRes = await API.get(`/intelligence/management?period=${period}`).catch(() => ({ data: null }));
        if (mgmtRes?.data?.success) setMgmtIntel(mgmtRes.data);
      }
    } catch (err) {
      console.error('Failed to load intelligence:', err);
      setErrorMsg('Failed to load some intelligence insights. Please try refreshing.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadIntelligence();
  }, [period]);

  const handleRefresh = () => {
    setRefreshing(true);
    loadIntelligence();
  };

  // Helper for trend badge
  const renderTrendBadge = (trend) => {
    if (!trend) return null;
    const { direction, percentage, current, previous } = trend;
    let icon = <Minus size={13} color="var(--text-muted)" />;
    let bg = 'rgba(128, 128, 128, 0.12)';
    let color = 'var(--text-muted)';

    if (direction === 'up') {
      icon = <TrendingUp size={13} color="#10b981" />;
      bg = 'rgba(16, 185, 129, 0.12)';
      color = '#10b981';
    } else if (direction === 'down') {
      icon = <TrendingDown size={13} color="#ef4444" />;
      bg = 'rgba(239, 68, 68, 0.12)';
      color = '#ef4444';
    }

    return (
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '4px',
          padding: '2px 8px',
          borderRadius: '999px',
          background: bg,
          color: color,
          fontSize: '0.72rem',
          fontWeight: '700'
        }}
        title={`Current: ${current} vs Previous: ${previous}`}
      >
        {icon}
        {direction === 'up' ? `+${percentage}%` : direction === 'down' ? `-${percentage}%` : '0%'}
      </span>
    );
  };

  // Helper for explainability pill
  const renderReasonPill = (reason, reasonType) => {
    let bg = 'var(--accent-light-blue)';
    let color = 'var(--accent-primary)';

    if (reasonType === 'department_match') {
      bg = 'rgba(14, 165, 233, 0.12)';
      color = '#0284c7';
    } else if (reasonType === 'mutual_connections') {
      bg = 'rgba(168, 85, 247, 0.12)';
      color = '#9333ea';
    } else if (reasonType === 'interest_match' || reasonType === 'skill_match') {
      bg = 'rgba(16, 185, 129, 0.12)';
      color = '#059669';
    }

    return (
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '4px',
          padding: '3px 10px',
          borderRadius: '999px',
          background: bg,
          color: color,
          fontSize: '0.72rem',
          fontWeight: '600'
        }}
      >
        <Sparkles size={11} />
        {reason}
      </span>
    );
  };

  // Connect handler
  const handleConnect = async (targetUserId) => {
    try {
      const res = await API.post('/network/requests', { recipientId: targetUserId });
      if (res.data?.success) {
        showToast('Connection request sent!');
        setPeopleRecs((prev) => prev.filter((p) => p.user?._id !== targetUserId));
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to send request');
    }
  };

  // Join Community handler
  const handleJoinCommunity = async (commId) => {
    try {
      const res = await API.post(`/communities/${commId}/join`);
      if (res.data?.success) {
        showToast('Joined community successfully!');
        setCommRecs((prev) => prev.filter((c) => c.community?._id !== commId));
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to join community');
    }
  };

  return (
    <div style={{ width: '100%', maxWidth: '1280px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Toast */}
      {toastMsg && (
        <div
          style={{
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            zIndex: 9999,
            background: 'var(--bg-surface-elevated)',
            border: '1px solid var(--border-medium)',
            color: 'var(--text-primary)',
            padding: '12px 20px',
            borderRadius: '12px',
            boxShadow: 'var(--shadow-md)',
            fontSize: '0.86rem'
          }}
        >
          {toastMsg}
        </div>
      )}

      {/* HEADER SECTION */}
      <div
        className="hive-card"
        style={{
          padding: '24px 28px',
          borderRadius: '20px',
          background: 'linear-gradient(135deg, var(--bg-surface) 0%, var(--bg-surface-secondary, var(--bg-surface)) 100%)',
          border: '1px solid var(--border-subtle-gray)',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '20px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div
            style={{
              width: '52px',
              height: '52px',
              borderRadius: '14px',
              background: 'linear-gradient(135deg, #6366f1 0%, #4338ca 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              boxShadow: '0 4px 16px rgba(99, 102, 241, 0.25)'
            }}
          >
            <Sparkles size={26} />
          </div>
          <div>
            <h1 style={{ fontSize: '1.5rem', fontWeight: '800', color: 'var(--text-primary)', margin: 0, letterSpacing: '-0.02em' }}>
              Campus Intelligence & Discovery
            </h1>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', margin: '4px 0 0' }}>
              Real-time personalized recommendations, affinity scoring, and institutional insights powered by live Hive telemetry.
            </p>
          </div>
        </div>

        {/* Period Selector & Refresh */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div
            style={{
              display: 'flex',
              background: 'var(--bg-canvas)',
              borderRadius: '10px',
              padding: '3px',
              border: '1px solid var(--border-subtle-gray)'
            }}
          >
            {['7d', '30d', '90d', '1y'].map((p) => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                style={{
                  padding: '6px 12px',
                  borderRadius: '8px',
                  border: 'none',
                  background: period === p ? 'var(--accent-primary)' : 'transparent',
                  color: period === p ? '#ffffff' : 'var(--text-secondary)',
                  fontWeight: period === p ? '700' : '500',
                  fontSize: '0.78rem',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
              >
                {p.toUpperCase()}
              </button>
            ))}
          </div>

          <button
            onClick={handleRefresh}
            disabled={refreshing}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '10px',
              border: '1px solid var(--border-subtle-gray)',
              background: 'var(--bg-surface)',
              color: 'var(--text-primary)',
              fontSize: '0.82rem',
              fontWeight: '600',
              cursor: refreshing ? 'not-allowed' : 'pointer'
            }}
          >
            <RefreshCw size={14} className={refreshing ? 'spin' : ''} />
            {refreshing ? 'Updating...' : 'Refresh'}
          </button>
        </div>
      </div>

      {/* NAVIGATION TABS */}
      <div
        style={{
          display: 'flex',
          gap: '8px',
          overflowX: 'auto',
          paddingBottom: '4px',
          borderBottom: '1px solid var(--border-subtle-gray)'
        }}
      >
        {[
          { id: 'overview', label: 'Overview & Insights', icon: Sparkles },
          { id: 'people', label: `People (${peopleRecs.length})`, icon: Users },
          { id: 'communities', label: `Communities (${commRecs.length})`, icon: Compass },
          { id: 'events', label: `Events (${eventRecs.length})`, icon: Calendar },
          { id: 'opportunities', label: `Opportunities (${oppRecs.length})`, icon: Briefcase },
          { id: 'mentors', label: `Mentors (${mentorRecs.length})`, icon: Award },
          ...(isManagementOrAdmin ? [{ id: 'institutional', label: 'Institutional Intelligence', icon: Building2 }] : [])
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 16px',
                borderRadius: '10px',
                border: 'none',
                background: active ? 'var(--accent-light-blue)' : 'transparent',
                color: active ? 'var(--accent-light-blue-text)' : 'var(--text-secondary)',
                fontWeight: active ? '700' : '500',
                fontSize: '0.85rem',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                transition: 'all 0.15s ease'
              }}
            >
              <Icon size={16} color={active ? 'var(--accent-primary)' : 'var(--text-secondary)'} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {errorMsg && (
        <div
          style={{
            padding: '14px 18px',
            borderRadius: '12px',
            background: 'rgba(239, 68, 68, 0.08)',
            border: '1px solid rgba(239, 68, 68, 0.2)',
            color: '#ef4444',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            fontSize: '0.86rem'
          }}
        >
          <AlertCircle size={18} />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* TAB CONTENT: OVERVIEW */}
      {activeTab === 'overview' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {/* PERSONAL INSIGHT ENGINE SUMMARY CARDS */}
          <div>
            <h2 style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-primary)', marginBottom: '14px' }}>
              Your Activity & Engagement Trends ({period})
            </h2>

            {personalIntel?.isSparse ? (
              <div
                className="hive-card"
                style={{
                  padding: '24px',
                  borderRadius: '16px',
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border-subtle-gray)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '16px'
                }}
              >
                <Info size={24} color="var(--accent-primary)" />
                <div>
                  <h3 style={{ fontSize: '0.95rem', fontWeight: '700', color: 'var(--text-primary)', margin: 0 }}>
                    Building Your Campus Baseline
                  </h3>
                  <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', margin: '4px 0 0' }}>
                    Activity is still sparse for this {period} window. As you participate in discussions, attend events, and connect with peers, your personalized growth trends and velocity will populate here.
                  </p>
                </div>
              </div>
            ) : null}

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: '16px',
                marginTop: '12px'
              }}
            >
              {/* Card 1: Posts */}
              <div className="hive-card" style={{ padding: '18px 20px', borderRadius: '16px', border: '1px solid var(--border-subtle-gray)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <span style={{ fontSize: '0.8rem', fontWeight: '600', color: 'var(--text-secondary)' }}>Posts Created</span>
                  {renderTrendBadge(personalIntel?.trends?.posts)}
                </div>
                <div style={{ fontSize: '1.8rem', fontWeight: '800', color: 'var(--text-primary)', marginTop: '8px' }}>
                  {personalIntel?.metrics?.postsCreated ?? 0}
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                  {personalIntel?.trends?.posts?.previous ?? 0} in previous {period}
                </div>
              </div>

              {/* Card 2: Engagement */}
              <div className="hive-card" style={{ padding: '18px 20px', borderRadius: '16px', border: '1px solid var(--border-subtle-gray)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <span style={{ fontSize: '0.8rem', fontWeight: '600', color: 'var(--text-secondary)' }}>Engagement Received</span>
                  {renderTrendBadge(personalIntel?.trends?.engagement)}
                </div>
                <div style={{ fontSize: '1.8rem', fontWeight: '800', color: 'var(--text-primary)', marginTop: '8px' }}>
                  {personalIntel?.metrics?.engagementReceived ?? 0}
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                  Likes & comments on your posts
                </div>
              </div>

              {/* Card 3: Network Connections */}
              <div className="hive-card" style={{ padding: '18px 20px', borderRadius: '16px', border: '1px solid var(--border-subtle-gray)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <span style={{ fontSize: '0.8rem', fontWeight: '600', color: 'var(--text-secondary)' }}>Active Connections</span>
                  {renderTrendBadge(personalIntel?.trends?.connections)}
                </div>
                <div style={{ fontSize: '1.8rem', fontWeight: '800', color: 'var(--text-primary)', marginTop: '8px' }}>
                  {personalIntel?.metrics?.connectionsActive ?? 0}
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                  Peer & faculty network size
                </div>
              </div>

              {/* Card 4: Event Participation */}
              <div className="hive-card" style={{ padding: '18px 20px', borderRadius: '16px', border: '1px solid var(--border-subtle-gray)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <span style={{ fontSize: '0.8rem', fontWeight: '600', color: 'var(--text-secondary)' }}>Events Registered</span>
                  {renderTrendBadge(personalIntel?.trends?.events)}
                </div>
                <div style={{ fontSize: '1.8rem', fontWeight: '800', color: 'var(--text-primary)', marginTop: '8px' }}>
                  {personalIntel?.metrics?.eventRegistrations ?? 0}
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                  Campus workshops & events
                </div>
              </div>
            </div>
          </div>

          {/* EXPLAINABLE INSIGHT CALLOUTS */}
          {personalIntel?.insights && personalIntel.insights.length > 0 && (
            <div>
              <h2 style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-primary)', marginBottom: '14px' }}>
                Actionable Insights for You
              </h2>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '14px' }}>
                {personalIntel.insights.map((ins, idx) => (
                  <div
                    key={idx}
                    className="hive-card"
                    style={{
                      padding: '16px 20px',
                      borderRadius: '14px',
                      borderLeft: '4px solid var(--accent-primary)',
                      background: 'var(--bg-surface)'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                      <Sparkles size={16} color="var(--accent-primary)" />
                      <span style={{ fontSize: '0.88rem', fontWeight: '700', color: 'var(--text-primary)' }}>{ins.title}</span>
                    </div>
                    <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
                      {ins.message}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TOP RECOMMENDATIONS PREVIEW GRID */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '20px' }}>
            {/* Top People Preview */}
            <div className="hive-card" style={{ padding: '20px', borderRadius: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Users size={18} color="var(--accent-primary)" />
                  <span style={{ fontSize: '0.95rem', fontWeight: '700', color: 'var(--text-primary)' }}>People You May Know</span>
                </div>
                <button
                  onClick={() => setActiveTab('people')}
                  style={{ background: 'none', border: 'none', color: 'var(--accent-primary)', fontSize: '0.8rem', fontWeight: '700', cursor: 'pointer' }}
                >
                  View All
                </button>
              </div>

              {peopleRecs.length === 0 ? (
                <div style={{ padding: '24px 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                  No people recommendations right now.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {peopleRecs.slice(0, 3).map((rec) => (
                    <div
                      key={rec.user?._id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '10px 12px',
                        borderRadius: '12px',
                        background: 'var(--bg-canvas)'
                      }}
                    >
                      <div
                        onClick={() => navigate(`/profile/${rec.user?._id}`)}
                        style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', flex: 1, minWidth: 0 }}
                      >
                        <img
                          src={rec.user?.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${encodeURIComponent(rec.user?.email || 'u')}`}
                          alt={rec.user?.fullName}
                          style={{ width: '38px', height: '38px', borderRadius: '50%', objectFit: 'cover' }}
                        />
                        <div style={{ minWidth: 0 }}>
                          <span style={{ fontSize: '0.84rem', fontWeight: '700', color: 'var(--text-primary)', display: 'block' }}>
                            {rec.user?.fullName}
                          </span>
                          <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'block' }}>
                            {rec.reason}
                          </span>
                        </div>
                      </div>
                      <button
                        onClick={() => handleConnect(rec.user?._id)}
                        style={{
                          padding: '6px 12px',
                          borderRadius: '8px',
                          border: 'none',
                          background: 'var(--accent-primary)',
                          color: '#ffffff',
                          fontSize: '0.76rem',
                          fontWeight: '700',
                          cursor: 'pointer'
                        }}
                      >
                        Connect
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Top Communities Preview */}
            <div className="hive-card" style={{ padding: '20px', borderRadius: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Compass size={18} color="var(--accent-primary)" />
                  <span style={{ fontSize: '0.95rem', fontWeight: '700', color: 'var(--text-primary)' }}>Communities to Explore</span>
                </div>
                <button
                  onClick={() => setActiveTab('communities')}
                  style={{ background: 'none', border: 'none', color: 'var(--accent-primary)', fontSize: '0.8rem', fontWeight: '700', cursor: 'pointer' }}
                >
                  View All
                </button>
              </div>

              {commRecs.length === 0 ? (
                <div style={{ padding: '24px 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                  No new communities to suggest right now.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {commRecs.slice(0, 3).map((rec) => (
                    <div
                      key={rec.community?._id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '10px 12px',
                        borderRadius: '12px',
                        background: 'var(--bg-canvas)'
                      }}
                    >
                      <div
                        onClick={() => navigate(`/communities/${rec.community?._id}`)}
                        style={{ cursor: 'pointer', flex: 1, minWidth: 0 }}
                      >
                        <span style={{ fontSize: '0.84rem', fontWeight: '700', color: 'var(--text-primary)', display: 'block' }}>
                          {rec.community?.name}
                        </span>
                        <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'block' }}>
                          {rec.reason} • {rec.community?.members?.length || 0} members
                        </span>
                      </div>
                      <button
                        onClick={() => handleJoinCommunity(rec.community?._id)}
                        style={{
                          padding: '6px 12px',
                          borderRadius: '8px',
                          border: 'none',
                          background: 'var(--accent-light-blue)',
                          color: 'var(--accent-primary)',
                          fontSize: '0.76rem',
                          fontWeight: '700',
                          cursor: 'pointer'
                        }}
                      >
                        Join
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Top Events Preview */}
            <div className="hive-card" style={{ padding: '20px', borderRadius: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Calendar size={18} color="var(--accent-primary)" />
                  <span style={{ fontSize: '0.95rem', fontWeight: '700', color: 'var(--text-primary)' }}>Recommended Events</span>
                </div>
                <button
                  onClick={() => setActiveTab('events')}
                  style={{ background: 'none', border: 'none', color: 'var(--accent-primary)', fontSize: '0.8rem', fontWeight: '700', cursor: 'pointer' }}
                >
                  View All
                </button>
              </div>

              {eventRecs.length === 0 ? (
                <div style={{ padding: '24px 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                  No upcoming recommended events found.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {eventRecs.slice(0, 3).map((rec) => (
                    <div
                      key={rec.event?._id}
                      onClick={() => navigate('/events')}
                      style={{
                        padding: '12px',
                        borderRadius: '12px',
                        background: 'var(--bg-canvas)',
                        cursor: 'pointer'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <span style={{ fontSize: '0.84rem', fontWeight: '700', color: 'var(--text-primary)' }}>
                          {rec.event?.title}
                        </span>
                        {renderReasonPill(rec.reason, rec.reasonType)}
                      </div>
                      <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '4px', display: 'block' }}>
                        {new Date(rec.event?.date).toLocaleDateString()} • {rec.event?.location || 'Campus'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Top Opportunities Preview */}
            <div className="hive-card" style={{ padding: '20px', borderRadius: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Briefcase size={18} color="var(--accent-primary)" />
                  <span style={{ fontSize: '0.95rem', fontWeight: '700', color: 'var(--text-primary)' }}>Opportunities For You</span>
                </div>
                <button
                  onClick={() => setActiveTab('opportunities')}
                  style={{ background: 'none', border: 'none', color: 'var(--accent-primary)', fontSize: '0.8rem', fontWeight: '700', cursor: 'pointer' }}
                >
                  View All
                </button>
              </div>

              {oppRecs.length === 0 ? (
                <div style={{ padding: '24px 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                  No opportunities currently match your profile.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {oppRecs.slice(0, 3).map((rec) => (
                    <div
                      key={rec.opportunity?._id}
                      onClick={() => navigate('/alumni')}
                      style={{
                        padding: '12px',
                        borderRadius: '12px',
                        background: 'var(--bg-canvas)',
                        cursor: 'pointer'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <span style={{ fontSize: '0.84rem', fontWeight: '700', color: 'var(--text-primary)' }}>
                          {rec.opportunity?.title}
                        </span>
                        <span
                          style={{
                            fontSize: '0.7rem',
                            fontWeight: '700',
                            padding: '2px 8px',
                            borderRadius: '999px',
                            background: rec.eligibilityStatus === 'eligible' ? 'rgba(16, 185, 129, 0.12)' : 'rgba(234, 179, 8, 0.12)',
                            color: rec.eligibilityStatus === 'eligible' ? '#059669' : '#b45309'
                          }}
                        >
                          {rec.eligibilityStatus === 'eligible' ? 'Eligible' : 'Relevant'}
                        </span>
                      </div>
                      <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '4px', display: 'block' }}>
                        {rec.opportunity?.company || 'Campus Partner'} • {rec.reason}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB CONTENT: PEOPLE */}
      {activeTab === 'people' && (
        <div>
          <div style={{ marginBottom: '18px' }}>
            <h2 style={{ fontSize: '1.2rem', fontWeight: '800', color: 'var(--text-primary)', margin: 0 }}>
              People You May Know ({peopleRecs.length})
            </h2>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', margin: '4px 0 0' }}>
              Personalized peer and faculty suggestions based on mutual connections, shared department, and common interests.
            </p>
          </div>

          {peopleRecs.length === 0 ? (
            <div className="hive-card" style={{ padding: '48px 24px', textAlign: 'center', borderRadius: '16px' }}>
              <Users size={36} color="var(--text-muted)" style={{ margin: '0 auto 12px' }} />
              <h3 style={{ fontSize: '1rem', fontWeight: '700', color: 'var(--text-primary)', margin: 0 }}>
                No People Recommendations Right Now
              </h3>
              <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', maxWidth: '420px', margin: '8px auto 0' }}>
                Join communities and interact with campus discussions to unlock smart peer suggestions.
              </p>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '16px' }}>
              {peopleRecs.map((rec) => (
                <div
                  key={rec.user?._id}
                  className="hive-card"
                  style={{
                    padding: '20px',
                    borderRadius: '16px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '16px'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                    <img
                      src={rec.user?.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${encodeURIComponent(rec.user?.email || 'u')}`}
                      alt={rec.user?.fullName}
                      style={{ width: '48px', height: '48px', borderRadius: '50%', objectFit: 'cover' }}
                    />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <span
                        onClick={() => navigate(`/profile/${rec.user?._id}`)}
                        style={{ fontSize: '0.92rem', fontWeight: '700', color: 'var(--text-primary)', display: 'block', cursor: 'pointer' }}
                      >
                        {rec.user?.fullName}
                      </span>
                      <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'block' }}>
                        {rec.user?.department || rec.user?.role}
                      </span>
                    </div>
                  </div>

                  <div>
                    <div style={{ marginBottom: '10px' }}>
                      {renderReasonPill(rec.reason, rec.reasonType)}
                    </div>
                    {rec.user?.bio && (
                      <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', margin: 0, lineClamp: 2, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                        {rec.user?.bio}
                      </p>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      onClick={() => handleConnect(rec.user?._id)}
                      style={{
                        flex: 1,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px',
                        padding: '8px 14px',
                        borderRadius: '10px',
                        border: 'none',
                        background: 'var(--accent-primary)',
                        color: '#ffffff',
                        fontSize: '0.82rem',
                        fontWeight: '700',
                        cursor: 'pointer'
                      }}
                    >
                      <UserPlus size={14} />
                      <span>Connect</span>
                    </button>
                    <button
                      onClick={() => navigate(`/profile/${rec.user?._id}`)}
                      style={{
                        padding: '8px 14px',
                        borderRadius: '10px',
                        border: '1px solid var(--border-subtle-gray)',
                        background: 'transparent',
                        color: 'var(--text-primary)',
                        fontSize: '0.82rem',
                        fontWeight: '600',
                        cursor: 'pointer'
                      }}
                    >
                      Profile
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB CONTENT: COMMUNITIES */}
      {activeTab === 'communities' && (
        <div>
          <div style={{ marginBottom: '18px' }}>
            <h2 style={{ fontSize: '1.2rem', fontWeight: '800', color: 'var(--text-primary)', margin: 0 }}>
              Communities to Explore ({commRecs.length})
            </h2>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', margin: '4px 0 0' }}>
              Public campus clubs, study groups, and interest communities matching your department and hobbies.
            </p>
          </div>

          {commRecs.length === 0 ? (
            <div className="hive-card" style={{ padding: '48px 24px', textAlign: 'center', borderRadius: '16px' }}>
              <Compass size={36} color="var(--text-muted)" style={{ margin: '0 auto 12px' }} />
              <h3 style={{ fontSize: '1rem', fontWeight: '700', color: 'var(--text-primary)', margin: 0 }}>
                You've Explored All Top Recommendations
              </h3>
              <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', maxWidth: '420px', margin: '8px auto 0' }}>
                Visit the Communities hub to browse full categories or start your own student club.
              </p>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '16px' }}>
              {commRecs.map((rec) => (
                <div
                  key={rec.community?._id}
                  className="hive-card"
                  style={{
                    padding: '20px',
                    borderRadius: '16px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '16px'
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                      <span
                        onClick={() => navigate(`/communities/${rec.community?._id}`)}
                        style={{ fontSize: '1rem', fontWeight: '800', color: 'var(--text-primary)', cursor: 'pointer' }}
                      >
                        {rec.community?.name}
                      </span>
                      <span
                        style={{
                          fontSize: '0.68rem',
                          fontWeight: '700',
                          padding: '2px 8px',
                          borderRadius: '999px',
                          background: 'rgba(16, 185, 129, 0.12)',
                          color: '#059669'
                        }}
                      >
                        Public
                      </span>
                    </div>

                    <div style={{ marginBottom: '10px' }}>
                      {renderReasonPill(rec.reason, rec.reasonType)}
                    </div>

                    <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.4 }}>
                      {rec.community?.description || 'Active campus community discussion space.'}
                    </p>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid var(--border-subtle-gray)', paddingTop: '12px' }}>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      {rec.community?.members?.length || 0} members
                    </span>
                    <button
                      onClick={() => handleJoinCommunity(rec.community?._id)}
                      style={{
                        padding: '6px 14px',
                        borderRadius: '8px',
                        border: 'none',
                        background: 'var(--accent-primary)',
                        color: '#ffffff',
                        fontSize: '0.78rem',
                        fontWeight: '700',
                        cursor: 'pointer'
                      }}
                    >
                      Join Community
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB CONTENT: EVENTS */}
      {activeTab === 'events' && (
        <div>
          <div style={{ marginBottom: '18px' }}>
            <h2 style={{ fontSize: '1.2rem', fontWeight: '800', color: 'var(--text-primary)', margin: 0 }}>
              Recommended Events for You ({eventRecs.length})
            </h2>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', margin: '4px 0 0' }}>
              Campus workshops, talks, and symposiums tailored to your academic department and student clubs.
            </p>
          </div>

          {eventRecs.length === 0 ? (
            <div className="hive-card" style={{ padding: '48px 24px', textAlign: 'center', borderRadius: '16px' }}>
              <Calendar size={36} color="var(--text-muted)" style={{ margin: '0 auto 12px' }} />
              <h3 style={{ fontSize: '1rem', fontWeight: '700', color: 'var(--text-primary)', margin: 0 }}>
                No Upcoming Events Found
              </h3>
              <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', maxWidth: '420px', margin: '8px auto 0' }}>
                Check the campus calendar regularly or register for department alerts.
              </p>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '16px' }}>
              {eventRecs.map((rec) => (
                <div
                  key={rec.event?._id}
                  className="hive-card"
                  style={{
                    padding: '20px',
                    borderRadius: '16px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '14px'
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                      <span style={{ fontSize: '1rem', fontWeight: '800', color: 'var(--text-primary)' }}>
                        {rec.event?.title}
                      </span>
                    </div>

                    <div style={{ marginBottom: '10px' }}>
                      {renderReasonPill(rec.reason, rec.reasonType)}
                    </div>

                    <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.4 }}>
                      {rec.event?.description || 'Join peers and faculty for this upcoming campus session.'}
                    </p>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    <span>📅 {new Date(rec.event?.date).toLocaleDateString()}</span>
                    <span>📍 {rec.event?.location || 'Campus Auditorium'}</span>
                  </div>

                  <button
                    onClick={() => navigate('/events')}
                    style={{
                      width: '100%',
                      padding: '8px',
                      borderRadius: '10px',
                      border: 'none',
                      background: 'var(--accent-primary)',
                      color: '#ffffff',
                      fontSize: '0.82rem',
                      fontWeight: '700',
                      cursor: 'pointer'
                    }}
                  >
                    View & Register
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB CONTENT: OPPORTUNITIES */}
      {activeTab === 'opportunities' && (
        <div>
          <div style={{ marginBottom: '18px' }}>
            <h2 style={{ fontSize: '1.2rem', fontWeight: '800', color: 'var(--text-primary)', margin: 0 }}>
              Opportunities Matching Your Profile ({oppRecs.length})
            </h2>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', margin: '4px 0 0' }}>
              Internships, research roles, and campus openings with real eligibility scoring.
            </p>
          </div>

          {oppRecs.length === 0 ? (
            <div className="hive-card" style={{ padding: '48px 24px', textAlign: 'center', borderRadius: '16px' }}>
              <Briefcase size={36} color="var(--text-muted)" style={{ margin: '0 auto 12px' }} />
              <h3 style={{ fontSize: '1rem', fontWeight: '700', color: 'var(--text-primary)', margin: 0 }}>
                No Active Opportunities Matching Current Filters
              </h3>
              <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', maxWidth: '420px', margin: '8px auto 0' }}>
                Visit the Alumni & Opportunities portal to view all available listings.
              </p>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '16px' }}>
              {oppRecs.map((rec) => (
                <div
                  key={rec.opportunity?._id}
                  className="hive-card"
                  style={{
                    padding: '20px',
                    borderRadius: '16px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '14px'
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                      <span style={{ fontSize: '1rem', fontWeight: '800', color: 'var(--text-primary)' }}>
                        {rec.opportunity?.title}
                      </span>
                      <span
                        style={{
                          fontSize: '0.72rem',
                          fontWeight: '700',
                          padding: '3px 8px',
                          borderRadius: '999px',
                          background: rec.eligibilityStatus === 'eligible' ? 'rgba(16, 185, 129, 0.12)' : 'rgba(234, 179, 8, 0.12)',
                          color: rec.eligibilityStatus === 'eligible' ? '#059669' : '#b45309'
                        }}
                      >
                        {rec.eligibilityStatus === 'eligible' ? 'Eligible' : 'Potentially Relevant'}
                      </span>
                    </div>

                    <div style={{ marginBottom: '10px' }}>
                      {renderReasonPill(rec.reason, rec.reasonType)}
                    </div>

                    <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.4 }}>
                      {rec.opportunity?.description || 'Campus hiring initiative.'}
                    </p>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    <span>🏢 {rec.opportunity?.company || 'Campus Partner'}</span>
                    <span>📍 {rec.opportunity?.location || 'On-Campus / Remote'}</span>
                  </div>

                  <button
                    onClick={() => navigate('/alumni')}
                    style={{
                      width: '100%',
                      padding: '8px',
                      borderRadius: '10px',
                      border: 'none',
                      background: 'var(--accent-primary)',
                      color: '#ffffff',
                      fontSize: '0.82rem',
                      fontWeight: '700',
                      cursor: 'pointer'
                    }}
                  >
                    View Details & Apply
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB CONTENT: MENTORS */}
      {activeTab === 'mentors' && (
        <div>
          <div style={{ marginBottom: '18px' }}>
            <h2 style={{ fontSize: '1.2rem', fontWeight: '800', color: 'var(--text-primary)', margin: 0 }}>
              Recommended Mentors ({mentorRecs.length})
            </h2>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', margin: '4px 0 0' }}>
              Connect with verified alumni leaders and faculty mentors in your field of study.
            </p>
          </div>

          {mentorRecs.length === 0 ? (
            <div className="hive-card" style={{ padding: '48px 24px', textAlign: 'center', borderRadius: '16px' }}>
              <Award size={36} color="var(--text-muted)" style={{ margin: '0 auto 12px' }} />
              <h3 style={{ fontSize: '1rem', fontWeight: '700', color: 'var(--text-primary)', margin: 0 }}>
                No Available Mentors In Your Criteria
              </h3>
              <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', maxWidth: '420px', margin: '8px auto 0' }}>
                Browse the Alumni directory to discover more mentors or check back next week.
              </p>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '16px' }}>
              {mentorRecs.map((rec) => (
                <div
                  key={rec.mentor?._id}
                  className="hive-card"
                  style={{
                    padding: '20px',
                    borderRadius: '16px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '16px'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                    <img
                      src={rec.mentor?.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${encodeURIComponent(rec.mentor?.email || 'm')}`}
                      alt={rec.mentor?.fullName}
                      style={{ width: '48px', height: '48px', borderRadius: '50%', objectFit: 'cover' }}
                    />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <span
                        onClick={() => navigate(`/profile/${rec.mentor?._id}`)}
                        style={{ fontSize: '0.92rem', fontWeight: '700', color: 'var(--text-primary)', display: 'block', cursor: 'pointer' }}
                      >
                        {rec.mentor?.fullName}
                      </span>
                      <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'block' }}>
                        {rec.mentor?.department || rec.mentor?.role}
                      </span>
                    </div>
                  </div>

                  <div>
                    <div style={{ marginBottom: '10px' }}>
                      {renderReasonPill(rec.reason, rec.reasonType)}
                    </div>
                    {rec.mentor?.bio && (
                      <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', margin: 0, lineClamp: 2, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                        {rec.mentor?.bio}
                      </p>
                    )}
                  </div>

                  <button
                    onClick={() => navigate('/alumni')}
                    style={{
                      width: '100%',
                      padding: '8px',
                      borderRadius: '10px',
                      border: 'none',
                      background: 'var(--accent-primary)',
                      color: '#ffffff',
                      fontSize: '0.82rem',
                      fontWeight: '700',
                      cursor: 'pointer'
                    }}
                  >
                    Request Mentorship
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB CONTENT: INSTITUTIONAL INTELLIGENCE (MANAGEMENT & ADMIN) */}
      {activeTab === 'institutional' && isManagementOrAdmin && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <div>
            <h2 style={{ fontSize: '1.2rem', fontWeight: '800', color: 'var(--text-primary)', margin: 0 }}>
              Institutional Governance Intelligence ({period})
            </h2>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', margin: '4px 0 0' }}>
              Aggregated cross-departmental engagement, club health, and campus velocity. Zero fake metrics.
            </p>
          </div>

          {/* Institutional KPI Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
            <div className="hive-card" style={{ padding: '18px 20px', borderRadius: '16px' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-secondary)' }}>Active Departments</span>
              <div style={{ fontSize: '1.8rem', fontWeight: '800', color: 'var(--text-primary)', marginTop: '8px' }}>
                {mgmtIntel?.totals?.activeDepartments ?? 0}
              </div>
            </div>

            <div className="hive-card" style={{ padding: '18px 20px', borderRadius: '16px' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-secondary)' }}>Recognized Clubs</span>
              <div style={{ fontSize: '1.8rem', fontWeight: '800', color: 'var(--text-primary)', marginTop: '8px' }}>
                {mgmtIntel?.totals?.activeClubs ?? 0}
              </div>
            </div>

            <div className="hive-card" style={{ padding: '18px 20px', borderRadius: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <span style={{ fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-secondary)' }}>Campus Posts</span>
                {renderTrendBadge(mgmtIntel?.trends?.posts)}
              </div>
              <div style={{ fontSize: '1.8rem', fontWeight: '800', color: 'var(--text-primary)', marginTop: '8px' }}>
                {mgmtIntel?.totals?.totalInstitutionalPosts ?? 0}
              </div>
            </div>

            <div className="hive-card" style={{ padding: '18px 20px', borderRadius: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <span style={{ fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-secondary)' }}>Institutional Events</span>
                {renderTrendBadge(mgmtIntel?.trends?.events)}
              </div>
              <div style={{ fontSize: '1.8rem', fontWeight: '800', color: 'var(--text-primary)', marginTop: '8px' }}>
                {mgmtIntel?.totals?.totalInstitutionalEvents ?? 0}
              </div>
            </div>
          </div>

          {/* Department Breakdown Table */}
          <div className="hive-card" style={{ padding: '20px', borderRadius: '16px' }}>
            <h3 style={{ fontSize: '1rem', fontWeight: '800', color: 'var(--text-primary)', marginBottom: '14px' }}>
              Department Engagement & Activity
            </h3>
            {mgmtIntel?.departments?.length === 0 ? (
              <div style={{ padding: '20px 0', textAlign: 'center', color: 'var(--text-muted)' }}>
                No active departments recorded.
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.84rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border-subtle-gray)', color: 'var(--text-secondary)' }}>
                      <th style={{ padding: '10px 12px' }}>Department Name</th>
                      <th style={{ padding: '10px 12px' }}>Members</th>
                      <th style={{ padding: '10px 12px' }}>Posts in Period</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mgmtIntel?.departments?.map((dept, idx) => (
                      <tr key={idx} style={{ borderBottom: '1px solid var(--border-subtle-gray)' }}>
                        <td style={{ padding: '12px', fontWeight: '700', color: 'var(--text-primary)' }}>{dept.name}</td>
                        <td style={{ padding: '12px', color: 'var(--text-secondary)' }}>{dept.memberCount}</td>
                        <td style={{ padding: '12px', color: 'var(--text-secondary)' }}>{dept.postsCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default IntelligencePage;

