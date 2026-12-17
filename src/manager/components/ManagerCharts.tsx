import React from 'react';

export const ManagerBarTrendChart: React.FC<{
  data: Array<{ date: string; count: number; hours: number }>;
}> = ({ data }) => {
  if (data.length === 0) {
    return <p className="bgg-empty-inline">No department attendance records for the selected date range.</p>;
  }
  const maxHrs = Math.max(8, ...data.map((d) => Number(d.hours || 0)));

  return (
    <div className="bgg-chart-container">
      <div className="bgg-bar-chart">
        {data.map((d) => {
          const pct = Math.min(100, (Number(d.hours || 0) / maxHrs) * 100);
          return (
            <div key={d.date} className="bgg-bar-col">
              <div className="bgg-bar-value">{d.hours}h</div>
              <div className="bgg-bar-track">
                <div className="bgg-bar-fill" style={{ height: `${pct}%` }} title={`${d.count} logged`} />
              </div>
              <div className="bgg-bar-label">{d.date.slice(5)}</div>
            </div>
          );
        })}
      </div>
      <div className="bgg-chart-legend">
        <span><i className="bgg-dot bgg-dot-blue" /> Department Employee-Reported Work Hours</span>
      </div>
    </div>
  );
};

export const ManagerProgressList: React.FC<{
  items: Array<{ label: string; value: number; meta?: string }>;
}> = ({ items }) => {
  if (items.length === 0) {
    return <p className="bgg-empty-inline">No records available in this filter window.</p>;
  }
  return (
    <div className="bgg-list-stack">
      {items.map((item) => (
        <div key={item.label} className="bgg-tl-progress-row">
          <div className="bgg-card-header" style={{ marginBottom: 4 }}>
            <strong style={{ fontSize: '0.84rem' }}>{item.label}</strong>
            <span className="bgg-muted-text">{item.meta ?? `${item.value}%`}</span>
          </div>
          <div className="bgg-tl-bar-track">
            <div
              className={`bgg-tl-bar-fill ${item.value > 100 ? 'is-over' : ''}`}
              style={{ width: `${Math.min(100, item.value)}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
};
