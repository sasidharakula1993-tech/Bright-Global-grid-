import React from 'react';
import { ArrowLeft, CalendarDays } from 'lucide-react';

export type AttendanceRangeFilter = 'all' | 'daily' | 'weekly' | 'monthly';

interface AttendanceHeaderProps {
  selectedMonth: string;
  onMonthChange: (month: string) => void;
  rangeFilter: AttendanceRangeFilter;
  onRangeChange: (range: AttendanceRangeFilter) => void;
  onBackToDashboard: () => void;
}

export const AttendanceHeader: React.FC<AttendanceHeaderProps> = ({
  selectedMonth,
  onMonthChange,
  rangeFilter,
  onRangeChange,
  onBackToDashboard,
}) => {
  return (
    <header className="bgg-att-header">
      <div className="bgg-att-header-left">
        <div className="bgg-emp-page-header-kicker">TIME &amp; ATTENDANCE · PRESENCE &amp; RECORDS</div>
        <h1>Attendance</h1>
        <p>Track your daily attendance, monthly presence and attendance history.</p>
      </div>

      <div className="bgg-att-header-controls">
        <label className="bgg-att-control-pill" title="Select attendance month">
          <CalendarDays size={15} aria-hidden="true" />
          <input
            type="month"
            aria-label="Select attendance month"
            value={selectedMonth}
            onChange={(e) => {
              if (e.target.value) onMonthChange(e.target.value);
            }}
          />
        </label>

        <select
          aria-label="Attendance date range filter"
          className="bgg-att-select"
          value={rangeFilter}
          onChange={(e) => onRangeChange(e.target.value as AttendanceRangeFilter)}
        >
          <option value="monthly">Selected Month</option>
          <option value="daily">Today</option>
          <option value="weekly">Last 7 Days</option>
          <option value="all">All Records</option>
        </select>

        <button type="button" className="bgg-btn-outline" onClick={onBackToDashboard}>
          <ArrowLeft size={14} aria-hidden="true" />
          <span>Back to Dashboard</span>
        </button>
      </div>
    </header>
  );
};
