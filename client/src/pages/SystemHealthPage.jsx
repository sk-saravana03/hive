import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import {
  Activity,
  Server,
  Database,
  Radio,
  HardDrive,
  ShieldCheck,
  AlertTriangle,
  AlertOctagon,
  RefreshCw,
  Clock,
  Cpu,
  Zap,
  CheckCircle,
  XCircle,
  PlusCircle,
  Filter,
  FileText,
  Search,
  ArrowRight,
  ShieldAlert,
  Archive
} from 'lucide-react';

const SystemHealthPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'performance' | 'database' | 'realtime' | 'errors' | 'incidents' | 'recovery'
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);

  // Health data state
  const [summary, setSummary] = useState(null);
  const [metrics, setMetrics] = useState(null);
  const [errorsData, setErrorsData] = useState(null);
  const [incidents, setIncidents] = useState([]);
  const [incidentStatusFilter, setIncidentStatusFilter] = useState('all');
  const [incidentSeverityFilter, setIncidentSeverityFilter] = useState('all');
  const [recovery, setRecovery] = useState(null);

  // Modal states
  const [showIncidentModal, setShowIncidentModal] = useState(false);
  const [newIncident, setNewIncident] = useState({
    title: '',
    description: '',
    service: 'database',
    severity: 'medium'
  });
  const [incidentSubmitting, setIncidentSubmitting] = useState(false);

  const [showBackupModal, setShowBackupModal] = useState(false);
  const [newBackup, setNewBackup] = useState({
    backupId: `backup_${new Date().toISOString().slice(0, 10)}_${Date.now().toString().slice(-4)}`,
    provider: 'mongodb_dump',
    size: 15420000,
    checksum: 'sha256_verified_sample',
    restoreTested: true,
    notes: 'Scheduled operational verification snapshot'
  });
  const [backupSubmitting, setBackupSubmitting] = useState(false);

  const isSystemAdmin = (user?.role || '').toLowerCase() === 'admin';

  useEffect(() => {
    if (!isSystemAdmin) {
      navigate('/');
      return;
    }
    fetchHealthData();
  }, [activeTab]);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const fetchHealthData = async () => {
    try {
      setRefreshing(true);
      if (activeTab === 'overview' || !summary) {
        const res = await API.get('/system-health');
        if (res.data?.success) setSummary(res.data);
      }
      if (activeTab === 'performance') {
        const res = await API.get('/system-health/metrics?windowMinutes=30');
        if (res.data?.success) setMetrics(res.data.metrics);
      }
      if (activeTab === 'errors') {
        const res = await API.get('/system-health/errors?limit=50');
        if (res.data?.success) setErrorsData(res.data);
      }
      if (activeTab === 'incidents') {
        const res = await API.get(`/system-health/incidents?status=${incidentStatusFilter}&severity=${incidentSeverityFilter}`);
        if (res.data?.success) setIncidents(res.data.incidents || []);
      }
      if (activeTab === 'recovery') {
        const res = await API.get('/system-health/recovery');
        if (res.data?.success) setRecovery(res.data);
      }
    } catch (err) {
      console.error('Error fetching system health data:', err);
      showToast('Failed to load system health telemetry');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleCreateIncident = async (e) => {
    e.preventDefault();
    if (!newIncident.title || !newIncident.description) return;

    try {
      setIncidentSubmitting(true);
      const res = await API.post('/system-health/incidents', newIncident);
      if (res.data?.success) {
        showToast('System incident recorded successfully.');
        setShowIncidentModal(false);
        setNewIncident({ title: '', description: '', service: 'database', severity: 'medium' });
        fetchHealthData();
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to record incident');
    } finally {
      setIncidentSubmitting(false);
    }
  };

  const handleUpdateIncidentStatus = async (incidentId, status, resolutionNotes = '') => {
    try {
      const res = await API.patch(`/system-health/incidents/${incidentId}`, {
        status,
        resolutionNotes: resolutionNotes || `Status transitioned to ${status} by admin.`
      });
      if (res.data?.success) {
        showToast(`Incident status updated to [${status}].`);
        fetchHealthData();
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to update incident');
    }
  };

  const handleRecordBackup = async (e) => {
    e.preventDefault();
    if (!newBackup.backupId) return;

    try {
      setBackupSubmitting(true);
      const res = await API.post('/system-health/recovery/verify', newBackup);
      if (res.data?.success) {
        showToast('Backup verified and recorded successfully.');
        setShowBackupModal(false);
        fetchHealthData();
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to record backup');
    } finally {
      setBackupSubmitting(false);
    }
  };

  if (loading && !summary) {
    return (
      <div style={{ minHeight: '80vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '16px' }}>
        <div style={{ width: '40px', height: '40px', borderRadius: '50%', border: '3px solid rgba(255,255,255,0.2)', borderTopColor: '#10b981', animation: 'spin 1s linear infinite' }} />
        <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Loading Platform Observability Telemetry...</span>
      </div>
    );
  }

  const formatUptime = (sec) => {
    if (!sec) return '0s';
    const d = Math.floor(sec / 86400);
    const h = Math.floor((sec % 86400) / 3600);
    const m = Math.floor((sec % 3600) / 60);
    if (d > 0) return `${d}d ${h}h ${m}m`;
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m ${sec % 60}s`;
  };

  const getStatusColor = (status) => {
    switch ((status || '').toLowerCase()) {
      case 'healthy':
      case 'ready':
      case 'normal':
      case 'alive':
      case 'connected':
        return '#10b981';
      case 'warning':
      case 'degraded':
      case 'mitigated':
      case 'investigating':
        return '#f59e0b';
      case 'critical':
      case 'failed':
      case 'error':
      case 'not_ready':
      case 'disconnected':
        return '#ef4444';
      default:
        return 'var(--text-muted)';
    }
  };

  return (
    <div style={{ maxWidth: '1200px', margin: '0 auto', padding: '24px 16px', display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* TOAST NOTIFICATION */}
      {toastMessage && (
        <div style={{ position: 'fixed', bottom: '24px', right: '24px', background: '#18181b', color: '#f4f4f5', padding: '12px 20px', borderRadius: '8px', border: '1px solid #3f3f46', boxShadow: '0 4px 12px rgba(0,0,0,0.4)', zIndex: 9999, display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem' }}>
          <Activity size={16} color="#10b981" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* HEADER BAR */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Activity size={24} color="#10b981" />
            <h1 style={{ fontSize: '1.5rem', fontWeight: '800', color: 'var(--text-primary)', margin: 0 }}>
              Platform Observability & Resilience
            </h1>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '3px 10px', borderRadius: '16px', fontSize: '0.72rem', fontWeight: '700', background: `${getStatusColor(summary?.systemStatus)}20`, color: getStatusColor(summary?.systemStatus), border: `1px solid ${getStatusColor(summary?.systemStatus)}40` }}>
              <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: getStatusColor(summary?.systemStatus) }} />
              SYSTEM {summary?.systemStatus?.toUpperCase() || 'UNKNOWN'}
            </span>
          </div>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', margin: '4px 0 0 0' }}>
            Real-time telemetry, database health, API latency, incident response, and disaster recovery readiness.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            onClick={() => setShowIncidentModal(true)}
            style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 14px', borderRadius: '8px', background: '#ef4444', color: '#ffffff', border: 'none', fontSize: '0.82rem', fontWeight: '600', cursor: 'pointer' }}
          >
            <PlusCircle size={15} />
            <span>Report Incident</span>
          </button>
          <button
            onClick={fetchHealthData}
            disabled={refreshing}
            style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 14px', borderRadius: '8px', background: 'var(--bg-surface-secondary)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle-gray)', fontSize: '0.82rem', fontWeight: '600', cursor: 'pointer' }}
          >
            <RefreshCw size={14} style={{ animation: refreshing ? 'spin 1s linear infinite' : 'none' }} />
            <span>Refresh Telemetry</span>
          </button>
        </div>
      </div>

      {/* NAVIGATION TABS */}
      <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid var(--border-subtle-gray)', paddingBottom: '8px', overflowX: 'auto' }}>
        {[
          { id: 'overview', label: 'System Overview', icon: Activity },
          { id: 'performance', label: 'API Performance', icon: Zap },
          { id: 'database', label: 'Database Health', icon: Database },
          { id: 'realtime', label: 'Socket & Realtime', icon: Radio },
          { id: 'errors', label: 'Error Stream', icon: AlertTriangle },
          { id: 'incidents', label: 'Incident Console', icon: ShieldAlert },
          { id: 'recovery', label: 'Disaster Recovery', icon: Archive }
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
                background: isActive ? 'var(--bg-surface-secondary)' : 'transparent',
                color: isActive ? 'var(--accent-primary)' : 'var(--text-muted)',
                border: isActive ? '1px solid var(--border-medium)' : '1px solid transparent',
                fontSize: '0.82rem',
                fontWeight: isActive ? '700' : '500',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                transition: 'all 0.15s ease'
              }}
            >
              <Icon size={16} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && summary && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* KPI METRIC CARDS */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px' }}>
            <div style={{ background: 'var(--bg-surface)', padding: '16px', borderRadius: '12px', border: '1px solid var(--border-subtle-gray)', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: '600' }}>Process Uptime</span>
              <span style={{ fontSize: '1.3rem', fontWeight: '800', color: 'var(--text-primary)' }}>{formatUptime(summary.process.uptimeSeconds)}</span>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Node {summary.process.nodeVersion} ({summary.process.platform})</span>
            </div>

            <div style={{ background: 'var(--bg-surface)', padding: '16px', borderRadius: '12px', border: '1px solid var(--border-subtle-gray)', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: '600' }}>Memory (Heap Used)</span>
              <span style={{ fontSize: '1.3rem', fontWeight: '800', color: 'var(--text-primary)' }}>{summary.process.memory.heapUsedMb} MB</span>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>RSS: {summary.process.memory.rssMb} MB | Total: {summary.process.memory.heapTotalMb} MB</span>
            </div>

            <div style={{ background: 'var(--bg-surface)', padding: '16px', borderRadius: '12px', border: '1px solid var(--border-subtle-gray)', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: '600' }}>MongoDB Ping Latency</span>
              <span style={{ fontSize: '1.3rem', fontWeight: '800', color: getStatusColor(summary.database.status) }}>
                {summary.database.pingLatencyMs !== null ? `${summary.database.pingLatencyMs} ms` : 'N/A'}
              </span>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>State: {summary.database.connectionState}</span>
            </div>

            <div style={{ background: 'var(--bg-surface)', padding: '16px', borderRadius: '12px', border: '1px solid var(--border-subtle-gray)', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: '600' }}>Socket.IO Sockets</span>
              <span style={{ fontSize: '1.3rem', fontWeight: '800', color: '#10b981' }}>{summary.realtime.connectedSockets}</span>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Active Rooms: {summary.realtime.activeRoomsCount}</span>
            </div>

            <div style={{ background: 'var(--bg-surface)', padding: '16px', borderRadius: '12px', border: '1px solid var(--border-subtle-gray)', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: '600' }}>API Throughput</span>
              <span style={{ fontSize: '1.3rem', fontWeight: '800', color: 'var(--text-primary)' }}>{summary.api.requestsPerMinute} req/min</span>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Avg Latency: {summary.api.avgLatencyMs} ms</span>
            </div>

            <div style={{ background: 'var(--bg-surface)', padding: '16px', borderRadius: '12px', border: '1px solid var(--border-subtle-gray)', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: '600' }}>Recovery Readiness</span>
              <span style={{ fontSize: '1.3rem', fontWeight: '800', color: getStatusColor(summary.disasterRecovery.status) }}>
                {summary.disasterRecovery.status.toUpperCase()}
              </span>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Score: {summary.disasterRecovery.score} / 100</span>
            </div>
          </div>

          {/* ACTIVE INCIDENTS ALERT */}
          {summary.incidents.activeCount > 0 && (
            <div style={{ background: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.3)', borderRadius: '12px', padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <AlertOctagon size={18} color="#ef4444" />
                  <span style={{ fontSize: '0.9rem', fontWeight: '700', color: '#ef4444' }}>
                    {summary.incidents.activeCount} Active Operational Incident(s) Detected
                  </span>
                </div>
                <button
                  onClick={() => setActiveTab('incidents')}
                  style={{ background: 'none', border: 'none', color: '#ef4444', fontSize: '0.8rem', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
                >
                  <span>Open Console</span>
                  <ArrowRight size={14} />
                </button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {summary.incidents.recent.map(inc => (
                  <div key={inc._id} style={{ background: 'var(--bg-surface)', padding: '8px 12px', borderRadius: '6px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.82rem' }}>
                    <span style={{ fontWeight: '600', color: 'var(--text-primary)' }}>[{inc.severity.toUpperCase()}] {inc.title}</span>
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>Status: {inc.status} | Service: {inc.service}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SYSTEM SUBSYSTEMS STATUS MATRIX */}
          <div style={{ background: 'var(--bg-surface)', padding: '20px', borderRadius: '12px', border: '1px solid var(--border-subtle-gray)', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <h3 style={{ fontSize: '0.95rem', fontWeight: '700', color: 'var(--text-primary)', margin: 0 }}>Subsystem Health Matrix</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '12px' }}>
              {/* Database */}
              <div style={{ padding: '12px', borderRadius: '8px', background: 'var(--bg-surface-secondary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <Database size={18} color={getStatusColor(summary.database.status)} />
                  <div>
                    <div style={{ fontSize: '0.82rem', fontWeight: '700', color: 'var(--text-primary)' }}>MongoDB Primary</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Ping: {summary.database.pingLatencyMs}ms | State: {summary.database.connectionState}</div>
                  </div>
                </div>
                <span style={{ fontSize: '0.72rem', fontWeight: '700', color: getStatusColor(summary.database.status) }}>{summary.database.status.toUpperCase()}</span>
              </div>

              {/* Realtime Sockets */}
              <div style={{ padding: '12px', borderRadius: '8px', background: 'var(--bg-surface-secondary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <Radio size={18} color="#10b981" />
                  <div>
                    <div style={{ fontSize: '0.82rem', fontWeight: '700', color: 'var(--text-primary)' }}>Socket.IO Gateway</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{summary.realtime.connectedSockets} connections | {summary.realtime.activeRoomsCount} rooms</div>
                  </div>
                </div>
                <span style={{ fontSize: '0.72rem', fontWeight: '700', color: '#10b981' }}>OPERATIONAL</span>
              </div>

              {/* Local Storage */}
              <div style={{ padding: '12px', borderRadius: '8px', background: 'var(--bg-surface-secondary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <HardDrive size={18} color={summary.storage.localStorage.accessible ? '#10b981' : '#ef4444'} />
                  <div>
                    <div style={{ fontSize: '0.82rem', fontWeight: '700', color: 'var(--text-primary)' }}>Filesystem Storage</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Uploads: {summary.storage.localStorage.path} (Writable)</div>
                  </div>
                </div>
                <span style={{ fontSize: '0.72rem', fontWeight: '700', color: summary.storage.localStorage.accessible ? '#10b981' : '#ef4444' }}>
                  {summary.storage.localStorage.accessible ? 'READY' : 'DEGRADED'}
                </span>
              </div>

              {/* Cloudinary */}
              <div style={{ padding: '12px', borderRadius: '8px', background: 'var(--bg-surface-secondary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <Server size={18} color={summary.storage.cloudStorage.configured ? '#10b981' : 'var(--text-muted)'} />
                  <div>
                    <div style={{ fontSize: '0.82rem', fontWeight: '700', color: 'var(--text-primary)' }}>Cloud Storage (CDN)</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Provider: {summary.storage.cloudStorage.provider}</div>
                  </div>
                </div>
                <span style={{ fontSize: '0.72rem', fontWeight: '700', color: summary.storage.cloudStorage.configured ? '#10b981' : 'var(--text-muted)' }}>
                  {summary.storage.cloudStorage.configured ? 'CONFIGURED' : 'LOCAL ONLY'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: API PERFORMANCE */}
      {activeTab === 'performance' && metrics && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* LATENCY PERCENTILES */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
            <div style={{ background: 'var(--bg-surface)', padding: '16px', borderRadius: '12px', border: '1px solid var(--border-subtle-gray)' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Average Latency</span>
              <div style={{ fontSize: '1.4rem', fontWeight: '800', color: 'var(--text-primary)' }}>{metrics.latency.avgMs} ms</div>
            </div>
            <div style={{ background: 'var(--bg-surface)', padding: '16px', borderRadius: '12px', border: '1px solid var(--border-subtle-gray)' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Median Latency (p50)</span>
              <div style={{ fontSize: '1.4rem', fontWeight: '800', color: '#10b981' }}>{metrics.latency.p50Ms} ms</div>
            </div>
            <div style={{ background: 'var(--bg-surface)', padding: '16px', borderRadius: '12px', border: '1px solid var(--border-subtle-gray)' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>95th Percentile (p95)</span>
              <div style={{ fontSize: '1.4rem', fontWeight: '800', color: '#f59e0b' }}>{metrics.latency.p95Ms} ms</div>
            </div>
            <div style={{ background: 'var(--bg-surface)', padding: '16px', borderRadius: '12px', border: '1px solid var(--border-subtle-gray)' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>99th Percentile (p99)</span>
              <div style={{ fontSize: '1.4rem', fontWeight: '800', color: '#ef4444' }}>{metrics.latency.p99Ms} ms</div>
            </div>
            <div style={{ background: 'var(--bg-surface)', padding: '16px', borderRadius: '12px', border: '1px solid var(--border-subtle-gray)' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Error Rate (4xx / 5xx)</span>
              <div style={{ fontSize: '1.4rem', fontWeight: '800', color: metrics.errorRates.totalErrorRate > 5 ? '#ef4444' : '#10b981' }}>
                {metrics.errorRates.totalErrorRate}%
              </div>
            </div>
          </div>

          {/* SLOW ENDPOINTS TABLE */}
          <div style={{ background: 'var(--bg-surface)', padding: '20px', borderRadius: '12px', border: '1px solid var(--border-subtle-gray)' }}>
            <h3 style={{ fontSize: '0.95rem', fontWeight: '700', color: 'var(--text-primary)', marginBottom: '14px' }}>Slowest API Endpoints</h3>
            {metrics.slowEndpoints.length > 0 ? (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border-subtle-gray)', color: 'var(--text-muted)', textAlign: 'left' }}>
                      <th style={{ padding: '8px' }}>Method</th>
                      <th style={{ padding: '8px' }}>Route Path</th>
                      <th style={{ padding: '8px' }}>Req Count</th>
                      <th style={{ padding: '8px' }}>Avg Latency</th>
                      <th style={{ padding: '8px' }}>Max Latency</th>
                      <th style={{ padding: '8px' }}>Error Rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {metrics.slowEndpoints.map((ep, idx) => (
                      <tr key={idx} style={{ borderBottom: '1px solid var(--border-subtle-gray)' }}>
                        <td style={{ padding: '8px', fontWeight: '700', color: ep.method === 'GET' ? '#3b82f6' : '#10b981' }}>{ep.method}</td>
                        <td style={{ padding: '8px', fontFamily: 'monospace' }}>{ep.route}</td>
                        <td style={{ padding: '8px' }}>{ep.requestCount}</td>
                        <td style={{ padding: '8px', fontWeight: '600' }}>{ep.avgLatencyMs} ms</td>
                        <td style={{ padding: '8px', color: '#f59e0b' }}>{ep.maxLatencyMs} ms</td>
                        <td style={{ padding: '8px', color: ep.errorRate > 0 ? '#ef4444' : 'var(--text-muted)' }}>{ep.errorRate}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>Insufficient traffic data captured in current window.</div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: DATABASE HEALTH */}
      {activeTab === 'database' && summary && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', background: 'var(--bg-surface)', padding: '24px', borderRadius: '12px', border: '1px solid var(--border-subtle-gray)' }}>
          <h3 style={{ fontSize: '1rem', fontWeight: '700', color: 'var(--text-primary)', margin: 0 }}>MongoDB Engine Diagnostics</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px', marginTop: '8px' }}>
            <div style={{ background: 'var(--bg-surface-secondary)', padding: '14px', borderRadius: '8px' }}>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Connection State</span>
              <div style={{ fontSize: '1.1rem', fontWeight: '800', color: '#10b981' }}>{summary.database.connectionState.toUpperCase()}</div>
            </div>
            <div style={{ background: 'var(--bg-surface-secondary)', padding: '14px', borderRadius: '8px' }}>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Ping Latency</span>
              <div style={{ fontSize: '1.1rem', fontWeight: '800', color: getStatusColor(summary.database.status) }}>
                {summary.database.pingLatencyMs} ms
              </div>
            </div>
            <div style={{ background: 'var(--bg-surface-secondary)', padding: '14px', borderRadius: '8px' }}>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Mongoose ReadyState</span>
              <div style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-primary)' }}>{summary.database.readyState}</div>
            </div>
            <div style={{ background: 'var(--bg-surface-secondary)', padding: '14px', borderRadius: '8px' }}>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Host / Instance</span>
              <div style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-primary)' }}>{summary.database.host || '127.0.0.1'}</div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: REALTIME */}
      {activeTab === 'realtime' && summary && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', background: 'var(--bg-surface)', padding: '24px', borderRadius: '12px', border: '1px solid var(--border-subtle-gray)' }}>
          <h3 style={{ fontSize: '1rem', fontWeight: '700', color: 'var(--text-primary)', margin: 0 }}>Socket.IO Realtime Gateway Telemetry</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px', marginTop: '8px' }}>
            <div style={{ background: 'var(--bg-surface-secondary)', padding: '14px', borderRadius: '8px' }}>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Active Socket Connections</span>
              <div style={{ fontSize: '1.3rem', fontWeight: '800', color: '#10b981' }}>{summary.realtime.connectedSockets}</div>
            </div>
            <div style={{ background: 'var(--bg-surface-secondary)', padding: '14px', borderRadius: '8px' }}>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Active Rooms</span>
              <div style={{ fontSize: '1.3rem', fontWeight: '800', color: 'var(--text-primary)' }}>{summary.realtime.activeRoomsCount}</div>
            </div>
            <div style={{ background: 'var(--bg-surface-secondary)', padding: '14px', borderRadius: '8px' }}>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Socket Errors</span>
              <div style={{ fontSize: '1.3rem', fontWeight: '800', color: summary.realtime.socketErrors > 0 ? '#ef4444' : '#10b981' }}>
                {summary.realtime.socketErrors}
              </div>
            </div>
            <div style={{ background: 'var(--bg-surface-secondary)', padding: '14px', borderRadius: '8px' }}>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Total Disconnections</span>
              <div style={{ fontSize: '1.3rem', fontWeight: '800', color: 'var(--text-primary)' }}>{summary.realtime.disconnections}</div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: ERRORS */}
      {activeTab === 'errors' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ background: 'var(--bg-surface)', padding: '20px', borderRadius: '12px', border: '1px solid var(--border-subtle-gray)' }}>
            <h3 style={{ fontSize: '0.95rem', fontWeight: '700', color: 'var(--text-primary)', marginBottom: '14px' }}>Recent Application Errors (Circular Buffer)</h3>
            {errorsData?.errors?.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {errorsData.errors.map(err => (
                  <div key={err.id} style={{ background: 'var(--bg-surface-secondary)', padding: '12px', borderRadius: '8px', borderLeft: '4px solid #ef4444', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontWeight: '700', fontSize: '0.85rem', color: 'var(--text-primary)' }}>
                        [{err.status}] {err.method} {err.route}
                      </span>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                        {new Date(err.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                    <span style={{ fontSize: '0.78rem', color: '#ef4444', fontFamily: 'monospace' }}>{err.safeMessage}</span>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', display: 'flex', gap: '12px', marginTop: '2px' }}>
                      <span>Type: {err.errorType}</span>
                      <span>Request ID: <code style={{ color: 'var(--accent-primary)' }}>{err.requestId || 'none'}</code></span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>No recent errors recorded in memory.</div>
            )}
          </div>
        </div>
      )}

      {/* TAB 6: INCIDENTS */}
      {activeTab === 'incidents' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ fontSize: '1rem', fontWeight: '700', color: 'var(--text-primary)', margin: 0 }}>Operational Incident Console</h3>
            <button
              onClick={() => setShowIncidentModal(true)}
              style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 14px', borderRadius: '8px', background: '#ef4444', color: '#ffffff', border: 'none', fontSize: '0.82rem', fontWeight: '600', cursor: 'pointer' }}
            >
              <PlusCircle size={15} />
              <span>Record Incident</span>
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {incidents.length > 0 ? (
              incidents.map(inc => (
                <div key={inc._id} style={{ background: 'var(--bg-surface)', padding: '16px', borderRadius: '12px', border: '1px solid var(--border-subtle-gray)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ padding: '2px 8px', borderRadius: '4px', fontSize: '0.68rem', fontWeight: '800', background: inc.severity === 'critical' ? '#ef444420' : '#f59e0b20', color: inc.severity === 'critical' ? '#ef4444' : '#f59e0b', border: `1px solid ${inc.severity === 'critical' ? '#ef4444' : '#f59e0b'}` }}>
                        {inc.severity.toUpperCase()}
                      </span>
                      <span style={{ fontSize: '0.9rem', fontWeight: '700', color: 'var(--text-primary)' }}>{inc.title}</span>
                    </div>
                    <span style={{ fontSize: '0.72rem', fontWeight: '700', color: getStatusColor(inc.status) }}>
                      {inc.status.toUpperCase()}
                    </span>
                  </div>

                  <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', margin: '4px 0' }}>{inc.description}</p>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border-subtle-gray)', paddingTop: '8px', marginTop: '4px' }}>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      Service: <strong>{inc.service}</strong> | Logged: {new Date(inc.startedAt).toLocaleString()}
                    </span>
                    {inc.status !== 'resolved' && (
                      <div style={{ display: 'flex', gap: '6px' }}>
                        {inc.status === 'detected' && (
                          <button
                            onClick={() => handleUpdateIncidentStatus(inc._id, 'investigating')}
                            style={{ padding: '4px 8px', borderRadius: '4px', background: 'var(--bg-surface-secondary)', border: '1px solid var(--border-subtle-gray)', fontSize: '0.72rem', cursor: 'pointer' }}
                          >
                            Mark Investigating
                          </button>
                        )}
                        {inc.status !== 'mitigated' && (
                          <button
                            onClick={() => handleUpdateIncidentStatus(inc._id, 'mitigated')}
                            style={{ padding: '4px 8px', borderRadius: '4px', background: '#f59e0b20', color: '#f59e0b', border: '1px solid #f59e0b40', fontSize: '0.72rem', cursor: 'pointer' }}
                          >
                            Mark Mitigated
                          </button>
                        )}
                        <button
                          onClick={() => handleUpdateIncidentStatus(inc._id, 'resolved', 'Incident fully remediated by operator.')}
                          style={{ padding: '4px 8px', borderRadius: '4px', background: '#10b98120', color: '#10b981', border: '1px solid #10b98140', fontSize: '0.72rem', cursor: 'pointer' }}
                        >
                          Resolve Incident
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))
            ) : (
              <div style={{ background: 'var(--bg-surface)', padding: '24px', borderRadius: '12px', border: '1px solid var(--border-subtle-gray)', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                No incidents reported matching current filters.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 7: DISASTER RECOVERY */}
      {activeTab === 'recovery' && recovery && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* READINESS HEADER */}
          <div style={{ background: 'var(--bg-surface)', padding: '20px', borderRadius: '12px', border: '1px solid var(--border-subtle-gray)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Archive size={20} color={getStatusColor(recovery.readiness.status)} />
                <span style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-primary)' }}>Disaster Recovery Readiness:</span>
                <span style={{ fontSize: '1.1rem', fontWeight: '800', color: getStatusColor(recovery.readiness.status) }}>
                  {recovery.readiness.status.toUpperCase()} ({recovery.readiness.readinessScore}/100)
                </span>
              </div>
              <ul style={{ margin: '8px 0 0 16px', padding: 0, fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                {recovery.readiness.reasons.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>

            <button
              onClick={() => setShowBackupModal(true)}
              style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 14px', borderRadius: '8px', background: '#10b981', color: '#ffffff', border: 'none', fontSize: '0.82rem', fontWeight: '600', cursor: 'pointer' }}
            >
              <PlusCircle size={15} />
              <span>Record Backup Snapshot</span>
            </button>
          </div>

          {/* RECENT BACKUPS TABLE */}
          <div style={{ background: 'var(--bg-surface)', padding: '20px', borderRadius: '12px', border: '1px solid var(--border-subtle-gray)' }}>
            <h3 style={{ fontSize: '0.95rem', fontWeight: '700', color: 'var(--text-primary)', marginBottom: '12px' }}>Verified Backup Records</h3>
            {recovery.recentBackups?.length > 0 ? (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border-subtle-gray)', color: 'var(--text-muted)', textAlign: 'left' }}>
                      <th style={{ padding: '8px' }}>Backup ID</th>
                      <th style={{ padding: '8px' }}>Provider</th>
                      <th style={{ padding: '8px' }}>Status</th>
                      <th style={{ padding: '8px' }}>Size</th>
                      <th style={{ padding: '8px' }}>Restore Tested</th>
                      <th style={{ padding: '8px' }}>Completed At</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recovery.recentBackups.map(b => (
                      <tr key={b._id} style={{ borderBottom: '1px solid var(--border-subtle-gray)' }}>
                        <td style={{ padding: '8px', fontFamily: 'monospace', fontWeight: '600' }}>{b.backupId}</td>
                        <td style={{ padding: '8px' }}>{b.provider}</td>
                        <td style={{ padding: '8px', color: getStatusColor(b.status), fontWeight: '700' }}>{b.status}</td>
                        <td style={{ padding: '8px' }}>{(b.size / (1024 * 1024)).toFixed(1)} MB</td>
                        <td style={{ padding: '8px' }}>{b.restoreTested ? '✅ Yes' : '❌ No'}</td>
                        <td style={{ padding: '8px', color: 'var(--text-muted)' }}>{b.completedAt ? new Date(b.completedAt).toLocaleString() : 'Pending'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>No backup records available. Backup status: unavailable.</div>
            )}
          </div>
        </div>
      )}

      {/* CREATE INCIDENT MODAL */}
      {showIncidentModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: '16px' }}>
          <div style={{ background: 'var(--bg-surface)', width: '100%', maxWidth: '480px', borderRadius: '12px', border: '1px solid var(--border-medium)', padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-primary)', margin: 0 }}>Report System Incident</h3>
              <button onClick={() => setShowIncidentModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>✕</button>
            </div>

            <form onSubmit={handleCreateIncident} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-primary)', display: 'block', marginBottom: '4px' }}>Incident Title</label>
                <input
                  type="text"
                  required
                  value={newIncident.title}
                  onChange={e => setNewIncident({ ...newIncident, title: e.target.value })}
                  placeholder="e.g. MongoDB Connection Latency Spike"
                  style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', background: 'var(--bg-surface-secondary)', border: '1px solid var(--border-subtle-gray)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                />
              </div>

              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-primary)', display: 'block', marginBottom: '4px' }}>Impacted Subsystem</label>
                <select
                  value={newIncident.service}
                  onChange={e => setNewIncident({ ...newIncident, service: e.target.value })}
                  style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', background: 'var(--bg-surface-secondary)', border: '1px solid var(--border-subtle-gray)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                >
                  <option value="database">Database (MongoDB)</option>
                  <option value="socket">Socket.IO Gateway</option>
                  <option value="api">Core API Service</option>
                  <option value="auth">Authentication Service</option>
                  <option value="storage">Storage Subsystem</option>
                  <option value="background">Background Jobs</option>
                  <option value="network">Campus Network</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-primary)', display: 'block', marginBottom: '4px' }}>Severity Level</label>
                <select
                  value={newIncident.severity}
                  onChange={e => setNewIncident({ ...newIncident, severity: e.target.value })}
                  style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', background: 'var(--bg-surface-secondary)', border: '1px solid var(--border-subtle-gray)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                >
                  <option value="low">Low (Minor anomaly)</option>
                  <option value="medium">Medium (Degraded performance)</option>
                  <option value="high">High (Partial outage)</option>
                  <option value="critical">Critical (Full service outage)</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-primary)', display: 'block', marginBottom: '4px' }}>Description & Observations</label>
                <textarea
                  required
                  rows={3}
                  value={newIncident.description}
                  onChange={e => setNewIncident({ ...newIncident, description: e.target.value })}
                  placeholder="Describe the operational anomaly..."
                  style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', background: 'var(--bg-surface-secondary)', border: '1px solid var(--border-subtle-gray)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '8px' }}>
                <button type="button" onClick={() => setShowIncidentModal(false)} style={{ padding: '8px 14px', borderRadius: '6px', background: 'transparent', border: '1px solid var(--border-subtle-gray)', color: 'var(--text-primary)', cursor: 'pointer', fontSize: '0.82rem' }}>Cancel</button>
                <button type="submit" disabled={incidentSubmitting} style={{ padding: '8px 16px', borderRadius: '6px', background: '#ef4444', color: '#ffffff', border: 'none', fontWeight: '600', cursor: 'pointer', fontSize: '0.82rem' }}>
                  {incidentSubmitting ? 'Logging...' : 'Submit Incident'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RECORD BACKUP MODAL */}
      {showBackupModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: '16px' }}>
          <div style={{ background: 'var(--bg-surface)', width: '100%', maxWidth: '480px', borderRadius: '12px', border: '1px solid var(--border-medium)', padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-primary)', margin: 0 }}>Record Operational Backup</h3>
              <button onClick={() => setShowBackupModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>✕</button>
            </div>

            <form onSubmit={handleRecordBackup} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-primary)', display: 'block', marginBottom: '4px' }}>Backup ID</label>
                <input
                  type="text"
                  required
                  value={newBackup.backupId}
                  onChange={e => setNewBackup({ ...newBackup, backupId: e.target.value })}
                  style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', background: 'var(--bg-surface-secondary)', border: '1px solid var(--border-subtle-gray)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                />
              </div>

              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-primary)', display: 'block', marginBottom: '4px' }}>Provider</label>
                <select
                  value={newBackup.provider}
                  onChange={e => setNewBackup({ ...newBackup, provider: e.target.value })}
                  style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', background: 'var(--bg-surface-secondary)', border: '1px solid var(--border-subtle-gray)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                >
                  <option value="mongodb_dump">MongoDB Dump (Archive)</option>
                  <option value="automated_snapshot">Automated Cloud Snapshot</option>
                  <option value="filesystem">Filesystem Volume Snapshot</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-primary)', display: 'block', marginBottom: '4px' }}>Checksum (SHA-256)</label>
                <input
                  type="text"
                  value={newBackup.checksum}
                  onChange={e => setNewBackup({ ...newBackup, checksum: e.target.value })}
                  style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', background: 'var(--bg-surface-secondary)', border: '1px solid var(--border-subtle-gray)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input
                  type="checkbox"
                  id="restoreTested"
                  checked={newBackup.restoreTested}
                  onChange={e => setNewBackup({ ...newBackup, restoreTested: e.target.checked })}
                />
                <label htmlFor="restoreTested" style={{ fontSize: '0.78rem', color: 'var(--text-primary)', cursor: 'pointer' }}>
                  Restore test verified successfully in test environment
                </label>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '8px' }}>
                <button type="button" onClick={() => setShowBackupModal(false)} style={{ padding: '8px 14px', borderRadius: '6px', background: 'transparent', border: '1px solid var(--border-subtle-gray)', color: 'var(--text-primary)', cursor: 'pointer', fontSize: '0.82rem' }}>Cancel</button>
                <button type="submit" disabled={backupSubmitting} style={{ padding: '8px 16px', borderRadius: '6px', background: '#10b981', color: '#ffffff', border: 'none', fontWeight: '600', cursor: 'pointer', fontSize: '0.82rem' }}>
                  {backupSubmitting ? 'Recording...' : 'Record Backup'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default SystemHealthPage;

