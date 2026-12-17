import React from 'react';

export const TlAttendanceChart: React.FC<{
  data: Array<{ attendance_date: string; present_count: number; total_hours: number }>;
}> = ({ data }) => {
  if (data.length === 0) {
    return <p className="bgg-empty-inline">No team attendance logs recorded for this window yet.</p>;
  }
  const maxHrs = Math.max(8, ...data.map((d) => Number(d.total_hours || 0)));

  return (
    <div className="bgg-chart-container">
      <div className="bgg-bar-chart">
        {data.map((d) => {
          const pct = Math.min(100, (Number(d.total_hours || 0) / maxHrs) * 100);
          return (
            <div key={d.attendance_date} className="bgg-bar-col">
              <div className="bgg-bar-value">{d.total_hours}h</div>
              <div className="bgg-bar-track">
                <div
                  className="bgg-bar-fill"
                  style={{ height: `${pct}%` }}
                  title={`${d.present_count} active`}
                />
              </div>
              <div className="bgg-bar-label">{d.attendance_date.slice(5)}</div>
            </div>
          );
        })}
      </div>
      <div className="bgg-chart-legend">
        <span><i className="bgg-dot bgg-dot-blue" /> Team Logged Hours (Employee-Reported)</span>
      </div>
    </div>
  );
};

export const TlProgressBarsChart: React.FC<{
  title: string;
  items: Array<{ label: string; value: number; meta?: string }>;
}> = ({ items }) => {
  if (items.length === 0) {
    return <p className="bgg-empty-inline">No items to visualize yet.</p>;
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
