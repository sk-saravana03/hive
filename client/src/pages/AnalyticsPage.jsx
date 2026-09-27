import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import StatCard from '../components/analytics/StatCard';
import ChartCard from '../components/analytics/ChartCard';
import {
  BarChart3,
  Users,
  MessageSquare,
  Building,
  Calendar,
  Briefcase,
  Bell,
  Heart,
  Share2,
  FileText,
  ShieldCheck,
  RefreshCw,
  UserCheck,
  TrendingUp,
  Layers
} from 'lucide-react';

const AnalyticsPage = () => {
  const { user } = useAuth();

  const [activeTab, setActiveTab] = useState('personal'); // 'personal' | 'org' | 'system'
  const [period, setPeriod] = useState('7d');

  // Personal state
  const [personalData, setPersonalData] = useState(null);
  const [personalLoading, setPersonalLoading] = useState(true);

  // Org state
  const [orgsList, setOrgsList] = useState([]);
  const [selectedOrgId, setSelectedOrgId] = useState('');
  const [orgData, setOrgData] = useState(null);
  const [orgLoading, setOrgLoading] = useState(false);
  const [orgError, setOrgError] = useState(null);

  // System state
  const [systemData, setSystemData] = useState(null);
  const [systemLoading, setSystemLoading] = useState(false);

  // Toast
  const [errorMsg, setErrorMsg] = useState('');

  // 1. Fetch Personal User Analytics
  const fetchPersonalAnalytics = async (p = period) => {
    try {
      setPersonalLoading(true);
      const res = await API.get(`/analytics/me?period=${p}`);
      if (res.data.success) {
        setPersonalData(res.data);
      }
    } catch (err) {
      console.error('Error fetching personal analytics:', err);
    } finally {
      setPersonalLoading(false);
    }
  };

  // 2. Fetch User's Organizations or All Organizations if Admin
  const fetchOrgs = async () => {
    try {
      const res = await API.get('/admin/organizations');
      if (res.data.success) {
        const orgs = res.data.organizations || [];
        setOrgsList(orgs);
        if (orgs.length > 0 && !selectedOrgId) {
          setSelectedOrgId(orgs[0]._id);
        }
      }
    } catch (err) {
      console.error('Error fetching orgs for analytics:', err);
    }
  };

  // 3. Fetch Organization Analytics
  const fetchOrgAnalytics = async (orgId = selectedOrgId, p = period) => {
    if (!orgId) return;
    try {
      setOrgLoading(true);
      setOrgError(null);
      const res = await API.get(`/analytics/organizations/${orgId}?period=${p}`);
      if (res.data.success) {
        setOrgData(res.data);
      }
    } catch (err) {
      console.error('Error fetching org analytics:', err);
      setOrgError(err.response?.data?.message || 'Failed to load organization analytics.');
    } finally {
      setOrgLoading(false);
    }
  };

  // 4. Fetch System Admin Analytics
  const fetchSystemAnalytics = async (p = period) => {
    try {
      setSystemLoading(true);
      const res = await API.get(`/analytics/admin/overview?period=${p}`);
      if (res.data.success) {
        setSystemData(res.data);
      }
    } catch (err) {
      console.error('Error fetching system analytics:', err);
    } finally {
      setSystemLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'personal') {
      fetchPersonalAnalytics(period);
    } else if (activeTab === 'org') {
      fetchOrgs();
      if (selectedOrgId) {
        fetchOrgAnalytics(selectedOrgId, period);
      }
    } else if (activeTab === 'system' && user?.role === 'admin') {
      fetchSystemAnalytics(period);
    }
  }, [activeTab, period, selectedOrgId]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      
      {/* HEADER CARD */}
      <div className="hive-card" style={{ padding: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{
            width: '42px',
            height: '42px',
            borderRadius: '10px',
            background: 'var(--bg-surface-secondary)',
            border: '1px solid var(--border-medium)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}>
            <BarChart3 size={22} color="var(--text-primary)" />
          </div>
          <div>
            <h1 className="heading-font" style={{ fontSize: '1.3rem', fontWeight: '800', color: 'var(--text-primary)', margin: 0 }}>
              HIVE Analytics & Insights Hub
            </h1>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              Real-time MongoDB Performance Metrics & System Activity Aggregations
            </span>
          </div>
        </div>

        <button
          onClick={() => {
            if (activeTab === 'personal') fetchPersonalAnalytics(period);
            if (activeTab === 'org') fetchOrgAnalytics(selectedOrgId, period);
            if (activeTab === 'system') fetchSystemAnalytics(period);
          }}
          className="btn-ghost"
          style={{ fontSize: '0.8rem', padding: '6px 12px' }}
        >
          <RefreshCw size={14} />
          <span>Refresh Data</span>
        </button>
      </div>

      {/* NAVIGATION TABS */}
      <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid var(--border-subtle)', overflowX: 'auto' }}>
        {[
          { id: 'personal', label: 'My Dashboard', icon: TrendingUp },
          { id: 'org', label: 'Organization Analytics', icon: Building },
          ...(user?.role === 'admin' ? [{ id: 'system', label: 'Platform Admin Analytics', icon: ShieldCheck }] : [])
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
                padding: '10px 18px',
                borderRadius: '6px 6px 0 0',
                border: 'none',
                background: isActive ? 'var(--bg-surface-hover)' : 'transparent',
                color: isActive ? 'var(--text-primary)' : 'var(--text-muted)',
                fontWeight: isActive ? '700' : '500',
                fontSize: '0.85rem',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
                whiteSpace: 'nowrap'
              }}
            >
              <Icon size={16} color={isActive ? 'var(--text-primary)' : 'var(--text-muted)'} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: PERSONAL DASHBOARD */}
      {activeTab === 'personal' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {personalLoading ? (
            <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
              Computing personal analytics from database...
            </div>
          ) : personalData?.metrics ? (
            <>
              {/* STAT CARDS GRID */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px' }}>
                <StatCard
                  title="Total Connections"
                  value={personalData.metrics.network.connectionsCount}
                  subtitle={`${personalData.metrics.network.pendingRequestsCount} pending requests`}
                  icon={Users}
                />
                <StatCard
                  title="Posts Authored"
                  value={personalData.metrics.content.postsCount}
                  subtitle={`${personalData.metrics.content.savedPostsCount} saved posts`}
                  icon={FileText}
                />
                <StatCard
                  title="Likes Received"
                  value={personalData.metrics.content.totalLikesReceived}
                  subtitle="Total engagement on posts"
                  icon={Heart}
                />
                <StatCard
                  title="Comments Received"
                  value={personalData.metrics.content.totalCommentsReceived}
                  subtitle="Threaded discussion replies"
                  icon={MessageSquare}
                />
                <StatCard
                  title="Unread Messages"
                  value={personalData.metrics.messaging.unreadMessagesCount}
                  subtitle={`${personalData.metrics.messaging.activeConversationsCount} active conversations`}
                  icon={MessageSquare}
                />
                <StatCard
                  title="Upcoming Events"
                  value={personalData.metrics.events.upcomingEventsCount}
                  subtitle={`${personalData.metrics.events.createdEventsCount} organized events`}
                  icon={Calendar}
                />
                <StatCard
                  title="Active Mentorships"
                  value={personalData.metrics.professional.activeMentorshipsCount}
                  subtitle={`${personalData.metrics.professional.pendingMentorshipRequestsCount} pending requests`}
                  icon={Briefcase}
                />
                <StatCard
                  title="Unread Alerts"
                  value={personalData.metrics.notifications.unreadNotificationsCount}
                  subtitle="System & social notifications"
                  icon={Bell}
                />
              </div>

              {/* ACTIVITY TIME SERIES CHART */}
              <ChartCard
                title="Post Creation & Engagement Activity"
                data={personalData.activityTimeline || []}
                period={period}
                onPeriodChange={(p) => setPeriod(p)}
                valueKey="count"
                labelKey="_id"
                type="line"
              />
            </>
          ) : null}
        </div>
      )}

      {/* TAB 2: ORGANIZATION ANALYTICS */}
      {activeTab === 'org' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* ORG SELECTOR BAR */}
          <div className="hive-card" style={{ padding: '14px', display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: '220px' }}>
              <Building size={18} color="var(--text-primary)" />
              <span style={{ fontSize: '0.85rem', fontWeight: '700', color: 'var(--text-primary)' }}>Select Organization:</span>
              <select
                value={selectedOrgId}
                onChange={(e) => setSelectedOrgId(e.target.value)}
                className="hive-input"
                style={{ width: 'auto', fontSize: '0.85rem', padding: '6px 12px' }}
              >
                {orgsList.map(o => (
                  <option key={o._id} value={o._id}>
                    {o.fullName} ({o.role})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {orgLoading ? (
            <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
              Computing organization metrics from database...
            </div>
          ) : orgError ? (
            <div className="hive-card" style={{ padding: '24px', color: '#ef4444', textAlign: 'center', fontSize: '0.85rem' }}>
              {orgError}
            </div>
          ) : orgData?.metrics ? (
            <>
              {/* ORG METRIC CARDS GRID */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px' }}>
                <StatCard
                  title="Total Members"
                  value={orgData.metrics.members.totalMembers}
                  subtitle={`${orgData.metrics.members.newMembersInPeriod} new members in period`}
                  icon={Users}
                />
                <StatCard
                  title="Student Members"
                  value={orgData.metrics.members.breakdown.student}
                  subtitle="Registered students"
                  icon={UserCheck}
                />
                <StatCard
                  title="Faculty Members"
                  value={orgData.metrics.members.breakdown.faculty}
                  subtitle="Academic faculty"
                  icon={UserCheck}
                />
                <StatCard
                  title="Org Posts Posted"
                  value={orgData.metrics.content.totalPosts}
                  subtitle={`${orgData.metrics.content.totalLikes} likes, ${orgData.metrics.content.totalComments} comments`}
                  icon={FileText}
                />
                <StatCard
                  title="Active Groups"
                  value={orgData.metrics.communities.totalGroups}
                  subtitle={`${orgData.metrics.communities.publicGroups} public, ${orgData.metrics.communities.privateGroups} private`}
                  icon={Layers}
                />
                <StatCard
                  title="Org Events Created"
                  value={orgData.metrics.events.totalEvents}
                  subtitle={`${orgData.metrics.events.totalRegistrations} total registrations`}
                  icon={Calendar}
                />
              </div>

              {/* ORG POST ACTIVITY CHART */}
              <ChartCard
                title="Organization Post Volume & Engagement Over Time"
                data={orgData.activityTimeline || []}
                period={period}
                onPeriodChange={(p) => setPeriod(p)}
                valueKey="postsCount"
                labelKey="_id"
                type="bar"
              />
            </>
          ) : null}
        </div>
      )}

      {/* TAB 3: PLATFORM SYSTEM ADMIN ANALYTICS */}
      {activeTab === 'system' && user?.role === 'admin' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {systemLoading ? (
            <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
              Aggregating platform-wide database metrics...
            </div>
          ) : systemData?.metrics ? (
            <>
              {/* SYSTEM METRIC CARDS GRID */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px' }}>
                <StatCard
                  title="Total Registered Users"
                  value={systemData.metrics.users.totalUsers}
                  subtitle={`${systemData.metrics.users.activeUsers} active, ${systemData.metrics.users.deactivatedUsers} suspended`}
                  icon={Users}
                />
                <StatCard
                  title="Students"
                  value={systemData.metrics.users.roleDistribution.student}
                  subtitle="Student accounts"
                  icon={UserCheck}
                />
                <StatCard
                  title="Faculty & Staff"
                  value={systemData.metrics.users.roleDistribution.faculty + systemData.metrics.users.roleDistribution.staff}
                  subtitle="Academic & admin staff"
                  icon={UserCheck}
                />
                <StatCard
                  title="Alumni"
                  value={systemData.metrics.users.roleDistribution.alumni}
                  subtitle="Graduated alumni"
                  icon={UserCheck}
                />
                <StatCard
                  title="Total Posts"
                  value={systemData.metrics.content.totalPosts}
                  subtitle={`${systemData.metrics.content.totalComments} comments`}
                  icon={FileText}
                />
                <StatCard
                  title="Messages Exchanged"
                  value={systemData.metrics.communication.totalMessages}
                  subtitle={`${systemData.metrics.communication.totalConnections} active connections`}
                  icon={MessageSquare}
                />
                <StatCard
                  title="Campus Events"
                  value={systemData.metrics.ecosystem.totalEvents}
                  subtitle={`${systemData.metrics.ecosystem.totalEventRegistrations} registrations`}
                  icon={Calendar}
                />
                <StatCard
                  title="Opportunities Posted"
                  value={systemData.metrics.ecosystem.totalOpportunities}
                  subtitle={`${systemData.metrics.ecosystem.totalApplications} applications`}
                  icon={Briefcase}
                />
              </div>

              {/* USER GROWTH CHART */}
              <ChartCard
                title="Platform User Registrations Growth"
                data={systemData.growthTimeline || []}
                period={period}
                onPeriodChange={(p) => setPeriod(p)}
                valueKey="usersCount"
                labelKey="_id"
                type="line"
              />
            </>
          ) : null}
        </div>
      )}

    </div>
  );
};

export default AnalyticsPage;

