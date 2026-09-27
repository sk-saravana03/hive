import React from 'react';
import { Calendar, BarChart2 } from 'lucide-react';

const ChartCard = ({
  title,
  data = [],
  period = '7d',
  onPeriodChange,
  loading = false,
  error = null,
  valueKey = 'count',
  labelKey = '_id',
  type = 'line', // 'line' | 'bar'
  height = 180
}) => {
  const periods = [
    { id: '7d', label: '7 Days' },
    { id: '30d', label: '30 Days' },
    { id: '90d', label: '90 Days' },
    { id: '1y', label: '1 Year' }
  ];

  const hasData = data && data.length > 0;

  // Compute max value for scaling SVG chart
  const maxValue = hasData
    ? Math.max(...data.map(d => Number(d[valueKey] || 0)), 5)
    : 5;

  return (
    <div className="hive-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Header & Period Selector */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <BarChart2 size={18} color="var(--text-primary)" />
          <h3 style={{ fontSize: '0.95rem', fontWeight: '700', color: 'var(--text-primary)', margin: 0 }}>
            {title}
          </h3>
        </div>

        {onPeriodChange && (
          <div style={{ display: 'flex', gap: '4px', background: 'var(--bg-surface-secondary)', padding: '3px', borderRadius: '6px', border: '1px solid var(--border-subtle)' }}>
            {periods.map(p => (
              <button
                key={p.id}
                type="button"
                onClick={() => onPeriodChange(p.id)}
                style={{
                  padding: '3px 8px',
                  borderRadius: '4px',
                  border: 'none',
                  background: period === p.id ? 'var(--bg-surface-hover)' : 'transparent',
                  color: period === p.id ? 'var(--text-primary)' : 'var(--text-muted)',
                  fontSize: '0.72rem',
                  fontWeight: period === p.id ? '700' : '500',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Body: Loading / Error / Empty State / Chart SVG */}
      {loading ? (
        <div style={{ height: `${height}px`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
          Loading visualization...
        </div>
      ) : error ? (
        <div style={{ height: `${height}px`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ef4444', fontSize: '0.82rem' }}>
          {error}
        </div>
      ) : !hasData ? (
        <div style={{ height: `${height}px`, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: '0.82rem', gap: '6px' }}>
          <Calendar size={24} style={{ opacity: 0.5 }} />
          <span>No activity recorded in this period.</span>
          <span style={{ fontSize: '0.72rem' }}>Interact with the platform to generate analytics.</span>
        </div>
      ) : (
        <div style={{ width: '100%', overflowX: 'auto' }}>
          <div style={{ minWidth: '320px', height: `${height}px`, position: 'relative' }}>
            {type === 'bar' ? (
              // SVG Bar Chart
              <svg width="100%" height={height} viewBox={`0 0 ${data.length * 40} ${height}`}>
                {data.map((item, idx) => {
                  const val = Number(item[valueKey] || 0);
                  const barHeight = (val / maxValue) * (height - 35);
                  const x = idx * 40 + 10;
                  const y = height - 25 - barHeight;

                  return (
                    <g key={idx}>
                      {/* Bar background track */}
                      <rect
                        x={x}
                        y={10}
                        width={20}
                        height={height - 35}
                        rx={3}
                        fill="var(--bg-surface-secondary)"
                      />
                      {/* Bar fill */}
                      <rect
                        x={x}
                        y={y}
                        width={20}
                        height={Math.max(barHeight, 4)}
                        rx={3}
                        fill="var(--text-primary)"
                        opacity={0.9}
                      >
                        <title>{`${item[labelKey] || 'Date'}: ${val}`}</title>
                      </rect>
                      {/* X Label */}
                      <text
                        x={x + 10}
                        y={height - 8}
                        fontSize="9"
                        fill="var(--text-muted)"
                        textAnchor="middle"
                      >
                        {String(item[labelKey] || '').slice(5)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            ) : (
              // SVG Line Chart
              <svg width="100%" height={height} viewBox={`0 0 400 ${height}`} preserveAspectRatio="none">
                {(() => {
                  const points = data.map((item, idx) => {
                    const val = Number(item[valueKey] || 0);
                    const x = (idx / Math.max(data.length - 1, 1)) * 380 + 10;
                    const y = height - 25 - (val / maxValue) * (height - 35);
                    return { x, y, val, label: item[labelKey] };
                  });

                  const pathD = points.reduce(
                    (acc, p, i) => `${acc} ${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`,
                    ''
                  );

                  return (
                    <g>
                      {/* Grid Lines */}
                      <line x1="0" y1={height - 25} x2="400" y2={height - 25} stroke="var(--border-subtle)" strokeWidth="1" />
                      <line x1="0" y1={(height - 25) / 2} x2="400" y2={(height - 25) / 2} stroke="var(--border-subtle)" strokeDasharray="3,3" strokeWidth="1" />

                      {/* Line */}
                      <path d={pathD} fill="none" stroke="var(--text-primary)" strokeWidth="2.5" strokeLinecap="round" />

                      {/* Data Dots */}
                      {points.map((p, i) => (
                        <circle key={i} cx={p.x} cy={p.y} r="4" fill="var(--bg-surface-elevated)" stroke="var(--text-primary)" strokeWidth="2">
                          <title>{`${p.label}: ${p.val}`}</title>
                        </circle>
                      ))}
                    </g>
                  );
                })()}
              </svg>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default ChartCard;

