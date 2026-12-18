import React from 'react';
import { CalendarCheck2, CalendarOff, ClockAlert, Percent, UserCheck } from 'lucide-react';

interface AttendanceSummaryCardsProps {
  presentDays: number;
  absentDays: number;
  lateArrivals: number;
  leaveDays: number;
  attendancePct: number | null;
  monthLabel: string;
}

export const AttendanceSummaryCards: React.FC<AttendanceSummaryCardsProps> = ({
  presentDays,
  absentDays,
  lateArrivals,
  leaveDays,
  attendancePct,
  monthLabel,
}) => {
  const cards = [
    {
      label: 'Present Days',
      value: String(presentDays),
      sub: `Logged in ${monthLabel}`,
      icon: UserCheck,
      tone: 'green',
    },
    {
      label: 'Absent Days',
      value: String(absentDays),
      sub: 'Unmarked past workdays',
      icon: CalendarOff,
      tone: 'red',
    },
    {
      label: 'Late Arrivals',
      value: String(lateArrivals),
      sub: 'After shift grace window',
      icon: ClockAlert,
      tone: 'orange',
    },
    {
      label: 'Leave Days',
      value: String(leaveDays),
      sub: 'Approved leaves in month',
      icon: CalendarCheck2,
      tone: 'blue',
    },
    {
      label: 'Attendance Percentage',
      value: attendancePct !== null ? `${attendancePct}%` : '—',
      sub: 'Present vs elapsed workdays',
      icon: Percent,
      tone: 'accent',
    },
  ];

  return (
    <section className="bgg-att-summary-grid" aria-label="Monthly Attendance Summary">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div key={card.label} className="bgg-att-kpi-card">
            <div className="bgg-att-kpi-top">
              <span className="bgg-att-kpi-label">{card.label}</span>
              <span className={`bgg-att-kpi-icon is-${card.tone}`} aria-hidden="true">
                <Icon size={16} />
              </span>
            </div>
            <div className="bgg-att-kpi-value">{card.value}</div>
            <div className="bgg-att-kpi-sub">{card.sub}</div>
          </div>
        );
      })}
    </section>
  );
};
