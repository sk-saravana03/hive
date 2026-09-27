import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import {
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  Flag,
  CheckCircle,
  XCircle,
  Trash2,
  RefreshCw,
  Search,
  Filter,
  UserX,
  Lock,
  Unlock,
  Eye,
  Activity,
  FileText,
  BarChart2,
  ChevronRight,
  X,
  AlertOctagon
} from 'lucide-react';

const ModerationPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'queue' | 'enforcement' | 'analytics' | 'telemetry'
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);

  // Overview stats & metrics
  const [analytics, setAnalytics] = useState(null);

  // Queue state
  const [queue, setQueue] = useState([]);
  const [queueTotal, setQueueTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState('unresolved');
  const [typeFilter, setTypeFilter] = useState('all');
  const [severityFilter, setSeverityFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [queueLoading, setQueueLoading] = useState(false);

  // Selected Case Modal state
  const [selectedCase, setSelectedCase] = useState(null);
  const [caseSignals, setCaseSignals] = useState(null);
  const [signalsLoading, setSignalsLoading] = useState(false);
  const [actionReason, setActionReason] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  // Telemetry state (System Admin)
  const [telemetry, setTelemetry] = useState(null);

  const isPlatformAdmin = (user?.role || '').toLowerCase() === 'admin';
  const isManagement =
    isPlatformAdmin ||
    (user?.role || '').toLowerCase() === 'management' ||
    (user?.organizations || []).some(
      m => (m.organization?.type === 'management' || m.organization?.type === 'institutional') &&
           ['admin', 'management', 'lead'].includes(m.role)
    );

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  const fetchOverviewAnalytics = async () => {
    try {
      const res = await API.get('/moderation/analytics');
      if (res.data?.success) {
        setAnalytics(res.data);
      }
    } catch (err) {
      console.error('Error fetching moderation analytics:', err);
    }
  };

  const fetchQueue = async () => {
    setQueueLoading(true);
    try {
      const params = {
        status: statusFilter,
        targetType: typeFilter !== 'all' ? typeFilter : undefined,
        severity: severityFilter !== 'all' ? severityFilter : undefined,
        limit: 50
      };
      const res = await API.get('/moderation/queue', { params });
      if (res.data?.success) {
        setQueue(res.data.queue || []);
        setQueueTotal(res.data.total || 0);
      }
    } catch (err) {
      console.error('Error fetching moderation queue:', err);
    } finally {
      setQueueLoading(false);
    }
  };

  const fetchTelemetry = async () => {
    if (!isPlatformAdmin) return;
    try {
      const res = await API.get('/moderation/admin');
      if (res.data?.success) {
        setTelemetry(res.data);
      }
    } catch (err) {
      console.error('Error fetching admin telemetry:', err);
    }
  };

  const loadAllData = async () => {
    setLoading(true);
    await Promise.all([fetchOverviewAnalytics(), fetchQueue(), fetchTelemetry()]);
    setLoading(false);
  };

  useEffect(() => {
    loadAllData();
  }, []);

  useEffect(() => {
    if (activeTab === 'queue') {
      fetchQueue();
    }
  }, [statusFilter, typeFilter, severityFilter, activeTab]);

  const openCaseDetails = async (report) => {
    setSelectedCase(report);
    setActionReason('');
    setSignalsLoading(true);
    try {
      const res = await API.get(`/moderation/signals/${report.targetType}/${report.target}`);
      if (res.data) {
        setCaseSignals(res.data);
      }
    } catch (err) {
      console.error('Error loading signals:', err);
      setCaseSignals(null);
    } finally {
      setSignalsLoading(false);
    }
  };

  const handleAction = async (actionType) => {
    if (!selectedCase) return;
    setActionLoading(true);
    try {
      const res = await API.post('/moderation/actions', {
        action: actionType,
        targetId: selectedCase.target,
        targetType: selectedCase.targetType,
        reportId: selectedCase._id,
        reason: actionReason || `Action [${actionType}] taken by moderator`,
        organizationId: selectedCase.organization?._id || selectedCase.organization
      });

      if (res.data?.success) {
        showToast(`Action ${actionType.toUpperCase()} executed successfully.`);
        setSelectedCase(null);
        fetchQueue();
        fetchOverviewAnalytics();
      }
    } catch (err) {
      showToast(err.response?.data?.message || `Failed to execute ${actionType}.`);
    } finally {
      setActionLoading(false);
    }
  };

  const getSeverityBadge = (severity) => {
    const s = (severity || 'low').toLowerCase();
    if (s === 'critical') return 'bg-red-500/20 text-red-400 border border-red-500/30';
    if (s === 'high') return 'bg-orange-500/20 text-orange-400 border border-orange-500/30';
    if (s === 'medium') return 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30';
    return 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30';
  };

  return (
    <div className="min-h-screen bg-[#0d1117] text-gray-100 p-4 sm:p-6 lg:p-8">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#161b22] border border-amber-500/40 text-white px-5 py-3 rounded-xl shadow-2xl flex items-center gap-3 animate-fade-in">
          <ShieldAlert className="w-5 h-5 text-amber-400" />
          <span className="text-sm font-medium">{toastMessage}</span>
        </div>
      )}

      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-gray-800 pb-6 mb-8">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <ShieldAlert className="w-8 h-8 text-amber-400" />
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Trust, Safety & Moderation Portal
            </h1>
          </div>
          <p className="text-gray-400 text-sm">
            Deterministic signals, privacy-preserving incident queues, and human-attributable governance.
          </p>
        </div>

        <button
          onClick={loadAllData}
          disabled={loading || refreshing}
          className="flex items-center gap-2 px-4 py-2 bg-[#21262d] hover:bg-[#30363d] text-gray-200 rounded-lg text-sm font-medium transition-colors border border-gray-700 w-fit"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing || loading ? 'animate-spin text-amber-400' : ''}`} />
          Refresh Data
        </button>
      </div>

      {/* Tab Navigation */}
      <div className="flex flex-wrap gap-2 border-b border-gray-800 mb-8 pb-3">
        {[
          { id: 'overview', label: 'Overview & Metrics', icon: Activity },
          { id: 'queue', label: `Moderation Queue (${queueTotal})`, icon: Flag },
          { id: 'analytics', label: 'Safety Analytics', icon: BarChart2 },
          ...(isPlatformAdmin ? [{ id: 'telemetry', label: 'Platform Telemetry', icon: ShieldCheck }] : [])
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold transition-all ${
                isActive
                  ? 'bg-amber-500/10 text-amber-400 border border-amber-500/30 shadow-sm'
                  : 'text-gray-400 hover:text-gray-200 hover:bg-[#161b22]'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW & METRICS */}
      {activeTab === 'overview' && (
        <div className="space-y-8">
          {/* Key Metric Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="bg-[#161b22] border border-gray-800 rounded-2xl p-5 shadow-lg">
              <div className="flex items-center justify-between text-gray-400 mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider">Unresolved Queue</span>
                <AlertCircleIcon className="w-5 h-5 text-amber-400" />
              </div>
              <div className="text-3xl font-extrabold text-white">
                {analytics?.metrics?.openReports || 0}
              </div>
              <p className="text-xs text-gray-400 mt-2">Active reports pending evaluation</p>
            </div>

            <div className="bg-[#161b22] border border-gray-800 rounded-2xl p-5 shadow-lg">
              <div className="flex items-center justify-between text-gray-400 mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider">Total Reports</span>
                <Flag className="w-5 h-5 text-blue-400" />
              </div>
              <div className="text-3xl font-extrabold text-white">
                {analytics?.metrics?.totalReports || 0}
              </div>
              <p className="text-xs text-gray-400 mt-2">Historical incident filings</p>
            </div>

            <div className="bg-[#161b22] border border-gray-800 rounded-2xl p-5 shadow-lg">
              <div className="flex items-center justify-between text-gray-400 mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider">Resolution Rate</span>
                <CheckCircle className="w-5 h-5 text-emerald-400" />
              </div>
              <div className="text-3xl font-extrabold text-emerald-400">
                {analytics?.metrics?.resolutionRate || 0}%
              </div>
              <p className="text-xs text-gray-400 mt-2">Safe zero-denominator computed</p>
            </div>

            <div className="bg-[#161b22] border border-gray-800 rounded-2xl p-5 shadow-lg">
              <div className="flex items-center justify-between text-gray-400 mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider">Enforcements</span>
                <UserX className="w-5 h-5 text-red-400" />
              </div>
              <div className="text-3xl font-extrabold text-white">
                {(analytics?.metrics?.activeRestrictions || 0) + (analytics?.metrics?.activeSuspensions || 0)}
              </div>
              <p className="text-xs text-gray-400 mt-2">
                {analytics?.metrics?.activeRestrictions || 0} restricted, {analytics?.metrics?.activeSuspensions || 0} suspended
              </p>
            </div>
          </div>

          {/* Category & Target Distribution */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-[#161b22] border border-gray-800 rounded-2xl p-6 shadow-lg">
              <h3 className="text-base font-bold text-white mb-4 flex items-center gap-2">
                <Filter className="w-4 h-4 text-amber-400" /> Reports by Category
              </h3>
              <div className="space-y-3">
                {(analytics?.categoryDistribution || []).length === 0 ? (
                  <p className="text-gray-500 text-sm">No category data recorded yet.</p>
                ) : (
                  analytics.categoryDistribution.map((item, idx) => (
                    <div key={idx} className="flex items-center justify-between py-2 border-b border-gray-800/60 text-sm">
                      <span className="capitalize text-gray-300 font-medium">{item.category.replace(/_/g, ' ')}</span>
                      <span className="px-2.5 py-0.5 rounded-full bg-gray-800 text-amber-300 font-bold text-xs">
                        {item.count}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="bg-[#161b22] border border-gray-800 rounded-2xl p-6 shadow-lg">
              <h3 className="text-base font-bold text-white mb-4 flex items-center gap-2">
                <FileText className="w-4 h-4 text-blue-400" /> Reports by Content Type
              </h3>
              <div className="space-y-3">
                {(analytics?.targetDistribution || []).length === 0 ? (
                  <p className="text-gray-500 text-sm">No target distribution data recorded yet.</p>
                ) : (
                  analytics.targetDistribution.map((item, idx) => (
                    <div key={idx} className="flex items-center justify-between py-2 border-b border-gray-800/60 text-sm">
                      <span className="capitalize text-gray-300 font-medium">{item.targetType}</span>
                      <span className="px-2.5 py-0.5 rounded-full bg-gray-800 text-blue-300 font-bold text-xs">
                        {item.count}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: MODERATION QUEUE */}
      {activeTab === 'queue' && (
        <div className="space-y-6">
          {/* Queue Filters */}
          <div className="flex flex-col sm:flex-row flex-wrap items-center gap-4 bg-[#161b22] p-4 rounded-xl border border-gray-800">
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <span className="text-xs font-semibold text-gray-400 uppercase">Status:</span>
              <select
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value)}
                className="bg-[#21262d] border border-gray-700 text-gray-200 text-sm rounded-lg px-3 py-1.5 focus:outline-none focus:border-amber-400"
              >
                <option value="unresolved">Unresolved (Pending & Review)</option>
                <option value="all">All Statuses</option>
                <option value="pending">Pending</option>
                <option value="under_review">Under Review</option>
                <option value="resolved">Resolved</option>
                <option value="dismissed">Dismissed</option>
              </select>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <span className="text-xs font-semibold text-gray-400 uppercase">Type:</span>
              <select
                value={typeFilter}
                onChange={e => setTypeFilter(e.target.value)}
                className="bg-[#21262d] border border-gray-700 text-gray-200 text-sm rounded-lg px-3 py-1.5 focus:outline-none focus:border-amber-400"
              >
                <option value="all">All Types</option>
                <option value="post">Post</option>
                <option value="comment">Comment</option>
                <option value="user">User</option>
                <option value="message">Message</option>
                <option value="event">Event</option>
                <option value="community">Community</option>
                <option value="opportunity">Opportunity</option>
              </select>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <span className="text-xs font-semibold text-gray-400 uppercase">Severity:</span>
              <select
                value={severityFilter}
                onChange={e => setSeverityFilter(e.target.value)}
                className="bg-[#21262d] border border-gray-700 text-gray-200 text-sm rounded-lg px-3 py-1.5 focus:outline-none focus:border-amber-400"
              >
                <option value="all">All Severities</option>
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
          </div>

          {/* Queue Items Table / Cards */}
          {queueLoading ? (
            <div className="flex justify-center p-12">
              <RefreshCw className="w-8 h-8 animate-spin text-amber-400" />
            </div>
          ) : queue.length === 0 ? (
            <div className="text-center py-16 bg-[#161b22] border border-gray-800 rounded-2xl">
              <ShieldCheck className="w-12 h-12 text-emerald-400 mx-auto mb-3" />
              <h3 className="text-lg font-bold text-white">Queue is Clear</h3>
              <p className="text-gray-400 text-sm max-w-md mx-auto mt-1">
                No items match the selected moderation filters. The campus platform is operating safely.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {queue.map(item => (
                <div
                  key={item._id}
                  className="bg-[#161b22] border border-gray-800 hover:border-gray-700 rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 transition-all"
                >
                  <div className="space-y-1.5 flex-1">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className={`px-2 py-0.5 text-xs font-bold rounded-full ${getSeverityBadge(item.severity)}`}>
                        {item.severity.toUpperCase()}
                      </span>
                      <span className="text-xs uppercase tracking-wide px-2 py-0.5 bg-gray-800 rounded text-gray-300 font-semibold">
                        {item.targetType}
                      </span>
                      <span className="text-xs text-amber-400 font-medium">
                        Category: {(item.category || item.reason || 'other').replace(/_/g, ' ')}
                      </span>
                      <span className="text-xs text-gray-500">
                        • {new Date(item.createdAt).toLocaleDateString()}
                      </span>
                    </div>

                    <p className="text-sm text-gray-200 line-clamp-1">
                      {item.description || item.details || 'No detailed explanation provided by reporter.'}
                    </p>

                    <div className="text-xs text-gray-400 flex items-center gap-3">
                      <span>Status: <strong className="text-gray-300">{item.status}</strong></span>
                      {item.organization && (
                        <span>Org: <strong className="text-gray-300">{item.organization.name || item.organization.code}</strong></span>
                      )}
                    </div>
                  </div>

                  <button
                    onClick={() => openCaseDetails(item)}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/30 rounded-lg text-sm font-medium transition-all w-fit"
                  >
                    <Eye className="w-4 h-4" /> Inspect Case
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: SAFETY ANALYTICS */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          <div className="bg-[#161b22] border border-gray-800 rounded-2xl p-6">
            <h3 className="text-lg font-bold text-white mb-4">Institutional Trust & Safety Metrics</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-[#21262d] p-4 rounded-xl border border-gray-700/60">
                <span className="text-xs text-gray-400">Total Enforcements</span>
                <div className="text-2xl font-bold text-white mt-1">
                  {(analytics?.metrics?.activeWarnings || 0) + (analytics?.metrics?.activeRestrictions || 0) + (analytics?.metrics?.activeSuspensions || 0)}
                </div>
              </div>
              <div className="bg-[#21262d] p-4 rounded-xl border border-gray-700/60">
                <span className="text-xs text-gray-400">Resolved Reports</span>
                <div className="text-2xl font-bold text-emerald-400 mt-1">
                  {analytics?.metrics?.resolvedReports || 0}
                </div>
              </div>
              <div className="bg-[#21262d] p-4 rounded-xl border border-gray-700/60">
                <span className="text-xs text-gray-400">Dismissed Reports</span>
                <div className="text-2xl font-bold text-gray-300 mt-1">
                  {analytics?.metrics?.dismissedReports || 0}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: PLATFORM TELEMETRY (System Admin Only) */}
      {activeTab === 'telemetry' && isPlatformAdmin && (
        <div className="space-y-6">
          <div className="bg-[#161b22] border border-gray-800 rounded-2xl p-6">
            <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-amber-400" /> Platform-Wide Moderation Telemetry
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
              <div className="bg-[#21262d] p-3.5 rounded-xl border border-gray-700/50">
                <span className="text-xs text-gray-400">Total Incidents</span>
                <div className="text-xl font-bold text-white">{telemetry?.telemetry?.totalReports || 0}</div>
              </div>
              <div className="bg-[#21262d] p-3.5 rounded-xl border border-gray-700/50">
                <span className="text-xs text-gray-400">Warnings</span>
                <div className="text-xl font-bold text-yellow-400">{telemetry?.telemetry?.totalWarnings || 0}</div>
              </div>
              <div className="bg-[#21262d] p-3.5 rounded-xl border border-gray-700/50">
                <span className="text-xs text-gray-400">Active Restrictions</span>
                <div className="text-xl font-bold text-orange-400">{telemetry?.telemetry?.totalRestrictions || 0}</div>
              </div>
              <div className="bg-[#21262d] p-3.5 rounded-xl border border-gray-700/50">
                <span className="text-xs text-gray-400">Suspensions</span>
                <div className="text-xl font-bold text-red-400">{telemetry?.telemetry?.totalSuspensions || 0}</div>
              </div>
            </div>

            {/* Repeat Offenders Monitor */}
            <h4 className="text-sm font-bold text-gray-300 mb-3 uppercase tracking-wider">
              Repeat Offender & Risk Profiles
            </h4>
            {(telemetry?.repeatOffenders || []).length === 0 ? (
              <p className="text-sm text-gray-500">Zero repeat offenders currently flagged.</p>
            ) : (
              <div className="space-y-2">
                {telemetry.repeatOffenders.map(profile => (
                  <div key={profile._id} className="flex items-center justify-between bg-[#21262d] p-3 rounded-lg border border-gray-700 text-sm">
                    <div>
                      <strong className="text-white">{profile.user?.fullName || 'User'}</strong>
                      <span className="text-gray-400 text-xs ml-2">({profile.user?.email || 'N/A'})</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs px-2 py-0.5 rounded bg-red-500/20 text-red-400 font-bold">
                        {profile.violationCount} Violations
                      </span>
                      <span className="text-xs uppercase px-2 py-0.5 rounded bg-gray-800 text-gray-300">
                        {profile.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* CASE DETAILS MODAL */}
      {selectedCase && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-[#161b22] border border-gray-700 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 shadow-2xl space-y-6">
            <div className="flex items-center justify-between border-b border-gray-800 pb-4">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="w-5 h-5 text-amber-400" />
                <h3 className="text-lg font-bold text-white">Incident Investigation #{selectedCase._id.slice(-6)}</h3>
              </div>
              <button
                onClick={() => setSelectedCase(null)}
                className="text-gray-400 hover:text-gray-200 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Case Meta */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs bg-[#21262d] p-3.5 rounded-xl border border-gray-700/60">
              <div>
                <span className="text-gray-400">Target Type:</span>
                <p className="font-bold text-white uppercase">{selectedCase.targetType}</p>
              </div>
              <div>
                <span className="text-gray-400">Category:</span>
                <p className="font-bold text-amber-400 capitalize">{(selectedCase.category || selectedCase.reason).replace(/_/g, ' ')}</p>
              </div>
              <div>
                <span className="text-gray-400">Severity:</span>
                <p className="font-bold text-red-400 uppercase">{selectedCase.severity}</p>
              </div>
            </div>

            {/* Reporter Reason & Description */}
            <div>
              <h4 className="text-xs font-semibold text-gray-400 uppercase mb-1">Reporter Statement</h4>
              <p className="text-sm bg-[#0d1117] p-3 rounded-lg border border-gray-800 text-gray-300">
                {selectedCase.description || selectedCase.details || 'No detailed statement provided.'}
              </p>
            </div>

            {/* Real Deterministic Signals */}
            <div>
              <h4 className="text-xs font-semibold text-gray-400 uppercase mb-2">Automated Signals & Evidence</h4>
              {signalsLoading ? (
                <div className="flex items-center gap-2 text-sm text-gray-400">
                  <RefreshCw className="w-4 h-4 animate-spin text-amber-400" /> Computing real data signals...
                </div>
              ) : caseSignals ? (
                <div className="bg-[#0d1117] p-3.5 rounded-xl border border-gray-800 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-gray-400">Calculated Risk Level:</span>
                    <span className={`px-2 py-0.5 rounded font-bold uppercase ${getSeverityBadge(caseSignals.riskLevel)}`}>
                      {caseSignals.riskLevel}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-gray-400">Confidence Score:</span>
                    <span className="text-gray-200 font-bold">{Math.round((caseSignals.confidence || 0) * 100)}%</span>
                  </div>
                  <div>
                    <span className="text-gray-400">Detected Signals:</span>
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {(caseSignals.signals || []).length === 0 ? (
                        <span className="text-gray-500">None</span>
                      ) : (
                        caseSignals.signals.map((sig, i) => (
                          <span key={i} className="px-2 py-0.5 rounded bg-gray-800 text-amber-300 font-mono text-[11px]">
                            {sig}
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-gray-500">Insufficient signal data.</p>
              )}
            </div>

            {/* Action Note Input */}
            <div>
              <label className="block text-xs font-semibold text-gray-400 uppercase mb-1">
                Moderator Note / Resolution Rationale
              </label>
              <textarea
                value={actionReason}
                onChange={e => setActionReason(e.target.value)}
                placeholder="State the rationale for audit logging..."
                rows={2}
                className="w-full bg-[#0d1117] border border-gray-700 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
              />
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap gap-2 pt-2 border-t border-gray-800">
              <button
                disabled={actionLoading}
                onClick={() => handleAction('dismiss')}
                className="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-lg text-xs font-semibold"
              >
                Dismiss Report
              </button>

              <button
                disabled={actionLoading}
                onClick={() => handleAction('remove_content')}
                className="px-3 py-1.5 bg-red-600/80 hover:bg-red-600 text-white rounded-lg text-xs font-semibold flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" /> Remove Content
              </button>

              <button
                disabled={actionLoading}
                onClick={() => handleAction('warn')}
                className="px-3 py-1.5 bg-yellow-600/80 hover:bg-yellow-600 text-white rounded-lg text-xs font-semibold"
              >
                Warn Author
              </button>

              <button
                disabled={actionLoading}
                onClick={() => handleAction('restrict')}
                className="px-3 py-1.5 bg-orange-600/80 hover:bg-orange-600 text-white rounded-lg text-xs font-semibold flex items-center gap-1"
              >
                <Lock className="w-3.5 h-3.5" /> Restrict User
              </button>

              {isManagement && (
                <button
                  disabled={actionLoading}
                  onClick={() => handleAction('suspend')}
                  className="px-3 py-1.5 bg-red-800/90 hover:bg-red-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1"
                >
                  <UserX className="w-3.5 h-3.5" /> Suspend Account
                </button>
              )}

              <button
                disabled={actionLoading}
                onClick={() => handleAction('resolve')}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold ml-auto flex items-center gap-1"
              >
                <CheckCircle className="w-3.5 h-3.5" /> Resolve
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// Fallback sub-icon
const AlertCircleIcon = ({ className }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <circle cx="12" cy="12" r="10" strokeWidth="2" />
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01" />
  </svg>
);

export default ModerationPage;

