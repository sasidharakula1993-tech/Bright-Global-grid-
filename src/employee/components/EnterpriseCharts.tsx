import React from 'react';

interface AttendanceSeriesPoint {
  date: string;
  hours: number;
  overtimeHours: number;
}

export const AttendanceOverviewChart: React.FC<{ data: AttendanceSeriesPoint[] }> = ({ data }) => {
  if (data.length === 0) {
    return <p className="bgg-empty-inline">No attendance hours logged for this period yet.</p>;
  }

  const maxHours = Math.max(10, ...data.map((d) => d.hours + d.overtimeHours));

  return (
    <div className="bgg-chart-container" aria-label="Attendance Overview Chart">
      <div className="bgg-bar-chart">
        {data.map((point) => {
          const regularPct = Math.min(100, (point.hours / maxHours) * 100);
          const otPct = Math.min(100 - regularPct, (point.overtimeHours / maxHours) * 100);
          return (
            <div key={point.date} className="bgg-bar-col">
              <div className="bgg-bar-value">{point.hours}h</div>
              <div className="bgg-bar-track">
                {otPct > 0 && (
                  <div
                    className="bgg-bar-fill-ot"
                    style={{ height: `${otPct}%` }}
                    title={`Overtime: ${point.overtimeHours}h`}
                  />
                )}
                <div
                  className="bgg-bar-fill"
                  style={{ height: `${regularPct}%` }}
                  title={`Worked: ${point.hours}h`}
                />
              </div>
              <div className="bgg-bar-label">{point.date}</div>
            </div>
          );
        })}
      </div>
      <div className="bgg-chart-legend">
        <span><i className="bgg-dot bgg-dot-blue" /> Logged Work Hours</span>
        <span><i className="bgg-dot bgg-dot-accent" /> Overtime Hours</span>
      </div>
    </div>
  );
};

export const TaskCompletionDonut: React.FC<{
  completed: number;
  inProgress: number;
  pending: number;
  overdue: number;
}> = ({ completed, inProgress, pending, overdue }) => {
  const total = Math.max(1, completed + inProgress + pending + overdue);
  const completedPct = Math.round((completed / total) * 100);
  const radius = 42;
  const circumference = 2 * Math.PI * radius;

  const seg1 = (completed / total) * circumference;
  const seg2 = (inProgress / total) * circumference;
  const seg3 = (pending / total) * circumference;
  const seg4 = (overdue / total) * circumference;

  return (
    <div className="bgg-donut-wrap">
      <svg viewBox="0 0 120 120" className="bgg-donut-svg" aria-label="Monthly Task Completion Chart">
        <circle cx="60" cy="60" r={radius} fill="none" stroke="#EEF2F6" strokeWidth="14" />
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          stroke="#1264D8"
          strokeWidth="14"
          strokeDasharray={`${seg1} ${circumference}`}
          transform="rotate(-90 60 60)"
        />
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          stroke="#55B5FF"
          strokeWidth="14"
          strokeDasharray={`${seg2} ${circumference}`}
          strokeDashoffset={-seg1}
          transform="rotate(-90 60 60)"
        />
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          stroke="#94A3B8"
          strokeWidth="14"
          strokeDasharray={`${seg3} ${circumference}`}
          strokeDashoffset={-(seg1 + seg2)}
          transform="rotate(-90 60 60)"
        />
        {seg4 > 0 && (
          <circle
            cx="60"
            cy="60"
            r={radius}
            fill="none"
            stroke="#EF4444"
            strokeWidth="14"
            strokeDasharray={`${seg4} ${circumference}`}
            strokeDashoffset={-(seg1 + seg2 + seg3)}
            transform="rotate(-90 60 60)"
          />
        )}
        <text x="60" y="57" textAnchor="middle" className="bgg-donut-pct">
          {completedPct}%
        </text>
        <text x="60" y="72" textAnchor="middle" className="bgg-donut-sub">
          Done
        </text>
      </svg>

      <div className="bgg-donut-stats">
        <div><i className="bgg-dot bgg-dot-blue" /> Completed: <strong>{completed}</strong></div>
        <div><i className="bgg-dot bgg-dot-accent" /> In Progress: <strong>{inProgress}</strong></div>
        <div><i className="bgg-dot bgg-dot-slate" /> Pending/New: <strong>{pending}</strong></div>
        <div><i className="bgg-dot bgg-dot-red" /> Overdue: <strong>{overdue}</strong></div>
      </div>
    </div>
  );
};
