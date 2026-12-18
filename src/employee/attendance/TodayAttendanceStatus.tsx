import React from 'react';
import { Calendar, Clock, MapPin, ShieldCheck } from 'lucide-react';
import { AttendanceStatusBadge } from './AttendanceStatusBadge';
import { formatCheckTime, formatDurationMins, type AttendanceRecordItem } from './attendanceTypes';

interface TodayAttendanceStatusProps {
  todayIso: string;
  todayRecord: AttendanceRecordItem | null;
  todayLeaveCategory: string | null;
  todayHolidayTitle: string | null;
}

export const TodayAttendanceStatus: React.FC<TodayAttendanceStatusProps> = ({
  todayIso,
  todayRecord,
  todayLeaveCategory,
  todayHolidayTitle,
}) => {
  const statusLabel = todayRecord
    ? todayRecord.status
    : todayLeaveCategory
      ? `On Leave (${todayLeaveCategory})`
      : todayHolidayTitle
        ? `Holiday (${todayHolidayTitle})`
        : 'Not Marked';

  const checkIn = todayRecord
    ? formatCheckTime(
        todayRecord.login_server_submitted_at,
        todayRecord.reported_login_time,
        todayRecord.login_remarks,
      )
    : '—';

  const checkOut = todayRecord
    ? todayRecord.reported_logout_time
      ? formatCheckTime(
          todayRecord.logout_server_submitted_at,
          todayRecord.reported_logout_time,
          todayRecord.logout_remarks,
        )
      : 'Session Open'
    : '—';

  const verificationLabel = todayRecord?.login_server_submitted_at
    ? `Verified (${todayRecord.login_server_submitted_at.slice(11, 19)} UTC)`
    : 'Awaiting Check-in Record';

  return (
    <section className="bgg-card bgg-att-today-card" aria-label="Today's Attendance Status">
      <div className="bgg-card-header">
        <div className="bgg-inline-icon-text">
          <Clock size={18} className="bgg-text-primary" aria-hidden="true" />
          <div>
            <h3>Today&apos;s Attendance Status</h3>
            <p className="bgg-muted-text">Read-only presence record for {todayIso}</p>
          </div>
        </div>
        <AttendanceStatusBadge
          status={statusLabel}
          isLate={Boolean(todayRecord?.is_late)}
          missingCheckout={Boolean(todayRecord?.missing_checkout)}
        />
      </div>

      <div className="bgg-att-today-grid">
        <div className="bgg-att-today-field">
          <span className="bgg-att-field-label">
            <Calendar size={13} aria-hidden="true" />
            Attendance Date
          </span>
          <strong>{todayIso}</strong>
        </div>

        <div className="bgg-att-today-field">
          <span className="bgg-att-field-label">Recorded Check-in</span>
          <strong>{checkIn}</strong>
        </div>

        <div className="bgg-att-today-field">
          <span className="bgg-att-field-label">Recorded Check-out</span>
          <strong>{checkOut}</strong>
        </div>

        <div className="bgg-att-today-field">
          <span className="bgg-att-field-label">
            <MapPin size={13} aria-hidden="true" />
            Location
          </span>
          <strong>{todayRecord?.login_location || '—'}</strong>
        </div>

        <div className="bgg-att-today-field">
          <span className="bgg-att-field-label">
            <ShieldCheck size={13} aria-hidden="true" />
            Verification Status
          </span>
          <strong>{verificationLabel}</strong>
        </div>

        <div className="bgg-att-today-field">
          <span className="bgg-att-field-label">Recorded Duration</span>
          <strong>
            {todayRecord ? formatDurationMins(todayRecord.total_work_minutes) : '—'}
          </strong>
        </div>
      </div>

      <div className="bgg-att-readonly-note">
        Presence records update automatically from your Working Hours session.
      </div>
    </section>
  );
};
