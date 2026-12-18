import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  History,
  Repeat,
} from 'lucide-react';
import { employeeApi } from '../services/employeeApi';
import { WorkTimerWidget } from '../components/WorkTimerWidget';

interface AttendanceWorkspaceModuleProps {
  subView: 'attendance' | 'working-hours' | 'shifts';
  onChanged?: () => void;
}

function formatMins(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

export const AttendanceWorkspaceModule: React.FC<AttendanceWorkspaceModuleProps> = ({
  subView,
  onChanged,
}) => {
  const today = new Date().toISOString().slice(0, 10);
  const [viewFilter, setViewFilter] = useState<'all' | 'daily' | 'weekly' | 'monthly'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [displayMode, setDisplayMode] = useState<'table' | 'calendar'>('table');
  const [page, setPage] = useState(1);
  const pageSize = 7;
  const [data, setData] = useState<Record<string, any> | null>(null);
  const [shiftData, setShiftData] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Shift Change State
  const [reqShiftId, setReqShiftId] = useState<number>(0);
  const [reqShiftDate, setReqShiftDate] = useState(today);
  const [reqShiftReason, setReqShiftReason] = useState('');

  const loadAll = async () => {
    setLoading(true);
    try {
      const [att, shf] = await Promise.all([
        employeeApi.getAttendance(viewFilter),
        employeeApi.getShifts(),
      ]);
      setData(att);
      setShiftData(shf);
      if (shf.shifts?.length > 0 && !reqShiftId) {
        setReqShiftId(shf.shifts[0].id);
      }
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [viewFilter]);

  const handleShiftChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await employeeApi.requestShiftChange({
        requestedShiftId: reqShiftId,
        effectiveDate: reqShiftDate,
        reason: reqShiftReason,
      });
      setFeedback({ type: 'ok', text: 'Shift change request submitted for manager/HR review.' });
      setReqShiftReason('');
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  };

  const records: Array<Record<string, any>> = data?.records ?? [];
  const filteredRecords = records.filter((r) => {
    if (categoryFilter === 'late') return Boolean(r.is_late);
    if (categoryFilter === 'early') return Boolean(r.is_early_departure);
    if (categoryFilter === 'half') return Boolean(r.is_half_day);
    if (categoryFilter === 'overtime') return Number(r.overtime_minutes) > 0;
    if (categoryFilter === 'wfh') return r.login_location === 'Remote' || r.login_location === 'Hybrid';
    if (categoryFilter === 'holiday') return Boolean(r.is_holiday_work);
    return true;
  });

  const totalWorkMins = filteredRecords.reduce((s, r) => s + Number(r.total_work_minutes || 0), 0);
  const totalBreakMins = filteredRecords.reduce((s, r) => s + Number(r.total_break_minutes || 0), 0);
  const totalOtMins = filteredRecords.reduce((s, r) => s + Number(r.overtime_minutes || 0), 0);
  const avgDailyMins = filteredRecords.length > 0 ? Math.round(totalWorkMins / filteredRecords.length) : 0;

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / pageSize));
  const pagedRecords = filteredRecords.slice((page - 1) * pageSize, page * pageSize);

  // Build current month calendar days
  const nowDate = new Date();
  const calYear = nowDate.getFullYear();
  const calMonth = nowDate.getMonth();
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const calDays = Array.from({ length: daysInMonth }, (_, i) => {
    const dayNum = i + 1;
    const iso = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
    const rec = records.find((r) => r.attendance_date === iso);
    return { dayNum, iso, rec };
  });

  return (
    <div className="bgg-module-stack">
      <div className="bgg-module-header">
        <div>
          <h2>
            {subView === 'shifts'
              ? 'Shift Management & Schedule'
              : subView === 'working-hours'
                ? 'Working Hours, Breaks & Overtime Analytics'
                : 'Attendance & Workforce Time Management'}
          </h2>
          <p className="bgg-muted-text">
            All manually entered login/logout times are explicitly marked as{' '}
            <strong>Employee-Reported Times</strong> with separate server submission timestamps and immutable audit history.
          </p>
        </div>

        <a
          href="/api/employee/attendance/export"
          className="bgg-btn-outline"
          download="bright-grid-attendance-report.csv"
        >
          <Download size={16} />
          <span>Export Attendance CSV</span>
        </a>
      </div>

      {feedback && (
        <div className={`bgg-banner ${feedback.type === 'ok' ? 'is-success' : 'is-error'}`} role="alert">
          {feedback.type === 'ok' ? <CheckCircle2 size={17} /> : <AlertCircle size={17} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {subView !== 'shifts' && (
        <WorkTimerWidget
          initialSession={data?.workSession ?? null}
          onSessionUpdated={(_, msg) => {
            if (msg) setFeedback({ type: 'ok', text: msg });
            void loadAll();
            onChanged?.();
          }}
        />
      )}

      {/* Working Hours & Attendance Summary Strip */}
      <section className="bgg-kpi-grid" aria-label="Working Hours Summary">
        <div className="bgg-kpi-card">
          <div className="bgg-kpi-label">Logged Days (Filtered)</div>
          <div className="bgg-kpi-value">{filteredRecords.length}</div>
          <div className="bgg-kpi-sub">Employee-reported entries</div>
        </div>
        <div className="bgg-kpi-card">
          <div className="bgg-kpi-label">Total Net Working Hours</div>
          <div className="bgg-kpi-value">{formatMins(totalWorkMins)}</div>
          <div className="bgg-kpi-sub">Avg {formatMins(avgDailyMins)} / day</div>
        </div>
        <div className="bgg-kpi-card">
          <div className="bgg-kpi-label">Total Break Duration</div>
          <div className="bgg-kpi-value">{formatMins(totalBreakMins)}</div>
          <div className="bgg-kpi-sub">Linked to break entries</div>
        </div>
        <div className="bgg-kpi-card">
          <div className="bgg-kpi-label">Overtime Recorded</div>
          <div className="bgg-kpi-value">{formatMins(totalOtMins)}</div>
          <div className="bgg-kpi-sub">Beyond 8h daily baseline</div>
        </div>
      </section>

      {subView === 'shifts' && (
        <section className="bgg-card bgg-form-stack">
          <div className="bgg-card-header">
            <div className="bgg-inline-icon-text">
              <Repeat size={18} className="bgg-text-primary" />
              <h3>Assigned Shift & Shift Change Request</h3>
            </div>
          </div>
          {shiftData?.activeShift && (
            <div className="bgg-highlight-box">
              <strong>{shiftData.activeShift.name}</strong>
              <p>
                Hours: {shiftData.activeShift.start_time} – {shiftData.activeShift.end_time} &bull;{' '}
                {shiftData.activeShift.is_night_shift ? 'Night Shift' : 'Day Shift'} (Grace:{' '}
                {shiftData.activeShift.grace_minutes}m)
              </p>
            </div>
          )}
          <form className="bgg-form-stack" onSubmit={handleShiftChange}>
            <div className="bgg-form-grid-2">
              <label className="bgg-label">
                Requested Shift
                <select
                  value={reqShiftId}
                  onChange={(e) => setReqShiftId(Number(e.target.value))}
                >
                  {(shiftData?.shifts ?? []).map((s: Record<string, any>) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.start_time}-{s.end_time})
                    </option>
                  ))}
                </select>
              </label>
              <label className="bgg-label">
                Effective Date
                <input
                  type="date"
                  value={reqShiftDate}
                  onChange={(e) => setReqShiftDate(e.target.value)}
                  required
                />
              </label>
            </div>
            <label className="bgg-label">
              Reason
              <input
                type="text"
                placeholder="Business or schedule justification"
                value={reqShiftReason}
                onChange={(e) => setReqShiftReason(e.target.value)}
                required
              />
            </label>
            <button type="submit" className="bgg-btn-primary">
              Submit Shift Change Request
            </button>
          </form>
        </section>
      )}

      {/* Attendance History Table */}
      <section className="bgg-card">
        <div className="bgg-card-header">
          <div className="bgg-inline-icon-text">
            <Clock size={18} className="bgg-text-primary" />
            <h3>Attendance Log & Server Submission Audit</h3>
          </div>
          <div className="bgg-filter-bar">
            {(['table', 'calendar'] as const).map((m) => (
              <button
                key={m}
                type="button"
                className={`bgg-filter-pill ${displayMode === m ? 'is-active' : ''}`}
                onClick={() => setDisplayMode(m)}
              >
                {m === 'table' ? 'Log Table' : 'Calendar Grid'}
              </button>
            ))}
            {(['all', 'daily', 'weekly', 'monthly'] as const).map((v) => (
              <button
                key={v}
                type="button"
                className={`bgg-filter-pill ${viewFilter === v ? 'is-active' : ''}`}
                onClick={() => {
                  setViewFilter(v);
                  setPage(1);
                }}
              >
                {v.toUpperCase()}
              </button>
            ))}
            <select
              aria-label="Filter attendance category"
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              className="bgg-compact-select"
            >
              <option value="all">All Records</option>
              <option value="late">Late Arrivals</option>
              <option value="early">Early Departures</option>
              <option value="half">Half-Day</option>
              <option value="overtime">Overtime</option>
              <option value="wfh">WFH / Hybrid</option>
              <option value="holiday">Holiday Attendance</option>
            </select>
          </div>
        </div>

        {loading ? (
          <p className="bgg-empty-inline">Loading attendance records...</p>
        ) : displayMode === 'calendar' ? (
          <div className="bgg-att-cal-grid" aria-label="Monthly Attendance Calendar">
            {calDays.map(({ dayNum, iso, rec }) => (
              <div
                key={iso}
                className={`bgg-att-cal-cell ${rec ? (rec.is_late ? 'is-late' : 'is-present') : ''}`}
              >
                <div className="bgg-att-cal-day">{dayNum}</div>
                {rec ? (
                  <>
                    <div className="bgg-att-cal-time">{rec.reported_login_time}–{rec.reported_logout_time ?? '...'}</div>
                    <div className="bgg-table-sub">{rec.login_location}</div>
                  </>
                ) : (
                  <div className="bgg-table-sub">—</div>
                )}
              </div>
            ))}
          </div>
        ) : filteredRecords.length === 0 ? (
          <p className="bgg-empty-inline">No attendance entries match the selected filter.</p>
        ) : (
          <>
          <div className="bgg-table-wrap">
            <table className="bgg-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Reported Login (Location)</th>
                  <th>Server Login Timestamp</th>
                  <th>Reported Logout</th>
                  <th>Net Work / Breaks</th>
                  <th>Flags & Status</th>
                </tr>
              </thead>
              <tbody>
                {pagedRecords.map((r) => (
                  <tr key={r.id}>
                    <td><strong>{r.attendance_date}</strong></td>
                    <td>
                      {r.reported_login_time} ({r.login_location})
                      <div className="bgg-table-sub">Employee-reported</div>
                    </td>
                    <td className="bgg-mono-small">
                      {String(r.login_server_submitted_at).slice(0, 19).replace('T', ' ')} UTC
                    </td>
                    <td>
                      {r.reported_logout_time ?? 'Pending'}
                      {r.logout_server_submitted_at && (
                        <div className="bgg-table-sub">
                          Server: {String(r.logout_server_submitted_at).slice(11, 19)} UTC
                        </div>
                      )}
                    </td>
                    <td>
                      {formatMins(Number(r.total_work_minutes))}
                      <div className="bgg-table-sub">Breaks: {r.total_break_minutes}m</div>
                    </td>
                    <td>
                      <span className="bgg-badge">{r.status}</span>
                      {Boolean(r.is_late) && <span className="bgg-badge bgg-badge-high">Late</span>}
                      {Boolean(r.is_early_departure) && <span className="bgg-badge">Early Out</span>}
                      {Number(r.overtime_minutes) > 0 && (
                        <span className="bgg-badge bgg-badge-ok">OT {r.overtime_minutes}m</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {totalPages > 1 && (
            <div className="bgg-pagination-bar">
              <button
                type="button"
                className="bgg-btn-outline"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </button>
              <span className="bgg-muted-text">Page {page} of {totalPages}</span>
              <button
                type="button"
                className="bgg-btn-outline"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </button>
            </div>
          )}
          </>
        )}
      </section>

      {/* Immutable Audit History */}
      <section className="bgg-card">
        <div className="bgg-card-header">
          <div className="bgg-inline-icon-text">
            <History size={18} className="bgg-text-primary" />
            <h3>Immutable Attendance Audit Trail</h3>
          </div>
        </div>
        <div className="bgg-list-stack">
          {(data?.auditLogs ?? []).slice(0, 8).map((log: Record<string, any>) => (
            <div key={log.id} className="bgg-list-row">
              <div>
                <strong>{log.action}</strong>
                <p className="bgg-muted-text">Record #{log.attendance_id ?? 'N/A'}</p>
              </div>
              <span className="bgg-mono-small">{String(log.created_at).slice(0, 19).replace('T', ' ')} UTC</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
