import React, { useState } from 'react';
import { FileEdit } from 'lucide-react';
import { employeeApi } from '../services/employeeApi';
import { AttendanceStatusBadge } from './AttendanceStatusBadge';
import type { AttendanceCorrectionItem } from './attendanceTypes';

interface AttendanceCorrectionRequestsProps {
  todayIso: string;
  corrections: AttendanceCorrectionItem[];
  onSubmitted: (message: string) => void;
}

export const AttendanceCorrectionRequests: React.FC<AttendanceCorrectionRequestsProps> = ({
  todayIso,
  corrections,
  onSubmitted,
}) => {
  const [corrDate, setCorrDate] = useState(todayIso);
  const [requestedLoginTime, setRequestedLoginTime] = useState('');
  const [requestedLogoutTime, setRequestedLogoutTime] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const res = await employeeApi.submitCorrection({
        attendanceDate: corrDate,
        requestedLoginTime: requestedLoginTime || undefined,
        requestedLogoutTime: requestedLogoutTime || undefined,
        reason,
      });
      setReason('');
      setRequestedLoginTime('');
      setRequestedLogoutTime('');
      const msg = res.message || 'Attendance correction request submitted.';
      setSuccessMsg(msg);
      onSubmitted(msg);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="bgg-card bgg-att-corrections-card" aria-label="Attendance Correction Requests">
      <div className="bgg-card-header">
        <div className="bgg-inline-icon-text">
          <FileEdit size={18} className="bgg-text-primary" aria-hidden="true" />
          <div>
            <h3>Attendance Correction Requests</h3>
            <p className="bgg-muted-text">
              Request controlled adjustments for missed check-outs or timing discrepancies.
            </p>
          </div>
        </div>
        <span className="bgg-badge">{corrections.length} Logged</span>
      </div>

      <form className="bgg-form-stack" onSubmit={handleSubmit}>
        <div className="bgg-form-grid-3">
          <label className="bgg-label">
            Date
            <input
              type="date"
              value={corrDate}
              onChange={(e) => setCorrDate(e.target.value)}
              required
            />
          </label>
          <label className="bgg-label">
            Requested Check-in
            <input
              type="time"
              value={requestedLoginTime}
              onChange={(e) => setRequestedLoginTime(e.target.value)}
            />
          </label>
          <label className="bgg-label">
            Requested Check-out
            <input
              type="time"
              value={requestedLogoutTime}
              onChange={(e) => setRequestedLogoutTime(e.target.value)}
            />
          </label>
        </div>

        <label className="bgg-label">
          Reason
          <input
            type="text"
            placeholder="Explain attendance discrepancy for manager / HR approval"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            required
          />
        </label>

        {errorMsg && (
          <div className="bgg-banner is-error" role="alert">
            <span>{errorMsg}</span>
          </div>
        )}
        {successMsg && (
          <div className="bgg-banner is-success" role="status">
            <span>{successMsg}</span>
          </div>
        )}

        <div>
          <button type="submit" className="bgg-btn-primary" disabled={submitting}>
            {submitting ? 'Submitting...' : 'Submit Correction Request'}
          </button>
        </div>
      </form>

      <div className="bgg-att-corr-list">
        <h4>Submitted Requests ({corrections.length})</h4>
        {corrections.length === 0 ? (
          <p className="bgg-empty-inline">No correction requests submitted yet.</p>
        ) : (
          <div className="bgg-list-stack">
            {corrections.slice(0, 6).map((c) => (
              <div key={c.id} className="bgg-list-row">
                <div>
                  <strong>
                    {c.attendance_date} &middot; {c.requested_login_time ?? '—'} &rarr;{' '}
                    {c.requested_logout_time ?? '—'}
                  </strong>
                  <p className="bgg-muted-text">Reason: {c.reason}</p>
                  <p className="bgg-table-sub">Reviewer: {c.approver_name}</p>
                </div>
                <AttendanceStatusBadge status={c.status} />
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
