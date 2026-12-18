import React, { useEffect, useState } from 'react';
import { CalendarOff, Clock, History, ShieldAlert } from 'lucide-react';
import { managerApi } from '../services/managerApi';

interface MgrAttendanceLeaveModuleProps {
  subView: 'attendance' | 'leaves';
  onChanged?: () => void;
}

export const MgrAttendanceLeaveModule: React.FC<MgrAttendanceLeaveModuleProps> = ({
  subView,
  onChanged,
}) => {
  const [attData, setAttData] = useState<{
    records: any[];
    corrections: any[];
    auditLogs: any[];
    canApproveCorrections: boolean;
  }>({ records: [], corrections: [], auditLogs: [], canApproveCorrections: false });
  const [leaveData, setLeaveData] = useState<{ requests: any[]; canApproveLeaves: boolean }>({
    requests: [],
    canApproveLeaves: false,
  });
  const [remarksMap, setRemarksMap] = useState<Record<number, string>>({});
  const [attFilter, setAttFilter] = useState('All');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadData = async () => {
    try {
      const [att, lv] = await Promise.all([managerApi.getAttendance(), managerApi.getLeaves()]);
      setAttData(att);
      setLeaveData(lv);
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  };

  useEffect(() => {
    loadData();
  }, [subView]);

  if (subView === 'leaves') {
    return (
      <div className="bgg-module-stack">
        <div className="bgg-module-header">
          <div>
            <h2>Department Leave Management</h2>
            <p className="bgg-muted-text">Review employee leave requests, check team coverage, or forward requests to HR.</p>
          </div>
          <span className="bgg-badge bgg-badge-ok">
            Delegated Leave Approval: {leaveData.canApproveLeaves ? 'Authorized' : 'Forward to HR'}
          </span>
        </div>
        {feedback && <div className={`bgg-banner ${feedback.type === 'ok' ? 'is-success' : 'is-error'}`}><span>{feedback.text}</span></div>}

        <section className="bgg-card">
          <div className="bgg-inline-icon-text" style={{ marginBottom: 10 }}>
            <CalendarOff size={18} className="bgg-text-primary" />
            <h3>Department Leave Requests & Calendar ({leaveData.requests.length})</h3>
          </div>
          <div className="bgg-table-wrap">
            <table className="bgg-table">
              <thead>
                <tr><th>Employee & Team</th><th>Leave & Dates</th><th>Reason</th><th>Status & Reviewer</th><th>Decision</th></tr>
              </thead>
              <tbody>
                {leaveData.requests.map((lr) => (
                  <tr key={lr.id}>
                    <td><strong>{lr.employee_name}</strong><div className="bgg-table-sub">{lr.team_name ?? 'Department'}</div></td>
                    <td>{lr.category} ({lr.total_days}d)<div className="bgg-table-sub">{lr.start_date} &rarr; {lr.end_date}</div></td>
                    <td>{lr.reason}</td>
                    <td><span className="bgg-badge">{lr.status}</span><div className="bgg-table-sub">{lr.approver_name}: {lr.decision_notes}</div></td>
                    <td>
                      {lr.status === 'Pending' && (
                        <div className="bgg-form-stack">
                          <input
                            type="text"
                            placeholder="Review comments..."
                            value={remarksMap[lr.id] ?? ''}
                            onChange={(e) => setRemarksMap((p) => ({ ...p, [lr.id]: e.target.value }))}
                          />
                          <div className="bgg-inline-actions">
                            {leaveData.canApproveLeaves && (
                              <>
                                <button
                                  type="button"
                                  className="bgg-btn-primary"
                                  onClick={async () => {
                                    await managerApi.reviewLeave(lr.id, 'Approved', remarksMap[lr.id] ?? 'Approved');
                                    setFeedback({ type: 'ok', text: 'Leave approved & balance updated.' });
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
                                    await managerApi.reviewLeave(lr.id, 'Rejected', remarksMap[lr.id] ?? 'Rejected');
                                    setFeedback({ type: 'ok', text: 'Leave rejected.' });
                                    await loadData();
                                    onChanged?.();
                                  }}
                                >
                                  Reject
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              className="bgg-btn-outline"
                              onClick={async () => {
                                await managerApi.reviewLeave(lr.id, 'Forward to HR', remarksMap[lr.id] ?? 'Forwarded');
                                setFeedback({ type: 'ok', text: 'Leave request forwarded to HR.' });
                                await loadData();
                              }}
                            >
                              Forward to HR
                            </button>
                          </div>
                        </div>
                      )}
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

  const filteredAtt = attData.records.filter((r) => {
    if (attFilter === 'Late') return Boolean(r.is_late);
    if (attFilter === 'Early') return Boolean(r.is_early_departure);
    if (attFilter === 'Overtime') return Number(r.overtime_minutes) > 0;
    return true;
  });

  return (
    <div className="bgg-module-stack">
      <div className="bgg-module-header">
        <div>
          <h2>Department Attendance Monitoring</h2>
          <p className="bgg-muted-text">
            Employee-entered login/logout times are kept strictly separate from server submission timestamps; original records are preserved on every correction.
          </p>
        </div>
        <div className="bgg-filter-bar">
          {['All', 'Late', 'Early', 'Overtime'].map((f) => (
            <button
              key={f}
              type="button"
              className={`bgg-filter-pill ${attFilter === f ? 'is-active' : ''}`}
              onClick={() => setAttFilter(f)}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      <div className="bgg-banner is-info">
        <ShieldAlert size={16} />
        <span>Audit Integrity: Managers cannot secretly edit original attendance rows. All correction approvals are logged immutably.</span>
      </div>

      {feedback && <div className={`bgg-banner ${feedback.type === 'ok' ? 'is-success' : 'is-error'}`}><span>{feedback.text}</span></div>}

      <section className="bgg-card">
        <div className="bgg-inline-icon-text" style={{ marginBottom: 10 }}>
          <Clock size={18} className="bgg-text-primary" />
          <h3>Attendance Records ({filteredAtt.length})</h3>
        </div>
        <div className="bgg-table-wrap">
          <table className="bgg-table">
            <thead>
              <tr><th>Employee</th><th>Date</th><th>Employee-Reported Login/Out</th><th>Server Timestamp</th><th>Duration / OT</th><th>Status</th></tr>
            </thead>
            <tbody>
              {filteredAtt.map((r) => (
                <tr key={r.id}>
                  <td><strong>{r.employee_name}</strong><div className="bgg-table-sub">{r.team_name ?? 'Department'}</div></td>
                  <td>{r.attendance_date}</td>
                  <td>
                    {r.reported_login_time} &rarr;{' '}
                    {r.reported_logout_time ?? (r.missing_checkout ? 'Missing Checkout' : 'Active')} ({r.login_location})
                  </td>
                  <td className="bgg-mono-small">{String(r.login_server_submitted_at).slice(0, 19).replace('T', ' ')} UTC</td>
                  <td>{Math.floor(Number(r.total_work_minutes) / 60)}h {Number(r.total_work_minutes) % 60}m (OT: {r.overtime_minutes}m)</td>
                  <td>
                    <span className="bgg-badge">{r.status}</span>
                    {Boolean(r.missing_checkout) && <span className="bgg-badge bgg-badge-high">Missing Checkout</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="bgg-two-col">
        <section className="bgg-card bgg-form-stack">
          <h3>Attendance Correction Requests</h3>
          {attData.corrections.map((c) => (
            <div key={c.id} className="bgg-note-bubble">
              <div className="bgg-card-header">
                <strong>{c.employee_name} — {c.attendance_date}</strong>
                <span className="bgg-badge">{c.status}</span>
              </div>
              <p className="bgg-muted-text">
                Original: {c.original_login_time ?? 'N/A'}–{c.original_logout_time ?? 'N/A'} &rarr; Requested: {c.requested_login_time ?? '—'}–{c.requested_logout_time ?? '—'}
              </p>
              <p><strong>Reason:</strong> {c.reason}</p>
              {c.status === 'Pending' && attData.canApproveCorrections && (
                <div className="bgg-inline-form">
                  <input
                    type="text"
                    placeholder="Approval / rejection remarks..."
                    value={remarksMap[c.id] ?? ''}
                    onChange={(e) => setRemarksMap((p) => ({ ...p, [c.id]: e.target.value }))}
                  />
                  <button
                    type="button"
                    className="bgg-btn-primary"
                    onClick={async () => {
                      await managerApi.reviewCorrection(c.id, 'Approved', remarksMap[c.id] ?? 'Approved');
                      setFeedback({ type: 'ok', text: 'Correction approved and logged in immutable audit history.' });
                      await loadData();
                    }}
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    className="bgg-btn-outline"
                    onClick={async () => {
                      await managerApi.reviewCorrection(c.id, 'Rejected', remarksMap[c.id] ?? 'Rejected');
                      setFeedback({ type: 'ok', text: 'Correction rejected.' });
                      await loadData();
                    }}
                  >
                    Reject
                  </button>
                </div>
              )}
            </div>
          ))}
        </section>

        <section className="bgg-card bgg-form-stack">
          <div className="bgg-inline-icon-text">
            <History size={18} className="bgg-text-primary" />
            <h3>Immutable Attendance Audit History</h3>
          </div>
          {attData.auditLogs.slice(0, 8).map((log) => (
            <div key={log.id} className="bgg-list-row">
              <span><strong>{log.action}</strong> ({log.employee_name})</span>
              <span className="bgg-mono-small">{String(log.created_at).slice(0, 19).replace('T', ' ')}</span>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
};
