import React from 'react';
import { AlertTriangle, BarChart3, CheckCircle2 } from 'lucide-react';
import { formatDurationMins, type AttendanceRecordItem } from './attendanceTypes';

interface AttendanceInsightsProps {
  monthLabel: string;
  presentDays: number;
  absentDays: number;
  leaveDays: number;
  lateArrivals: number;
  attendancePct: number | null;
  missingLogoutDates: string[];
  monthRecords: AttendanceRecordItem[];
}

export const AttendanceInsights: React.FC<AttendanceInsightsProps> = ({
  monthLabel,
  presentDays,
  absentDays,
  leaveDays,
  lateArrivals,
  attendancePct,
  missingLogoutDates,
  monthRecords,
}) => {
  const recentTrend = monthRecords.slice(0, 7).reverse();

  return (
    <section className="bgg-card bgg-att-insights-card" aria-label="Attendance Insights">
      <div className="bgg-card-header">
        <div className="bgg-inline-icon-text">
          <BarChart3 size={18} className="bgg-text-primary" aria-hidden="true" />
          <div>
            <h3>Attendance Insights</h3>
            <p className="bgg-muted-text">Presence ratio, irregularities and daily attendance trends for {monthLabel}.</p>
          </div>
        </div>
      </div>

      <div className="bgg-att-insight-progress">
        <div className="bgg-att-progress-head">
          <span>Monthly Attendance Rate</span>
          <strong>{attendancePct !== null ? `${attendancePct}%` : '—'}</strong>
        </div>
        <div className="bgg-att-progress-track">
          <div
            className="bgg-att-progress-fill"
            style={{ width: `${Math.min(100, attendancePct ?? 0)}%` }}
          />
        </div>
        <div className="bgg-att-insight-counts">
          <span>Present: <strong>{presentDays}</strong></span>
          <span>Leaves: <strong>{leaveDays}</strong></span>
          <span>Late: <strong>{lateArrivals}</strong></span>
          <span>Absent: <strong>{absentDays}</strong></span>
        </div>
      </div>

      {missingLogoutDates.length > 0 ? (
        <div className="bgg-banner is-error">
          <AlertTriangle size={16} aria-hidden="true" />
          <span>
            Attendance Irregularity: Missing check-out recorded on {missingLogoutDates.join(', ')}. Submit a correction request below.
          </span>
        </div>
      ) : (
        <div className="bgg-att-clean-pill">
          <CheckCircle2 size={15} aria-hidden="true" />
          <span>No missing check-out irregularities detected.</span>
        </div>
      )}

      <div className="bgg-att-trends">
        <h4>Recent Presence Trend</h4>
        {recentTrend.length === 0 ? (
          <p className="bgg-empty-inline">No recorded attendance entries in {monthLabel} yet.</p>
        ) : (
          <div className="bgg-att-trend-bars">
            {recentTrend.map((r) => {
              const pct = Math.min(100, Math.max(12, Math.round((r.total_work_minutes / 480) * 100)));
              return (
                <div key={r.id} className="bgg-att-trend-col" title={`${r.attendance_date}: ${formatDurationMins(r.total_work_minutes)}`}>
                  <div className="bgg-att-trend-track">
                    <div
                      className={`bgg-att-trend-bar ${r.is_late ? 'is-late' : ''}`}
                      style={{ height: `${pct}%` }}
                    />
                  </div>
                  <span className="bgg-att-trend-date">{r.attendance_date.slice(5)}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
