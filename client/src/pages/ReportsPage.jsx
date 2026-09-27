import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import {
  FileText,
  Download,
  Calendar,
  Building,
  Users,
  Briefcase,
  ShieldCheck,
  RefreshCw,
  Filter,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';

const ReportsPage = () => {
  const { user } = useAuth();

  const [reportType, setReportType] = useState('user'); // 'user' | 'organization' | 'event' | 'opportunity' | 'mentorship' | 'admin'
  const [period, setPeriod] = useState('7d');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

  // Selector lists
  const [orgsList, setOrgsList] = useState([]);
  const [selectedOrgId, setSelectedOrgId] = useState('');

  const [eventsList, setEventsList] = useState([]);
  const [selectedEventId, setSelectedEventId] = useState('');

  // Report state
  const [reportData, setReportData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // 1. Fetch Organizations list for Org selector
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
      console.error('Error loading orgs:', err);
    }
  };

  // 2. Fetch Events list for Event selector
  const fetchEvents = async () => {
    try {
      const res = await API.get('/events?tab=my_organized');
      if (res.data.success) {
        const evts = res.data.events || [];
        setEventsList(evts);
        if (evts.length > 0 && !selectedEventId) {
          setSelectedEventId(evts[0]._id);
        }
      }
    } catch (err) {
      console.error('Error loading events:', err);
    }
  };

  useEffect(() => {
    fetchOrgs();
    fetchEvents();
  }, []);

  // 3. Generate Report API Call
  const handleGenerateReport = async () => {
    try {
      setLoading(true);
      setErrorMsg('');
      setReportData(null);

      let url = '';
      let params = `period=${period}`;
      if (period === 'custom' && customStart) {
        params += `&customStart=${customStart}&customEnd=${customEnd}`;
      }

      switch (reportType) {
        case 'user':
          url = `/reports/me?${params}`;
          break;
        case 'organization':
          if (!selectedOrgId) {
            setErrorMsg('Please select an organization.');
            setLoading(false);
            return;
          }
          url = `/reports/organizations/${selectedOrgId}?${params}`;
          break;
        case 'event':
          if (!selectedEventId) {
            setErrorMsg('Please select an event.');
            setLoading(false);
            return;
          }
          url = `/reports/events/${selectedEventId}?${params}`;
          break;
        case 'opportunity':
          url = `/reports/opportunities?${params}`;
          break;
        case 'mentorship':
          url = `/reports/mentorship?${params}`;
          break;
        case 'admin':
          url = `/reports/admin/overview?${params}`;
          break;
        default:
          url = `/reports/me?${params}`;
      }

      const res = await API.get(url);
      if (res.data.success) {
        setReportData(res.data.report);
      }
    } catch (err) {
      console.error('Error generating report:', err);
      setErrorMsg(err.response?.data?.message || 'Failed to generate report.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    handleGenerateReport();
  }, [reportType, period, selectedOrgId, selectedEventId]);

  // 4. Download CSV Export
  const handleDownloadCSV = async () => {
    try {
      setDownloading(true);
      let query = `type=${reportType}&period=${period}`;
      if (period === 'custom' && customStart) {
        query += `&customStart=${customStart}&customEnd=${customEnd}`;
      }
      if (reportType === 'organization' && selectedOrgId) {
        query += `&organizationId=${selectedOrgId}`;
      }
      if (reportType === 'event' && selectedEventId) {
        query += `&eventId=${selectedEventId}`;
      }

      const res = await API.get(`/reports/export/csv?${query}`, {
        responseType: 'blob'
      });

      // Create blob download link
      const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8;' });
      const link = document.createElement('a');
      link.href = window.URL.createObjectURL(blob);
      link.setAttribute('download', `hive-${reportType}-report-${Date.now()}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      console.error('CSV export error:', err);
      setErrorMsg('Failed to download CSV export.');
    } finally {
      setDownloading(false);
    }
  };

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
            <FileText size={22} color="var(--text-primary)" />
          </div>
          <div>
            <h1 className="heading-font" style={{ fontSize: '1.3rem', fontWeight: '800', color: 'var(--text-primary)', margin: 0 }}>
              HIVE Reporting & Export Center
            </h1>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              Institutional Analytics Reports & Verified CSV Data Exports
            </span>
          </div>
        </div>

        <button
          onClick={handleDownloadCSV}
          disabled={downloading || loading || !reportData}
          className="btn-primary"
          style={{ fontSize: '0.82rem', padding: '8px 16px', gap: '8px' }}
        >
          <Download size={15} />
          <span>{downloading ? 'Exporting CSV...' : 'Download CSV Export'}</span>
        </button>
      </div>

      {/* FILTER CONTROLS CARD */}
      <div className="hive-card" style={{ padding: '16px', display: 'flex', flexWrap: 'wrap', gap: '14px', alignItems: 'center' }}>
        
        {/* Report Type Selector */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: '700' }}>Report Type</label>
          <select
            value={reportType}
            onChange={(e) => setReportType(e.target.value)}
            className="hive-input"
            style={{ fontSize: '0.82rem', padding: '6px 10px', width: 'auto' }}
          >
            <option value="user">Personal Activity Report</option>
            <option value="organization">Organization Performance Report</option>
            <option value="event">Event Analytics Report</option>
            <option value="opportunity">Career Opportunities Report</option>
            <option value="mentorship">Mentorship Ecosystem Report</option>
            {user?.role === 'admin' && (
              <option value="admin">Platform System Overview Report</option>
            )}
          </select>
        </div>

        {/* Period Selector */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: '700' }}>Time Horizon</label>
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="hive-input"
            style={{ fontSize: '0.82rem', padding: '6px 10px', width: 'auto' }}
          >
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="90d">Last 90 Days</option>
            <option value="1y">Last 1 Year</option>
            <option value="all">All Time</option>
            <option value="custom">Custom Date Range</option>
          </select>
        </div>

        {/* Custom Date Picker */}
        {period === 'custom' && (
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Start Date</label>
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="hive-input"
                style={{ fontSize: '0.8rem', padding: '5px 8px' }}
              />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>End Date</label>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="hive-input"
                style={{ fontSize: '0.8rem', padding: '5px 8px' }}
              />
            </div>
          </div>
        )}

        {/* Conditional Org Selector */}
        {reportType === 'organization' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: '700' }}>Select Organization</label>
            <select
              value={selectedOrgId}
              onChange={(e) => setSelectedOrgId(e.target.value)}
              className="hive-input"
              style={{ fontSize: '0.82rem', padding: '6px 10px', width: 'auto' }}
            >
              {orgsList.map(o => (
                <option key={o._id} value={o._id}>{o.fullName} ({o.role})</option>
              ))}
            </select>
          </div>
        )}

        {/* Conditional Event Selector */}
        {reportType === 'event' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: '700' }}>Select Event</label>
            <select
              value={selectedEventId}
              onChange={(e) => setSelectedEventId(e.target.value)}
              className="hive-input"
              style={{ fontSize: '0.82rem', padding: '6px 10px', width: 'auto' }}
            >
              {eventsList.length === 0 ? (
                <option value="">No organized events available</option>
              ) : (
                eventsList.map(e => (
                  <option key={e._id} value={e._id}>{e.title}</option>
                ))
              )}
            </select>
          </div>
        )}

        {/* Generate Button */}
        <div style={{ marginLeft: 'auto', alignSelf: 'flex-end' }}>
          <button
            onClick={handleGenerateReport}
            disabled={loading}
            className="btn-secondary"
            style={{ fontSize: '0.82rem', padding: '7px 14px', gap: '6px' }}
          >
            <RefreshCw size={14} />
            <span>Generate Report</span>
          </button>
        </div>
      </div>

      {/* ERROR BANNER */}
      {errorMsg && (
        <div style={{
          padding: '12px 16px',
          borderRadius: '8px',
          background: 'rgba(239, 68, 68, 0.1)',
          border: '1px solid #ef4444',
          color: '#ef4444',
          fontSize: '0.85rem',
          display: 'flex',
          alignItems: 'center',
          gap: '8px'
        }}>
          <AlertCircle size={16} />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* SUMMARY STATS PREVIEW CARDS */}
      {loading ? (
        <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
          Compiling report aggregations from database...
        </div>
      ) : reportData?.summary ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
            {Object.entries(reportData.summary).map(([key, val]) => {
              if (typeof val === 'object') return null;
              return (
                <div key={key} className="hive-card" style={{ padding: '14px' }}>
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: '700', textTransform: 'uppercase' }}>
                    {key.replace(/([A-Z])/g, ' $1')}
                  </span>
                  <div style={{ fontSize: '1.4rem', fontWeight: '800', color: 'var(--text-primary)', marginTop: '4px' }}>
                    {String(val)}
                  </div>
                </div>
              );
            })}
          </div>

          {/* REPORT PREVIEW DATA TABLE */}
          <div className="hive-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <h3 style={{ fontSize: '0.95rem', fontWeight: '700', color: 'var(--text-primary)', margin: 0 }}>
              Report Data Breakdown ({reportData.tableRows?.length || 0} Records)
            </h3>

            {!reportData.tableRows || reportData.tableRows.length === 0 ? (
              <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                No records found matching selected period and filters.
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem', textAlign: 'left' }}>
                  <thead>
                    <tr style={{ background: 'var(--bg-surface-secondary)', borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-muted)' }}>
                      {Object.keys(reportData.tableRows[0]).map(header => (
                        <th key={header} style={{ padding: '10px 12px', fontWeight: '700' }}>
                          {header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {reportData.tableRows.map((row, idx) => (
                      <tr key={idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        {Object.values(row).map((val, cIdx) => (
                          <td key={cIdx} style={{ padding: '10px 12px', color: 'var(--text-primary)' }}>
                            {String(val)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

        </div>
      ) : null}

    </div>
  );
};

export default ReportsPage;

