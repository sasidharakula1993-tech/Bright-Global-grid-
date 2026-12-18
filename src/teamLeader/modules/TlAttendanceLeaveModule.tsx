import React, { useEffect, useState } from 'react';
import { Calendar, CalendarOff, Clock, FileCheck2, ShieldAlert } from 'lucide-react';
import { teamLeaderApi } from '../services/teamLeaderApi';

interface TlAttendanceLeaveModuleProps {
  subView: 'team-attendance' | 'attendance-corrections' | 'team-leave-calendar' | 'leave-requests';
  onChanged?: () => void;
}

function formatMins(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

export const TlAttendanceLeaveModule: React.FC<TlAttendanceLeaveModuleProps> = ({
  subView,
  onChanged,
}) => {
  const [attData, setAttData] = useState<{
    records: any[];
    corrections: any[];
    canApproveCorrections: boolean;
  }>({ records: [], corrections: [], canApproveCorrections: false });
  const [leaveData, setLeaveData] = useState<{ requests: any[]; canApproveLeaves: boolean }>({
    requests: [],
    canApproveLeaves: false,
  });
  const [viewFilter, setViewFilter] = useState<'all' | 'daily' | 'weekly' | 'monthly'>('all');
  const [empSearch, setEmpSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [remarksMap, setRemarksMap] = useState<Record<number, string>>({});
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadData = async () => {
    try {
      const [att, lv] = await Promise.all([
        teamLeaderApi.getAttendance(viewFilter),
        teamLeaderApi.getLeaves(),
      ]);
      setAttData(att);
      setLeaveData(lv);
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  };

  useEffect(() => {
    loadData();
  }, [subView, viewFilter]);

  const filteredRecords = attData.records.filter((r) => {
    const matchName =
      !empSearch.trim() ||
      String(r.employee_name).toLowerCase().includes(empSearch.trim().toLowerCase()) ||
      String(r.employee_code).toLowerCase().includes(empSearch.trim().toLowerCase());
    const matchStatus =
      statusFilter === 'All' ||
      (statusFilter === 'Late' && Boolean(r.is_late)) ||
      (statusFilter === 'Early' && Boolean(r.is_early_departure)) ||
      (statusFilter === 'Half-Day' && Boolean(r.is_half_day)) ||
      (statusFilter === 'WFH' && (r.login_location === 'Remote' || r.login_location === 'Hybrid')) ||
      (statusFilter === 'MissingCheckout' && Boolean(r.missing_checkout));
    return matchName && matchStatus;
  });

  if (subView === 'attendance-corrections') {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>Attendance Correction Requests Review</h2>
            <p className="bgg-muted-text">
              Team Leaders cannot directly edit employee-reported attendance times. Approvals require delegated Manager/HR authority.
            </p>
          </div>
          <span className="bgg-badge">
            Delegated Approval: {attData.canApproveCorrections ? 'Enabled' : 'Manager / HR Only (Remarks Permitted)'}
          </span>
        </div>

        {feedback && (
          <div className={`bgg-banner ${feedback.type === 'ok' ? 'is-success' : 'is-error'}`}>
            <span>{feedback.text}</span>
          </div>
        )}

        <section className="bgg-card bgg-form-stack">
          <div className="bgg-inline-icon-text">
            <FileCheck2 size={18} className="bgg-text-primary" />
            <h3>Team Correction Requests ({attData.corrections.length})</h3>
          </div>
          {attData.corrections.map((c) => (
            <div key={c.id} className="bgg-note-bubble">
              <div className="bgg-card-header">
                <strong>{c.employee_name} ({c.employee_code}) — {c.attendance_date}</strong>
                <span className="bgg-badge">{c.status}</span>
              </div>
              <p className="bgg-muted-text">
                Original: {c.original_login_time ?? 'N/A'}–{c.original_logout_time ?? 'N/A'} &rarr;{' '}
                Requested: {c.requested_login_time ?? '—'}–{c.requested_logout_time ?? '—'}
              </p>
              <p><strong>Employee Reason:</strong> {c.reason}</p>
              <div className="bgg-inline-form">
                <input
                  type="text"
                  placeholder="Add Team Leader review remarks..."
                  value={remarksMap[c.id] ?? ''}
                  onChange={(e) => setRemarksMap((p) => ({ ...p, [c.id]: e.target.value }))}
                />
                <button
                  type="button"
                  className="bgg-btn-outline"
                  onClick={async () => {
                    try {
                      await teamLeaderApi.reviewCorrection(c.id, 'Remarks Added', remarksMap[c.id] ?? 'Reviewed by TL');
                      setFeedback({ type: 'ok', text: 'Team Leader review remarks saved and audited.' });
                      await loadData();
                    } catch (err) {
                      setFeedback({ type: 'err', text: (err as Error).message });
                    }
                  }}
                >
                  Add Review Remarks
                </button>
                {attData.canApproveCorrections && (
                  <>
                    <button
                      type="button"
                      className="bgg-btn-primary"
                      onClick={async () => {
                        await teamLeaderApi.reviewCorrection(c.id, 'Approved', remarksMap[c.id] ?? 'Approved');
                        await loadData();
                        onChanged?.();
                      }}
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      className="bgg-btn-outline"
                      onClick={async () => {
                        await teamLeaderApi.reviewCorrection(c.id, 'Rejected', remarksMap[c.id] ?? 'Rejected');
                        await loadData();
                      }}
                    >
                      Reject
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </section>
      </div>
    );
  }

  if (subView === 'team-leave-calendar' || subView === 'leave-requests') {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>{subView === 'team-leave-calendar' ? 'Team Leave Calendar & Coverage' : 'Team Leave Requests'}</h2>
            <p className="bgg-muted-text">Monitor scheduled team absences and add coverage remarks without bypassing HR/Manager approval.</p>
          </div>
        </div>

        <div className="bgg-banner is-info">
          <ShieldAlert size={16} />
          <span>
            Leave Approval Policy: {leaveData.canApproveLeaves ? 'Delegated approval enabled.' : 'Final approval handled by Reporting Manager / HR. Team Leader can add coverage remarks.'}
          </span>
        </div>

        {feedback && (
          <div className={`bgg-banner ${feedback.type === 'ok' ? 'is-success' : 'is-error'}`}>
            <span>{feedback.text}</span>
          </div>
        )}

        <section className="bgg-card">
          <div className="bgg-card-header">
            <div className="bgg-inline-icon-text">
              {subView === 'team-leave-calendar' ? <Calendar size={18} className="bgg-text-primary" /> : <CalendarOff size={18} className="bgg-text-primary" />}
              <h3>Team Leave Schedule & Applications ({leaveData.requests.length})</h3>
            </div>
          </div>
          <div className="bgg-table-wrap">
            <table className="bgg-table">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Category & Dates</th>
                  <th>Reason & Notes</th>
                  <th>Status</th>
                  <th>Review Action</th>
                </tr>
              </thead>
              <tbody>
                {leaveData.requests.map((lr) => (
                  <tr key={lr.id}>
                    <td><strong>{lr.employee_name}</strong><div className="bgg-table-sub">{lr.employee_code}</div></td>
                    <td>{lr.category} ({lr.total_days}d)<div className="bgg-table-sub">{lr.start_date} &rarr; {lr.end_date}</div></td>
                    <td>{lr.reason}<div className="bgg-table-sub">{lr.decision_notes}</div></td>
                    <td><span className="bgg-badge">{lr.status}</span></td>
                    <td>
                      <div className="bgg-inline-form">
                        <input
                          type="text"
                          placeholder="Coverage remark..."
                          value={remarksMap[lr.id] ?? ''}
                          onChange={(e) => setRemarksMap((p) => ({ ...p, [lr.id]: e.target.value }))}
                        />
                        <button
                          type="button"
                          className="bgg-btn-outline"
                          onClick={async () => {
                            await teamLeaderApi.reviewLeave(lr.id, 'Remarks', remarksMap[lr.id] ?? 'Coverage verified');
                            setFeedback({ type: 'ok', text: 'Coverage remarks added.' });
                            await loadData();
                          }}
                        >
                          Add Remark
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="bgg-module-stack">
      <div className="bgg-module-header">
        <div>
          <h2>Team Attendance Monitoring</h2>
          <p className="bgg-muted-text">
            All login and logout times are displayed strictly as <strong>Employee-Reported</strong> alongside server submission timestamps.
          </p>
        </div>
        <div className="bgg-filter-bar">
          {(['all', 'daily', 'weekly', 'monthly'] as const).map((v) => (
            <button
              key={v}
              type="button"
              className={`bgg-filter-pill ${viewFilter === v ? 'is-active' : ''}`}
              onClick={() => setViewFilter(v)}
            >
              {v.toUpperCase()}
            </button>
          ))}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bgg-compact-select"
          >
            <option value="All">All Statuses</option>
            <option value="Late">Late Arrivals</option>
            <option value="Early">Early Departures</option>
            <option value="Half-Day">Half-Day</option>
            <option value="WFH">Remote / Hybrid</option>
            <option value="MissingCheckout">Missing Checkout</option>
          </select>
          <input
            type="search"
            placeholder="Search employee..."
            value={empSearch}
            onChange={(e) => setEmpSearch(e.target.value)}
            className="bgg-search-input"
          />
        </div>
      </div>

      <section className="bgg-card">
        <div className="bgg-card-header">
          <div className="bgg-inline-icon-text">
            <Clock size={18} className="bgg-text-primary" />
            <h3>Team Attendance Records ({filteredRecords.length})</h3>
          </div>
        </div>
        <div className="bgg-table-wrap">
          <table className="bgg-table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Date</th>
                <th>Employee-Reported Login</th>
                <th>Employee-Reported Logout</th>
                <th>Working Duration</th>
                <th>Status</th>
                <th>Server Submission Timestamp</th>
              </tr>
            </thead>
            <tbody>
              {filteredRecords.map((r) => (
                <tr key={r.id}>
                  <td><strong>{r.employee_name}</strong><div className="bgg-table-sub">{r.employee_code}</div></td>
                  <td>{r.attendance_date}</td>
                  <td>{r.reported_login_time} ({r.login_location})</td>
                  <td>
                    {r.reported_logout_time ?? (r.missing_checkout ? 'Missing Checkout' : 'Active Now')}
                  </td>
                  <td>{formatMins(Number(r.total_work_minutes))}</td>
                  <td>
                    <span className="bgg-badge">{r.status}</span>
                    {Boolean(r.is_late) && <span className="bgg-badge bgg-badge-high">Late</span>}
                    {Boolean(r.missing_checkout) && (
                      <span className="bgg-badge bgg-badge-high">Missing Checkout</span>
                    )}
                  </td>
                  <td className="bgg-mono-small">{String(r.login_server_submitted_at).slice(0, 19).replace('T', ' ')} UTC</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
