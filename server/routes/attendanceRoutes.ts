import { Router } from 'express';
import type { AppDatabase } from '../db/database';
import { createAuthMiddleware, writeAuditLog } from '../middleware/auth';
import { nowIso } from '../utils/crypto';

function parseTimeToMinutes(hhmm: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm.trim());
  if (!match) {
    return null;
  }
  return Number(match[1]) * 60 + Number(match[2]);
}

function calculateWorkMinutes(
  loginTime: string,
  logoutTime: string,
  breakMinutes: number,
  isNightShift: boolean,
): number | null {
  const start = parseTimeToMinutes(loginTime);
  const end = parseTimeToMinutes(logoutTime);
  if (start === null || end === null) {
    return null;
  }

  let span = end - start;
  if (span < 0 && isNightShift) {
    span += 24 * 60;
  }
  if (span <= 0) {
    return null;
  }
  return Math.max(0, span - breakMinutes);
}

export function createAttendanceRoutes(db: AppDatabase): Router {
  const router = Router();
  const { requireEmployee } = createAuthMiddleware(db);

  router.use(requireEmployee);

  router.get('/', (req, res) => {
    const auth = req.auth!;
    const empId = auth.employeeId!;
    const view = String(req.query.view ?? 'all');

    let dateFilter = '';
    const params: (string | number)[] = [empId];
    const today = new Date().toISOString().slice(0, 10);

    if (view === 'daily') {
      dateFilter = 'AND attendance_date = ?';
      params.push(today);
    } else if (view === 'weekly') {
      const d = new Date();
      d.setDate(d.getDate() - 7);
      dateFilter = 'AND attendance_date >= ?';
      params.push(d.toISOString().slice(0, 10));
    } else if (view === 'monthly') {
      dateFilter = 'AND attendance_date LIKE ?';
      params.push(`${today.slice(0, 7)}%`);
    }

    const records = db.queryAll<Record<string, unknown>>(
      `SELECT * FROM attendance_records
       WHERE employee_id = ? ${dateFilter}
       ORDER BY attendance_date DESC LIMIT 90`,
      params,
    );

    const breaks = db.queryAll<Record<string, unknown>>(
      `SELECT * FROM attendance_breaks
       WHERE employee_id = ?
       ORDER BY server_created_at DESC LIMIT 40`,
      [empId],
    );

    const corrections = db.queryAll<Record<string, unknown>>(
      `SELECT * FROM attendance_corrections
       WHERE employee_id = ?
       ORDER BY created_at DESC LIMIT 30`,
      [empId],
    );

    const auditLogs = db.queryAll<Record<string, unknown>>(
      `SELECT * FROM attendance_audit_logs
       WHERE employee_id = ?
       ORDER BY created_at DESC LIMIT 40`,
      [empId],
    );

    const activeShift = db.queryOne<Record<string, unknown>>(
      `SELECT s.*, es.effective_from
       FROM employee_shifts es
       JOIN shifts s ON s.id = es.shift_id
       WHERE es.employee_id = ? AND es.is_active = 1
       ORDER BY es.id DESC LIMIT 1`,
      [empId],
    );

    res.json({
      records,
      breaks,
      corrections,
      auditLogs,
      activeShift,
    });
  });

  router.post('/login', (req, res) => {
    const auth = req.auth!;
    const empId = auth.employeeId!;
    const attendanceDate = String(req.body?.attendanceDate ?? '').trim();
    const reportedLoginTime = String(req.body?.manualLoginTime ?? '').trim();
    const workLocation = String(req.body?.workLocation ?? '').trim();
    const remarks = String(req.body?.remarks ?? '').trim();

    if (!/^\d{4}-\d{2}-\d{2}$/.test(attendanceDate)) {
      res.status(400).json({ message: 'Valid attendance date (YYYY-MM-DD) is required.' });
      return;
    }

    const loginMins = parseTimeToMinutes(reportedLoginTime);
    if (loginMins === null) {
      res.status(400).json({ message: 'Valid manual login time (HH:MM) is required.' });
      return;
    }

    if (!['Office', 'Remote', 'Hybrid', 'Other'].includes(workLocation)) {
      res.status(400).json({ message: 'Work location must be Office, Remote, Hybrid, or Other.' });
      return;
    }

    const existing = db.queryOne<{ id: number }>(
      'SELECT id FROM attendance_records WHERE employee_id = ? AND attendance_date = ?',
      [empId, attendanceDate],
    );
    if (existing) {
      res.status(409).json({
        message: `An employee-reported login entry already exists for ${attendanceDate}. Submit a controlled attendance correction request if an adjustment is needed.`,
      });
      return;
    }

    const activeShift = db.queryOne<{ start_time: string; grace_minutes: number }>(
      `SELECT s.start_time, s.grace_minutes
       FROM employee_shifts es JOIN shifts s ON s.id = es.shift_id
       WHERE es.employee_id = ? AND es.is_active = 1 LIMIT 1`,
      [empId],
    );
    const shiftStartMins = parseTimeToMinutes(activeShift?.start_time ?? '09:00') ?? 540;
    const grace = Number(activeShift?.grace_minutes ?? 15);
    const isLate = loginMins > shiftStartMins + grace ? 1 : 0;

    const holiday = db.queryOne<{ id: number }>(
      `SELECT id FROM calendar_events WHERE is_company_wide = 1 AND event_type = 'Company Holiday' AND substr(start_datetime, 1, 10) = ?`,
      [attendanceDate],
    );

    const serverSubmittedAt = nowIso();
    const result = db.run(
      `INSERT INTO attendance_records (
        employee_id, attendance_date, reported_login_time, login_location, login_remarks,
        login_server_submitted_at, status, is_late, is_holiday_work, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'Checked In (Employee-Reported)', ?, ?, ?, ?)`,
      [
        empId,
        attendanceDate,
        reportedLoginTime,
        workLocation,
        remarks,
        serverSubmittedAt,
        isLate,
        holiday ? 1 : 0,
        serverSubmittedAt,
        serverSubmittedAt,
      ],
    );

    const saved = db.queryOne<Record<string, unknown>>(
      'SELECT * FROM attendance_records WHERE id = ?',
      [result.lastInsertRowid],
    );

    db.run(
      `INSERT INTO attendance_audit_logs (attendance_id, employee_id, action, previous_data_json, new_data_json, actor_user_id, created_at)
       VALUES (?, ?, 'MANUAL_LOGIN_SUBMITTED', '{}', ?, ?, ?)`,
      [result.lastInsertRowid, empId, JSON.stringify(saved), auth.userId, serverSubmittedAt],
    );

    writeAuditLog(db, {
      userId: auth.userId,
      employeeId: empId,
      action: 'ATTENDANCE_MANUAL_LOGIN',
      entityType: 'attendance',
      entityId: result.lastInsertRowid,
      details: { attendanceDate, reportedLoginTime, serverSubmittedAt, workLocation },
      ipAddress: req.ip,
    });

    res.status(201).json({
      record: saved,
      message: 'Employee-reported login time saved with separate server submission timestamp.',
    });
  });

  router.post('/logout', (req, res) => {
    const auth = req.auth!;
    const empId = auth.employeeId!;
    const attendanceDate = String(req.body?.attendanceDate ?? '').trim();
    const reportedLogoutTime = String(req.body?.manualLogoutTime ?? '').trim();
    const eodSummary = String(req.body?.eodSummary ?? '').trim();
    const remarks = String(req.body?.remarks ?? '').trim();

    if (!/^\d{4}-\d{2}-\d{2}$/.test(attendanceDate)) {
      res.status(400).json({ message: 'Valid attendance date (YYYY-MM-DD) is required.' });
      return;
    }

    if (parseTimeToMinutes(reportedLogoutTime) === null) {
      res.status(400).json({ message: 'Valid manual logout time (HH:MM) is required.' });
      return;
    }

    if (!eodSummary) {
      res.status(400).json({ message: 'End-of-Day Work Summary is required.' });
      return;
    }

    const record = db.queryOne<{
      id: number;
      reported_login_time: string;
      reported_logout_time: string | null;
      total_break_minutes: number;
      is_late: number;
    }>(
      'SELECT * FROM attendance_records WHERE employee_id = ? AND attendance_date = ?',
      [empId, attendanceDate],
    );

    if (!record) {
      res.status(404).json({
        message: `No login record found for ${attendanceDate}. Please submit your manual login time first.`,
      });
      return;
    }

    if (record.reported_logout_time) {
      res.status(409).json({
        message: `Manual logout time was already recorded for ${attendanceDate}. Use an attendance correction request to modify it.`,
      });
      return;
    }

    const activeShift = db.queryOne<{ end_time: string; is_night_shift: number }>(
      `SELECT s.end_time, s.is_night_shift
       FROM employee_shifts es JOIN shifts s ON s.id = es.shift_id
       WHERE es.employee_id = ? AND es.is_active = 1 LIMIT 1`,
      [empId],
    );
    const isNightShift = Boolean(activeShift?.is_night_shift);

    const breakSumRow = db.queryOne<{ total: number }>(
      'SELECT COALESCE(SUM(duration_minutes), 0) AS total FROM attendance_breaks WHERE attendance_id = ? AND employee_id = ?',
      [record.id, empId],
    );
    const breakMinutes = Number(breakSumRow?.total ?? record.total_break_minutes ?? 0);

    const netWorkMinutes = calculateWorkMinutes(
      record.reported_login_time,
      reportedLogoutTime,
      breakMinutes,
      isNightShift,
    );

    if (netWorkMinutes === null) {
      res.status(400).json({
        message: `Invalid logout time (${reportedLogoutTime}): logout time must be later than reported login time (${record.reported_login_time}).`,
      });
      return;
    }

    const shiftEndMins = parseTimeToMinutes(activeShift?.end_time ?? '18:00') ?? 1080;
    const logoutMins = parseTimeToMinutes(reportedLogoutTime)!;
    const isEarlyDeparture = !isNightShift && logoutMins < shiftEndMins - 15 ? 1 : 0;
    const isHalfDay = netWorkMinutes < 270 ? 1 : 0;
    const overtimeMinutes = Math.max(0, netWorkMinutes - 480);
    const finalStatus = isHalfDay ? 'Half-Day (Employee-Reported)' : 'Present (Employee-Reported)';

    const serverSubmittedAt = nowIso();
    const prevSnapshot = JSON.stringify(record);

    db.run(
      `UPDATE attendance_records
       SET reported_logout_time = ?,
           eod_work_summary = ?,
           logout_remarks = ?,
           logout_server_submitted_at = ?,
           total_work_minutes = ?,
           total_break_minutes = ?,
           status = ?,
           is_early_departure = ?,
           is_half_day = ?,
           overtime_minutes = ?,
           updated_at = ?
       WHERE id = ? AND employee_id = ?`,
      [
        reportedLogoutTime,
        eodSummary,
        remarks,
        serverSubmittedAt,
        netWorkMinutes,
        breakMinutes,
        finalStatus,
        isEarlyDeparture,
        isHalfDay,
        overtimeMinutes,
        serverSubmittedAt,
        record.id,
        empId,
      ],
    );

    const updated = db.queryOne<Record<string, unknown>>(
      'SELECT * FROM attendance_records WHERE id = ?',
      [record.id],
    );

    db.run(
      `INSERT INTO attendance_audit_logs (attendance_id, employee_id, action, previous_data_json, new_data_json, actor_user_id, created_at)
       VALUES (?, ?, 'MANUAL_LOGOUT_SUBMITTED', ?, ?, ?, ?)`,
      [record.id, empId, prevSnapshot, JSON.stringify(updated), auth.userId, serverSubmittedAt],
    );

    res.json({
      record: updated,
      message: 'Employee-reported logout time linked and daily working duration calculated.',
    });
  });

  router.post('/breaks/start', (req, res) => {
    const auth = req.auth!;
    const empId = auth.employeeId!;
    const attendanceDate = String(req.body?.attendanceDate ?? new Date().toISOString().slice(0, 10));
    const breakStart = String(req.body?.breakStart ?? '').trim();
    const breakType = String(req.body?.breakType ?? 'Standard Break').trim();
    const notes = String(req.body?.notes ?? '').trim();

    if (parseTimeToMinutes(breakStart) === null) {
      res.status(400).json({ message: 'Valid break start time (HH:MM) is required.' });
      return;
    }

    const record = db.queryOne<{ id: number }>(
      'SELECT id FROM attendance_records WHERE employee_id = ? AND attendance_date = ?',
      [empId, attendanceDate],
    );
    if (!record) {
      res.status(400).json({
        message: `Please submit manual login time for ${attendanceDate} before recording breaks.`,
      });
      return;
    }

    const openBreak = db.queryOne<{ id: number }>(
      'SELECT id FROM attendance_breaks WHERE attendance_id = ? AND employee_id = ? AND break_end IS NULL',
      [record.id, empId],
    );
    if (openBreak) {
      res.status(409).json({ message: 'An active break is already open. End it before starting another.' });
      return;
    }

    const result = db.run(
      `INSERT INTO attendance_breaks (attendance_id, employee_id, break_start, break_type, notes, server_created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [record.id, empId, breakStart, breakType, notes, nowIso()],
    );

    const created = db.queryOne<Record<string, unknown>>(
      'SELECT * FROM attendance_breaks WHERE id = ?',
      [result.lastInsertRowid],
    );
    res.status(201).json({ breakRecord: created });
  });

  router.post('/breaks/end', (req, res) => {
    const auth = req.auth!;
    const empId = auth.employeeId!;
    const breakId = Number(req.body?.breakId);
    const breakEnd = String(req.body?.breakEnd ?? '').trim();

    const endMins = parseTimeToMinutes(breakEnd);
    if (!breakId || endMins === null) {
      res.status(400).json({ message: 'Break ID and valid break end time (HH:MM) are required.' });
      return;
    }

    const brk = db.queryOne<{
      id: number;
      attendance_id: number;
      break_start: string;
      break_end: string | null;
    }>('SELECT * FROM attendance_breaks WHERE id = ? AND employee_id = ?', [breakId, empId]);

    if (!brk || brk.break_end) {
      res.status(404).json({ message: 'Open break record not found.' });
      return;
    }

    const startMins = parseTimeToMinutes(brk.break_start)!;
    if (endMins <= startMins) {
      res.status(400).json({ message: 'Break end time must be after break start time.' });
      return;
    }

    const duration = endMins - startMins;
    db.run(
      'UPDATE attendance_breaks SET break_end = ?, duration_minutes = ? WHERE id = ? AND employee_id = ?',
      [breakEnd, duration, brk.id, empId],
    );

    const totalBreakRow = db.queryOne<{ total: number }>(
      'SELECT COALESCE(SUM(duration_minutes), 0) AS total FROM attendance_breaks WHERE attendance_id = ?',
      [brk.attendance_id],
    );
    const totalBreaks = Number(totalBreakRow?.total ?? 0);

    db.run(
      'UPDATE attendance_records SET total_break_minutes = ?, updated_at = ? WHERE id = ? AND employee_id = ?',
      [totalBreaks, nowIso(), brk.attendance_id, empId],
    );

    res.json({
      breakRecord: db.queryOne('SELECT * FROM attendance_breaks WHERE id = ?', [brk.id]),
      totalBreakMinutes: totalBreaks,
    });
  });

  router.post('/corrections', (req, res) => {
    const auth = req.auth!;
    const empId = auth.employeeId!;
    const attendanceDate = String(req.body?.attendanceDate ?? '').trim();
    const requestedLoginTime = req.body?.requestedLoginTime
      ? String(req.body.requestedLoginTime).trim()
      : null;
    const requestedLogoutTime = req.body?.requestedLogoutTime
      ? String(req.body.requestedLogoutTime).trim()
      : null;
    const reason = String(req.body?.reason ?? '').trim();

    if (!/^\d{4}-\d{2}-\d{2}$/.test(attendanceDate) || !reason) {
      res.status(400).json({ message: 'Attendance date and correction reason are required.' });
      return;
    }
    if (!requestedLoginTime && !requestedLogoutTime) {
      res.status(400).json({ message: 'Provide at least one requested login or logout time.' });
      return;
    }
    if (requestedLoginTime && parseTimeToMinutes(requestedLoginTime) === null) {
      res.status(400).json({ message: 'Invalid requested login time format (HH:MM).' });
      return;
    }
    if (requestedLogoutTime && parseTimeToMinutes(requestedLogoutTime) === null) {
      res.status(400).json({ message: 'Invalid requested logout time format (HH:MM).' });
      return;
    }

    const existingRecord = db.queryOne<{ id: number }>(
      'SELECT id FROM attendance_records WHERE employee_id = ? AND attendance_date = ?',
      [empId, attendanceDate],
    );

    const ts = nowIso();
    const result = db.run(
      `INSERT INTO attendance_corrections (
        attendance_id, employee_id, attendance_date, requested_login_time,
        requested_logout_time, reason, status, approver_name, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'Pending', 'Sarah Jenkins (Manager)', ?)`,
      [existingRecord?.id ?? null, empId, attendanceDate, requestedLoginTime, requestedLogoutTime, reason, ts],
    );

    db.run(
      `INSERT INTO attendance_audit_logs (attendance_id, employee_id, action, previous_data_json, new_data_json, actor_user_id, created_at)
       VALUES (?, ?, 'CORRECTION_REQUESTED', '{}', ?, ?, ?)`,
      [
        existingRecord?.id ?? null,
        empId,
        JSON.stringify({ attendanceDate, requestedLoginTime, requestedLogoutTime, reason }),
        auth.userId,
        ts,
      ],
    );

    res.status(201).json({
      correction: db.queryOne('SELECT * FROM attendance_corrections WHERE id = ?', [result.lastInsertRowid]),
      message: 'Attendance correction request submitted for manager/HR approval.',
    });
  });

  router.get('/shifts', (req, res) => {
    const empId = req.auth!.employeeId!;
    const shifts = db.queryAll('SELECT * FROM shifts ORDER BY id ASC');
    const activeShift = db.queryOne(
      `SELECT s.*, es.effective_from
       FROM employee_shifts es JOIN shifts s ON s.id = es.shift_id
       WHERE es.employee_id = ? AND es.is_active = 1 ORDER BY es.id DESC LIMIT 1`,
      [empId],
    );
    const requests = db.queryAll(
      `SELECT scr.*, s1.name AS current_shift_name, s2.name AS requested_shift_name
       FROM shift_change_requests scr
       JOIN shifts s1 ON s1.id = scr.current_shift_id
       JOIN shifts s2 ON s2.id = scr.requested_shift_id
       WHERE scr.employee_id = ? ORDER BY scr.created_at DESC`,
      [empId],
    );
    res.json({ shifts, activeShift, requests });
  });

  router.post('/shifts/request', (req, res) => {
    const auth = req.auth!;
    const empId = auth.employeeId!;
    const requestedShiftId = Number(req.body?.requestedShiftId);
    const effectiveDate = String(req.body?.effectiveDate ?? '').trim();
    const reason = String(req.body?.reason ?? '').trim();

    if (!requestedShiftId || !effectiveDate || !reason) {
      res.status(400).json({ message: 'Requested shift, effective date, and reason are required.' });
      return;
    }

    const activeShift = db.queryOne<{ shift_id: number }>(
      'SELECT shift_id FROM employee_shifts WHERE employee_id = ? AND is_active = 1 ORDER BY id DESC LIMIT 1',
      [empId],
    );
    if (!activeShift) {
      res.status(400).json({ message: 'No active shift assignment found.' });
      return;
    }

    const result = db.run(
      `INSERT INTO shift_change_requests (employee_id, current_shift_id, requested_shift_id, effective_date, reason, status, created_at)
       VALUES (?, ?, ?, ?, ?, 'Pending', ?)`,
      [empId, activeShift.shift_id, requestedShiftId, effectiveDate, reason, nowIso()],
    );

    res.status(201).json({
      request: db.queryOne('SELECT * FROM shift_change_requests WHERE id = ?', [result.lastInsertRowid]),
    });
  });

  router.get('/export', (req, res) => {
    const empId = req.auth!.employeeId!;
    const rows = db.queryAll<{
      attendance_date: string;
      reported_login_time: string;
      login_location: string;
      login_server_submitted_at: string;
      reported_logout_time: string | null;
      logout_server_submitted_at: string | null;
      total_work_minutes: number;
      total_break_minutes: number;
      status: string;
    }>(
      'SELECT * FROM attendance_records WHERE employee_id = ? ORDER BY attendance_date DESC',
      [empId],
    );

    const header =
      'Date,EmployeeReportedLogin,Location,LoginServerTimestamp,EmployeeReportedLogout,LogoutServerTimestamp,WorkMinutes,BreakMinutes,Status';
    const lines = rows.map((r) =>
      [
        r.attendance_date,
        r.reported_login_time,
        r.login_location,
        r.login_server_submitted_at,
        r.reported_logout_time ?? '',
        r.logout_server_submitted_at ?? '',
        r.total_work_minutes,
        r.total_break_minutes,
        `"${String(r.status).replace(/"/g, '""')}"`,
      ].join(','),
    );

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="bright-grid-attendance-report.csv"');
    res.send([header, ...lines].join('\n'));
  });

  return router;
}
