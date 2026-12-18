export type CalendarDayKind =
  | 'Present'
  | 'Absent'
  | 'Late'
  | 'Leave'
  | 'Holiday'
  | 'Weekly Off'
  | 'Missing Checkout'
  | 'Upcoming';

export interface AttendanceRecordItem {
  id: string;
  attendance_date: string;
  reported_login_time: string;
  login_location: string;
  login_remarks?: string;
  login_server_submitted_at: string;
  reported_logout_time: string | null;
  eod_work_summary?: string | null;
  logout_remarks?: string | null;
  logout_server_submitted_at?: string | null;
  total_work_minutes: number;
  total_break_minutes: number;
  status: string;
  is_late: number | boolean;
  is_early_departure: number | boolean;
  is_half_day: number | boolean;
  overtime_minutes: number;
  is_holiday_work: number | boolean;
  missing_checkout?: boolean;
  activeSession?: boolean;
}

export interface AttendanceCorrectionItem {
  id: string;
  attendance_id?: string | null;
  attendance_date: string;
  requested_login_time: string | null;
  requested_logout_time: string | null;
  original_login_time?: string | null;
  original_logout_time?: string | null;
  reason: string;
  status: string;
  approver_name: string;
  reviewed_at?: string | null;
  created_at?: string;
}

export interface CalendarDayInfo {
  iso: string;
  dayNum: number;
  kind: CalendarDayKind;
  record: AttendanceRecordItem | null;
  leaveCategory: string | null;
  holidayTitle: string | null;
}

export function formatDurationMins(mins: number): string {
  const safe = Math.max(0, Math.round(mins));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

export function formatCheckTime(
  serverIso: string | null | undefined,
  reportedHhmm: string | null | undefined,
  remarks?: string | null,
): string {
  const isOneClick = Boolean(
    remarks && (remarks.includes('One-click Start Work') || remarks.includes('One-click End Work')),
  );
  if (isOneClick && serverIso) {
    const parsed = new Date(serverIso);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
  }
  return reportedHhmm || '—';
}

export function buildMonthlyAttendanceModel(params: {
  monthKey: string; // YYYY-MM
  todayIso: string;
  records: AttendanceRecordItem[];
  leaves: Array<{ start_date: string; end_date: string; status: string; category: string }>;
  holidays: Array<{ startDatetime?: string; start_datetime?: string; title?: string }>;
  joiningDate?: string;
}) {
  const { monthKey, todayIso, records, leaves, holidays, joiningDate } = params;
  const [yrStr, moStr] = monthKey.split('-');
  const year = Number(yrStr) || Number(todayIso.slice(0, 4));
  const monthIndex = (Number(moStr) || 1) - 1;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const firstWeekday = new Date(year, monthIndex, 1).getDay(); // 0=Sun..6=Sat

  const recordByDate = new Map<string, AttendanceRecordItem>();
  for (const r of records) {
    if (r.attendance_date) {
      recordByDate.set(r.attendance_date, r);
    }
  }

  const holidayByDate = new Map<string, string>();
  for (const h of holidays) {
    const dt = String(h.startDatetime ?? h.start_datetime ?? '').slice(0, 10);
    if (dt) holidayByDate.set(dt, String(h.title ?? 'Company Holiday'));
  }

  const approvedLeaves = leaves.filter((l) => String(l.status).toLowerCase() === 'approved');

  const days: CalendarDayInfo[] = [];
  let presentDays = 0;
  let absentDays = 0;
  let lateArrivals = 0;
  let leaveDays = 0;
  let holidayDays = 0;
  let missingCheckoutCount = 0;
  let workingDaysElapsed = 0;

  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const dow = new Date(year, monthIndex, d).getDay();
    const isWeekend = dow === 0 || dow === 6;
    const rec = recordByDate.get(iso) ?? null;
    const holidayTitle = holidayByDate.get(iso) ?? null;
    const matchedLeave = approvedLeaves.find((l) => l.start_date <= iso && iso <= l.end_date) ?? null;

    let kind: CalendarDayKind;
    if (rec) {
      presentDays += 1;
      workingDaysElapsed += 1;
      if (Boolean(rec.is_late)) lateArrivals += 1;
      if (Boolean(rec.missing_checkout)) {
        missingCheckoutCount += 1;
        kind = 'Missing Checkout';
      } else if (Boolean(rec.is_late)) {
        kind = 'Late';
      } else {
        kind = 'Present';
      }
    } else if (matchedLeave) {
      leaveDays += 1;
      kind = 'Leave';
    } else if (holidayTitle) {
      holidayDays += 1;
      kind = 'Holiday';
    } else if (isWeekend) {
      kind = 'Weekly Off';
    } else if (joiningDate && iso < joiningDate) {
      kind = 'Upcoming';
    } else if (iso < todayIso) {
      absentDays += 1;
      workingDaysElapsed += 1;
      kind = 'Absent';
    } else {
      kind = 'Upcoming';
    }

    days.push({
      iso,
      dayNum: d,
      kind,
      record: rec,
      leaveCategory: matchedLeave ? matchedLeave.category : null,
      holidayTitle,
    });
  }

  const attendancePct =
    workingDaysElapsed > 0 ? Math.round((presentDays / workingDaysElapsed) * 100) : null;

  return {
    year,
    monthIndex,
    firstWeekday,
    days,
    summary: {
      presentDays,
      absentDays,
      lateArrivals,
      leaveDays,
      holidayDays,
      missingCheckoutCount,
      workingDaysElapsed,
      attendancePct,
    },
  };
}
