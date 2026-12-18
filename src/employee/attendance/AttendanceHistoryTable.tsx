import React, { useState } from 'react';
import { Clock, Eye, X } from 'lucide-react';
import { AttendanceFilters } from './AttendanceFilters';
import type { AttendanceRangeFilter } from './AttendanceHeader';
import { AttendanceStatusBadge } from './AttendanceStatusBadge';
import {
  formatCheckTime,
  formatDurationMins,
  type AttendanceRecordItem,
} from './attendanceTypes';

interface AttendanceHistoryTableProps {
  records: AttendanceRecordItem[];
  loading: boolean;
  dateSearch: string;
  onDateSearchChange: (val: string) => void;
  statusFilter: string;
  onStatusFilterChange: (val: string) => void;
  rangeFilter: AttendanceRangeFilter;
  onRangeFilterChange: (val: AttendanceRangeFilter) => void;
  page: number;
  pageSize: number;
  onPageChange: (nextPage: number) => void;
}

export const AttendanceHistoryTable: React.FC<AttendanceHistoryTableProps> = ({
  records,
  loading,
  dateSearch,
  onDateSearchChange,
  statusFilter,
  onStatusFilterChange,
  rangeFilter,
  onRangeFilterChange,
  page,
  pageSize,
  onPageChange,
}) => {
  const [inspectRecord, setInspectRecord] = useState<AttendanceRecordItem | null>(null);

  const totalPages = Math.max(1, Math.ceil(records.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedRecords = records.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <section className="bgg-card bgg-att-history-card" aria-label="Attendance History">
      <div className="bgg-card-header">
        <div className="bgg-inline-icon-text">
          <Clock size={18} className="bgg-text-primary" aria-hidden="true" />
          <div>
            <h3>Attendance History ({records.length})</h3>
            <p className="bgg-muted-text">Daily recorded check-in, check-out, status and work duration.</p>
          </div>
        </div>
      </div>

      <AttendanceFilters
        dateSearch={dateSearch}
        onDateSearchChange={onDateSearchChange}
        statusFilter={statusFilter}
        onStatusFilterChange={onStatusFilterChange}
        rangeFilter={rangeFilter}
        onRangeFilterChange={onRangeFilterChange}
      />

      {loading ? (
        <p className="bgg-empty-inline">Loading attendance records...</p>
      ) : pagedRecords.length === 0 ? (
        <p className="bgg-empty-inline">No attendance records match your selected date or filter.</p>
      ) : (
        <>
          <div className="bgg-table-wrap">
            <table className="bgg-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Check-in</th>
                  <th>Check-out</th>
                  <th>Status</th>
                  <th>Work Duration</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {pagedRecords.map((r) => {
                  const checkIn = formatCheckTime(
                    r.login_server_submitted_at,
                    r.reported_login_time,
                    r.login_remarks,
                  );
                  const checkOut = r.reported_logout_time
                    ? formatCheckTime(
                        r.logout_server_submitted_at,
                        r.reported_logout_time,
                        r.logout_remarks,
                      )
                    : r.missing_checkout
                      ? 'Missing Checkout'
                      : 'Active';
                  return (
                    <tr key={r.id}>
                      <td>
                        <strong>{r.attendance_date}</strong>
                        <div className="bgg-table-sub">{r.login_location || 'Office'}</div>
                      </td>
                      <td>{checkIn}</td>
                      <td>{checkOut}</td>
                      <td>
                        <div className="bgg-inline-actions">
                          <AttendanceStatusBadge
                            status={r.missing_checkout ? 'Missing Checkout' : r.status}
                            isLate={Boolean(r.is_late)}
                            missingCheckout={Boolean(r.missing_checkout)}
                          />
                          {Boolean(r.is_late) && (
                            <AttendanceStatusBadge status="Late" isLate />
                          )}
                        </div>
                      </td>
                      <td>{formatDurationMins(r.total_work_minutes)}</td>
                      <td>
                        <button
                          type="button"
                          className="bgg-btn-outline bgg-att-view-btn"
                          onClick={() =>
                            setInspectRecord(inspectRecord?.id === r.id ? null : r)
                          }
                        >
                          <Eye size={13} aria-hidden="true" />
                          <span>View Details</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="bgg-pagination-bar">
              <button
                type="button"
                className="bgg-btn-outline"
                disabled={safePage <= 1}
                onClick={() => onPageChange(Math.max(1, safePage - 1))}
              >
                Previous
              </button>
              <span className="bgg-muted-text">
                Page {safePage} of {totalPages}
              </span>
              <button
                type="button"
                className="bgg-btn-outline"
                disabled={safePage >= totalPages}
                onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
              >
                Next
              </button>
            </div>
          )}
        </>
      )}

      {inspectRecord && (
        <div className="bgg-att-day-detail" role="region" aria-label="Attendance Record Details">
          <div className="bgg-card-header">
            <strong>Record Details — {inspectRecord.attendance_date}</strong>
            <button
              type="button"
              className="bgg-icon-btn"
              onClick={() => setInspectRecord(null)}
              aria-label="Close record details"
            >
              <X size={15} />
            </button>
          </div>
          <div className="bgg-att-detail-kv">
            <div>
              <span>Server Check-in Timestamp</span>
              <strong className="bgg-mono-small">
                {String(inspectRecord.login_server_submitted_at).slice(0, 19).replace('T', ' ')} UTC
              </strong>
            </div>
            <div>
              <span>Server Check-out Timestamp</span>
              <strong className="bgg-mono-small">
                {inspectRecord.logout_server_submitted_at
                  ? `${String(inspectRecord.logout_server_submitted_at).slice(0, 19).replace('T', ' ')} UTC`
                  : 'Not recorded'}
              </strong>
            </div>
            <div>
              <span>Break / Overtime</span>
              <strong>
                {inspectRecord.total_break_minutes}m break · {inspectRecord.overtime_minutes}m OT
              </strong>
            </div>
            <div>
              <span>Work Notes</span>
              <strong>{inspectRecord.eod_work_summary || inspectRecord.login_remarks || '—'}</strong>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
