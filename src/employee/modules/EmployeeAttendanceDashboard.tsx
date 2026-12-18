import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { AttendanceCalendar } from '../attendance/AttendanceCalendar';
import { AttendanceCorrectionRequests } from '../attendance/AttendanceCorrectionRequests';
import { AttendanceHeader, type AttendanceRangeFilter } from '../attendance/AttendanceHeader';
import { AttendanceHistoryTable } from '../attendance/AttendanceHistoryTable';
import { AttendanceInsights } from '../attendance/AttendanceInsights';
import { AttendanceSummaryCards } from '../attendance/AttendanceSummaryCards';
import { TodayAttendanceStatus } from '../attendance/TodayAttendanceStatus';
import {
  buildMonthlyAttendanceModel,
  type AttendanceCorrectionItem,
  type AttendanceRecordItem,
  type CalendarDayInfo,
} from '../attendance/attendanceTypes';
import { employeeApi } from '../services/employeeApi';

interface EmployeeAttendanceDashboardProps {
  joiningDate?: string;
  onBackToDashboard: () => void;
  onChanged?: () => void;
}

function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

export const EmployeeAttendanceDashboard: React.FC<EmployeeAttendanceDashboardProps> = ({
  joiningDate,
  onBackToDashboard,
  onChanged,
}) => {
  const todayIso = new Date().toISOString().slice(0, 10);
  const [selectedMonth, setSelectedMonth] = useState<string>(todayIso.slice(0, 7));
  const [rangeFilter, setRangeFilter] = useState<AttendanceRangeFilter>('monthly');
  const [dateSearch, setDateSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [selectedDay, setSelectedDay] = useState<CalendarDayInfo | null>(null);

  const [records, setRecords] = useState<AttendanceRecordItem[]>([]);
  const [corrections, setCorrections] = useState<AttendanceCorrectionItem[]>([]);
  const [missingLogoutDates, setMissingLogoutDates] = useState<string[]>([]);
  const [leaves, setLeaves] = useState<any[]>([]);
  const [holidays, setHolidays] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadAttendanceData = async () => {
    setLoading(true);
    try {
      const [attRes, leavesRes] = await Promise.allSettled([
        employeeApi.getAttendance('all'),
        employeeApi.getLeaves(),
      ]);

      if (attRes.status === 'fulfilled') {
        setRecords((attRes.value?.records ?? []) as AttendanceRecordItem[]);
        setCorrections((attRes.value?.corrections ?? []) as AttendanceCorrectionItem[]);
        setMissingLogoutDates((attRes.value?.missingLogoutDates ?? []) as string[]);
      } else {
        setFeedback({ type: 'err', text: (attRes.reason as Error)?.message ?? 'Failed to load attendance records.' });
      }

      if (leavesRes.status === 'fulfilled' && leavesRes.value) {
        setLeaves(Array.isArray(leavesRes.value.applications) ? leavesRes.value.applications : []);
        setHolidays(Array.isArray(leavesRes.value.holidays) ? leavesRes.value.holidays : []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAttendanceData();
  }, []);

  const monthLabel = formatMonthLabel(selectedMonth);

  const monthModel = useMemo(
    () =>
      buildMonthlyAttendanceModel({
        monthKey: selectedMonth,
        todayIso,
        records,
        leaves,
        holidays,
        joiningDate,
      }),
    [selectedMonth, todayIso, records, leaves, holidays, joiningDate],
  );

  const monthRecords = useMemo(
    () => records.filter((r) => String(r.attendance_date).startsWith(selectedMonth)),
    [records, selectedMonth],
  );

  const todayRecord = useMemo(
    () => records.find((r) => r.attendance_date === todayIso) ?? null,
    [records, todayIso],
  );

  const todayCalInfo = useMemo(
    () => monthModel.days.find((d) => d.iso === todayIso) ?? null,
    [monthModel.days, todayIso],
  );

  const filteredHistoryRecords = useMemo(() => {
    const weeklyCutoff = (() => {
      const d = new Date(`${todayIso}T00:00:00Z`);
      d.setUTCDate(d.getUTCDate() - 7);
      return d.toISOString().slice(0, 10);
    })();

    return records.filter((r) => {
      if (rangeFilter === 'daily' && r.attendance_date !== todayIso) return false;
      if (rangeFilter === 'weekly' && r.attendance_date < weeklyCutoff) return false;
      if (rangeFilter === 'monthly' && !String(r.attendance_date).startsWith(selectedMonth)) {
        return false;
      }

      const q = dateSearch.trim().toLowerCase();
      if (q && !String(r.attendance_date).toLowerCase().includes(q)) {
        return false;
      }

      if (statusFilter === 'present') return !r.missing_checkout && !r.is_late;
      if (statusFilter === 'late') return Boolean(r.is_late);
      if (statusFilter === 'missing') return Boolean(r.missing_checkout);
      if (statusFilter === 'early') return Boolean(r.is_early_departure);
      if (statusFilter === 'wfh') {
        return r.login_location === 'Remote' || r.login_location === 'Hybrid';
      }
      return true;
    });
  }, [records, rangeFilter, todayIso, selectedMonth, dateSearch, statusFilter]);

  return (
    <div className="bgg-module-stack bgg-att-dashboard">
      <AttendanceHeader
        selectedMonth={selectedMonth}
        onMonthChange={(nextMonth) => {
          setSelectedMonth(nextMonth);
          setSelectedDay(null);
          setPage(1);
        }}
        rangeFilter={rangeFilter}
        onRangeChange={(nextRange) => {
          setRangeFilter(nextRange);
          setPage(1);
        }}
        onBackToDashboard={onBackToDashboard}
      />

      {feedback && (
        <div className={`bgg-banner ${feedback.type === 'ok' ? 'is-success' : 'is-error'}`} role="alert">
          {feedback.type === 'ok' ? <CheckCircle2 size={17} /> : <AlertCircle size={17} />}
          <span>{feedback.text}</span>
        </div>
      )}

      <AttendanceSummaryCards
        presentDays={monthModel.summary.presentDays}
        absentDays={monthModel.summary.absentDays}
        lateArrivals={monthModel.summary.lateArrivals}
        leaveDays={monthModel.summary.leaveDays}
        attendancePct={monthModel.summary.attendancePct}
        monthLabel={monthLabel}
      />

      <div className="bgg-att-main-grid">
        <AttendanceCalendar
          monthLabel={monthLabel}
          firstWeekday={monthModel.firstWeekday}
          days={monthModel.days}
          todayIso={todayIso}
          selectedDay={selectedDay}
          onSelectDay={setSelectedDay}
        />

        <div className="bgg-att-side-stack">
          <TodayAttendanceStatus
            todayIso={todayIso}
            todayRecord={todayRecord}
            todayLeaveCategory={todayCalInfo?.leaveCategory ?? null}
            todayHolidayTitle={todayCalInfo?.holidayTitle ?? null}
          />

          <AttendanceInsights
            monthLabel={monthLabel}
            presentDays={monthModel.summary.presentDays}
            absentDays={monthModel.summary.absentDays}
            leaveDays={monthModel.summary.leaveDays}
            lateArrivals={monthModel.summary.lateArrivals}
            attendancePct={monthModel.summary.attendancePct}
            missingLogoutDates={missingLogoutDates}
            monthRecords={monthRecords}
          />
        </div>
      </div>

      <AttendanceHistoryTable
        records={filteredHistoryRecords}
        loading={loading}
        dateSearch={dateSearch}
        onDateSearchChange={(val) => {
          setDateSearch(val);
          setPage(1);
        }}
        statusFilter={statusFilter}
        onStatusFilterChange={(val) => {
          setStatusFilter(val);
          setPage(1);
        }}
        rangeFilter={rangeFilter}
        onRangeFilterChange={(nextRange) => {
          setRangeFilter(nextRange);
          setPage(1);
        }}
        page={page}
        pageSize={7}
        onPageChange={setPage}
      />

      <AttendanceCorrectionRequests
        todayIso={todayIso}
        corrections={corrections}
        onSubmitted={(msg) => {
          setFeedback({ type: 'ok', text: msg });
          void loadAttendanceData();
          onChanged?.();
        }}
      />
    </div>
  );
};
