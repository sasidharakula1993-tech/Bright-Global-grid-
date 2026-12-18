import React from 'react';
import { Search } from 'lucide-react';
import type { AttendanceRangeFilter } from './AttendanceHeader';

interface AttendanceFiltersProps {
  dateSearch: string;
  onDateSearchChange: (val: string) => void;
  statusFilter: string;
  onStatusFilterChange: (val: string) => void;
  rangeFilter: AttendanceRangeFilter;
  onRangeFilterChange: (val: AttendanceRangeFilter) => void;
}

export const AttendanceFilters: React.FC<AttendanceFiltersProps> = ({
  dateSearch,
  onDateSearchChange,
  statusFilter,
  onStatusFilterChange,
  rangeFilter,
  onRangeFilterChange,
}) => {
  return (
    <div className="bgg-att-filter-row" role="search" aria-label="Filter attendance history">
      <div className="bgg-att-search-box">
        <Search size={14} aria-hidden="true" />
        <input
          type="search"
          aria-label="Search attendance by date"
          placeholder="Search by date (YYYY-MM-DD)..."
          value={dateSearch}
          onChange={(e) => onDateSearchChange(e.target.value)}
        />
      </div>

      <div className="bgg-filter-bar">
        {(['all', 'daily', 'weekly', 'monthly'] as const).map((r) => (
          <button
            key={r}
            type="button"
            className={`bgg-filter-pill ${rangeFilter === r ? 'is-active' : ''}`}
            onClick={() => onRangeFilterChange(r)}
          >
            {r === 'all' ? 'ALL' : r.toUpperCase()}
          </button>
        ))}

        <select
          aria-label="Filter attendance by status"
          className="bgg-compact-select"
          value={statusFilter}
          onChange={(e) => onStatusFilterChange(e.target.value)}
        >
          <option value="all">All Statuses</option>
          <option value="present">Present</option>
          <option value="late">Late Arrivals</option>
          <option value="missing">Missing Checkout</option>
          <option value="early">Early Out</option>
          <option value="wfh">Remote / Hybrid</option>
        </select>
      </div>
    </div>
  );
};
