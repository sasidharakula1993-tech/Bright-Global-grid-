import React from 'react';
import { Calendar, X } from 'lucide-react';
import { AttendanceStatusBadge } from './AttendanceStatusBadge';
import {
  formatCheckTime,
  formatDurationMins,
  type CalendarDayInfo,
  type CalendarDayKind,
} from './attendanceTypes';

interface AttendanceCalendarProps {
  monthLabel: string;
  firstWeekday: number;
  days: CalendarDayInfo[];
  todayIso: string;
  selectedDay: CalendarDayInfo | null;
  onSelectDay: (day: CalendarDayInfo | null) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const LEGEND: Array<{ kind: CalendarDayKind; cls: string }> = [
  { kind: 'Present', cls: 'is-present' },
  { kind: 'Absent', cls: 'is-absent' },
  { kind: 'Late', cls: 'is-late' },
  { kind: 'Leave', cls: 'is-leave' },
  { kind: 'Holiday', cls: 'is-holiday' },
  { kind: 'Weekly Off', cls: 'is-off' },
];

function dayKindClass(kind: CalendarDayKind): string {
  switch (kind) {
    case 'Present':
      return 'is-present';
    case 'Absent':
    case 'Missing Checkout':
      return 'is-absent';
    case 'Late':
      return 'is-late';
    case 'Leave':
      return 'is-leave';
    case 'Holiday':
      return 'is-holiday';
    case 'Weekly Off':
      return 'is-off';
    default:
      return 'is-upcoming';
  }
}

export const AttendanceCalendar: React.FC<AttendanceCalendarProps> = ({
  monthLabel,
  firstWeekday,
  days,
  todayIso,
  selectedDay,
  onSelectDay,
}) => {
  const blanks = Array.from({ length: firstWeekday }, (_, i) => i);

  return (
    <section className="bgg-card bgg-att-calendar-card" aria-label="Monthly Attendance Calendar">
      <div className="bgg-card-header">
        <div className="bgg-inline-icon-text">
          <Calendar size={18} className="bgg-text-primary" aria-hidden="true" />
          <div>
            <h3>Attendance Calendar — {monthLabel}</h3>
            <p className="bgg-muted-text">Click any date to inspect recorded attendance details.</p>
          </div>
        </div>
      </div>

      <div className="bgg-att-legend" aria-label="Calendar Status Legend">
        {LEGEND.map((item) => (
          <span key={item.kind} className="bgg-att-legend-item">
            <span className={`bgg-att-dot ${item.cls}`} aria-hidden="true" />
            <span>{item.kind}</span>
          </span>
        ))}
      </div>

      <div className="bgg-att-weekdays">
        {WEEKDAYS.map((w) => (
          <div key={w} className="bgg-att-weekday">
            {w}
          </div>
        ))}
      </div>

      <div className="bgg-att-cal-month-grid">
        {blanks.map((b) => (
          <div key={`blank-${b}`} className="bgg-att-cal-blank" aria-hidden="true" />
        ))}
        {days.map((day) => {
          const isSelected = selectedDay?.iso === day.iso;
          const isToday = day.iso === todayIso;
          return (
            <button
              key={day.iso}
              type="button"
              onClick={() => onSelectDay(isSelected ? null : day)}
              className={`bgg-att-day-cell ${dayKindClass(day.kind)} ${isSelected ? 'is-selected' : ''} ${isToday ? 'is-today' : ''}`}
              aria-label={`${day.iso}: ${day.kind}`}
            >
              <div className="bgg-att-day-top">
                <span className="bgg-att-day-num">{day.dayNum}</span>
                {day.kind !== 'Upcoming' && (
                  <span className={`bgg-att-dot ${dayKindClass(day.kind)}`} aria-hidden="true" />
                )}
              </div>
              <div className="bgg-att-day-label">
                {day.record
                  ? formatCheckTime(
                      day.record.login_server_submitted_at,
                      day.record.reported_login_time,
                      day.record.login_remarks,
                    )
                  : day.kind === 'Upcoming'
                    ? '—'
                    : day.kind === 'Weekly Off'
                      ? 'Off'
                      : day.kind}
              </div>
            </button>
          );
        })}
      </div>

      {selectedDay && (
        <div className="bgg-att-day-detail" role="region" aria-label={`Details for ${selectedDay.iso}`}>
          <div className="bgg-card-header">
            <div className="bgg-inline-actions">
              <strong>{selectedDay.iso}</strong>
              <AttendanceStatusBadge
                status={selectedDay.kind}
                isLate={Boolean(selectedDay.record?.is_late)}
                missingCheckout={Boolean(selectedDay.record?.missing_checkout)}
              />
            </div>
            <button
              type="button"
              className="bgg-icon-btn"
              onClick={() => onSelectDay(null)}
              aria-label="Close date details"
            >
              <X size={15} />
            </button>
          </div>

          {selectedDay.record ? (
            <div className="bgg-att-detail-kv">
              <div>
                <span>Check-in</span>
                <strong>
                  {formatCheckTime(
                    selectedDay.record.login_server_submitted_at,
                    selectedDay.record.reported_login_time,
                    selectedDay.record.login_remarks,
                  )}
                </strong>
              </div>
              <div>
                <span>Check-out</span>
                <strong>
                  {selectedDay.record.reported_logout_time
                    ? formatCheckTime(
                        selectedDay.record.logout_server_submitted_at,
                        selectedDay.record.reported_logout_time,
                        selectedDay.record.logout_remarks,
                      )
                    : selectedDay.record.missing_checkout
                      ? 'Missing Checkout'
                      : 'Active / Pending'}
                </strong>
              </div>
              <div>
                <span>Work Duration</span>
                <strong>{formatDurationMins(selectedDay.record.total_work_minutes)}</strong>
              </div>
              <div>
                <span>Location</span>
                <strong>{selectedDay.record.login_location || '—'}</strong>
              </div>
            </div>
          ) : selectedDay.leaveCategory ? (
            <p className="bgg-muted-text">Approved leave: {selectedDay.leaveCategory}</p>
          ) : selectedDay.holidayTitle ? (
            <p className="bgg-muted-text">Company holiday: {selectedDay.holidayTitle}</p>
          ) : (
            <p className="bgg-muted-text">No attendance record recorded for this date ({selectedDay.kind}).</p>
          )}
        </div>
      )}
    </section>
  );
};
