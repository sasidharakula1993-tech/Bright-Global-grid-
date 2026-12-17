import { Router } from 'express';
import type { AppDatabase } from '../db/database';
import { createAuthMiddleware, writeAuditLog } from '../middleware/auth';
import { nowIso } from '../utils/crypto';

export function createLeaveCalendarRoutes(db: AppDatabase): Router {
  const router = Router();
  const { requireEmployee } = createAuthMiddleware(db);

  router.use(requireEmployee);

  router.get('/leaves', (req, res) => {
    const empId = req.auth!.employeeId!;
    const currentYear = new Date().getFullYear();

    const balances = db.queryAll(
      'SELECT * FROM leave_balances WHERE employee_id = ? AND year = ? ORDER BY id ASC',
      [empId, currentYear],
    );
    const policies = db.queryAll('SELECT * FROM leave_policies ORDER BY id ASC');
    const applications = db.queryAll(
      'SELECT * FROM leave_applications WHERE employee_id = ? ORDER BY created_at DESC',
      [empId],
    );
    const holidays = db.queryAll(
      `SELECT id, title, start_datetime, description FROM calendar_events
       WHERE is_company_wide = 1 AND event_type = 'Company Holiday'
       ORDER BY start_datetime ASC`,
    );

    res.json({ balances, policies, applications, holidays });
  });

  router.post('/leaves', (req, res) => {
    const auth = req.auth!;
    const empId = auth.employeeId!;
    const category = String(req.body?.category ?? '').trim();
    const startDate = String(req.body?.startDate ?? '').trim();
    const endDate = String(req.body?.endDate ?? '').trim();
    const isHalfDay = Boolean(req.body?.isHalfDay);
    const reason = String(req.body?.reason ?? '').trim();
    const remarks = String(req.body?.remarks ?? '').trim();
    const attachmentName = String(req.body?.attachmentName ?? '').trim();
    const isExtension = Boolean(req.body?.isExtension);
    const parentLeaveId = req.body?.parentLeaveId ? Number(req.body.parentLeaveId) : null;

    if (!category || !/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) || !reason) {
      res.status(400).json({ message: 'Leave category, valid start/end dates, and reason are required.' });
      return;
    }

    const start = new Date(`${startDate}T00:00:00Z`);
    const end = new Date(`${endDate}T00:00:00Z`);
    if (end.getTime() < start.getTime()) {
      res.status(400).json({ message: 'End date cannot be earlier than start date.' });
      return;
    }

    const daysDiff = Math.floor((end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000)) + 1;
    const totalDays = isHalfDay ? 0.5 : daysDiff;

    const currentYear = new Date().getFullYear();
    const balance = db.queryOne<{ allocated_days: number; used_days: number; pending_days: number }>(
      'SELECT allocated_days, used_days, pending_days FROM leave_balances WHERE employee_id = ? AND year = ? AND category = ?',
      [empId, currentYear, category],
    );

    if (balance && category !== 'Unpaid Leave') {
      const remaining = Number(balance.allocated_days) - Number(balance.used_days) - Number(balance.pending_days);
      if (totalDays > remaining) {
        res.status(400).json({
          message: `Insufficient ${category} balance (${remaining} day(s) remaining after pending requests).`,
        });
        return;
      }
    }

    const emp = db.queryOne<{ reporting_manager_name: string }>(
      'SELECT reporting_manager_name FROM employees WHERE id = ?',
      [empId],
    );

    const ts = nowIso();
    const result = db.transaction(() => {
      const ins = db.run(
        `INSERT INTO leave_applications (
          employee_id, category, start_date, end_date, is_half_day, total_days, reason,
          remarks, attachment_name, status, approver_name, approver_role, is_extension,
          parent_leave_id, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?, 'Reporting Manager / HR', ?, ?, ?, ?)`,
        [
          empId,
          category,
          startDate,
          endDate,
          isHalfDay ? 1 : 0,
          totalDays,
          reason,
          remarks,
          attachmentName,
          emp?.reporting_manager_name ?? 'Reporting Manager',
          isExtension ? 1 : 0,
          parentLeaveId,
          ts,
          ts,
        ],
        false,
      );

      db.run(
        `UPDATE leave_balances SET pending_days = pending_days + ? WHERE employee_id = ? AND year = ? AND category = ?`,
        [totalDays, empId, currentYear, category],
        false,
      );

      return ins;
    });

    writeAuditLog(db, {
      userId: auth.userId,
      employeeId: empId,
      action: 'LEAVE_APPLIED',
      entityType: 'leave_application',
      entityId: result.lastInsertRowid,
      details: { category, startDate, endDate, totalDays },
      ipAddress: req.ip,
    });

    res.status(201).json({
      application: db.queryOne('SELECT * FROM leave_applications WHERE id = ?', [result.lastInsertRowid]),
    });
  });

  // Employees cannot approve their own leave requests
  router.post('/leaves/:id/approve', (_req, res) => {
    res.status(403).json({
      message: 'Security Policy: Employees cannot approve or reject their own leave requests.',
    });
  });

  router.post('/leaves/:id/cancel', (req, res) => {
    const auth = req.auth!;
    const empId = auth.employeeId!;
    const leaveId = Number(req.params.id);

    const leave = db.queryOne<{
      id: number;
      category: string;
      total_days: number;
      status: string;
    }>('SELECT id, category, total_days, status FROM leave_applications WHERE id = ? AND employee_id = ?', [
      leaveId,
      empId,
    ]);

    if (!leave) {
      res.status(404).json({ message: 'Leave application not found.' });
      return;
    }

    if (leave.status !== 'Pending') {
      res.status(400).json({ message: `Only pending leave requests can be cancelled (current status: ${leave.status}).` });
      return;
    }

    db.transaction(() => {
      db.run(
        `UPDATE leave_applications SET status = 'Cancelled', updated_at = ? WHERE id = ? AND employee_id = ?`,
        [nowIso(), leaveId, empId],
        false,
      );
      db.run(
        `UPDATE leave_balances SET pending_days = MAX(0, pending_days - ?) WHERE employee_id = ? AND year = ? AND category = ?`,
        [leave.total_days, empId, new Date().getFullYear(), leave.category],
        false,
      );
    });

    writeAuditLog(db, {
      userId: auth.userId,
      employeeId: empId,
      action: 'LEAVE_CANCELLED',
      entityType: 'leave_application',
      entityId: leaveId,
      details: {},
      ipAddress: req.ip,
    });

    res.json({
      application: db.queryOne('SELECT * FROM leave_applications WHERE id = ?', [leaveId]),
    });
  });

  router.get('/calendar', (req, res) => {
    const empId = req.auth!.employeeId!;
    const events = db.queryAll(
      `SELECT * FROM calendar_events WHERE employee_id = ? OR is_company_wide = 1 ORDER BY start_datetime ASC`,
      [empId],
    );
    const leaves = db.queryAll(
      `SELECT id, category, start_date, end_date, status FROM leave_applications
       WHERE employee_id = ? AND status IN ('Approved', 'Pending')`,
      [empId],
    );
    const deadlines = db.queryAll(
      `SELECT id, task_code, title, due_date, priority, status FROM tasks WHERE employee_id = ?`,
      [empId],
    );
    res.json({ events, leaves, deadlines });
  });

  router.patch('/calendar/:eventId/rsvp', (req, res) => {
    const empId = req.auth!.employeeId!;
    const eventId = Number(req.params.eventId);
    const rsvpStatus = String(req.body?.rsvpStatus ?? '');

    if (!['Accepted', 'Declined', 'Confirmed'].includes(rsvpStatus)) {
      res.status(400).json({ message: 'Invalid calendar RSVP status.' });
      return;
    }

    const result = db.run(
      'UPDATE calendar_events SET rsvp_status = ? WHERE id = ? AND (employee_id = ? OR is_company_wide = 1)',
      [rsvpStatus, eventId, empId],
    );
    if (result.changes === 0) {
      res.status(404).json({ message: 'Calendar event not found.' });
      return;
    }

    res.json({ event: db.queryOne('SELECT * FROM calendar_events WHERE id = ?', [eventId]) });
  });

  router.get('/meetings', (req, res) => {
    const empId = req.auth!.employeeId!;
    const meetings = db.queryAll(
      `SELECT m.*, mp.rsvp_status, mp.reschedule_reason
       FROM meetings m
       JOIN meeting_participants mp ON mp.meeting_id = m.id
       WHERE mp.employee_id = ?
       ORDER BY m.start_datetime ASC`,
      [empId],
    );
    const participants = db.queryAll(
      `SELECT mp.meeting_id, mp.participant_name, mp.rsvp_status
       FROM meeting_participants mp
       WHERE mp.meeting_id IN (SELECT meeting_id FROM meeting_participants WHERE employee_id = ?)`,
      [empId],
    );
    res.json({ meetings, participants });
  });

  router.patch('/meetings/:meetingId/rsvp', (req, res) => {
    const auth = req.auth!;
    const empId = auth.employeeId!;
    const meetingId = Number(req.params.meetingId);
    const rsvpStatus = String(req.body?.rsvpStatus ?? '');
    const rescheduleReason = String(req.body?.rescheduleReason ?? '').trim();

    if (!['Accepted', 'Declined', 'Reschedule Requested'].includes(rsvpStatus)) {
      res.status(400).json({ message: 'Invalid meeting response.' });
      return;
    }
    if (rsvpStatus === 'Reschedule Requested' && !rescheduleReason) {
      res.status(400).json({ message: 'Please provide a reason or preferred window for rescheduling.' });
      return;
    }

    const result = db.run(
      'UPDATE meeting_participants SET rsvp_status = ?, reschedule_reason = ? WHERE meeting_id = ? AND employee_id = ?',
      [rsvpStatus, rescheduleReason, meetingId, empId],
    );
    if (result.changes === 0) {
      res.status(404).json({ message: 'Meeting invitation not found for this employee.' });
      return;
    }

    writeAuditLog(db, {
      userId: auth.userId,
      employeeId: empId,
      action: 'MEETING_RSVP_UPDATED',
      entityType: 'meeting',
      entityId: meetingId,
      details: { rsvpStatus, rescheduleReason },
      ipAddress: req.ip,
    });

    res.json({
      meeting: db.queryOne(
        `SELECT m.*, mp.rsvp_status, mp.reschedule_reason
         FROM meetings m JOIN meeting_participants mp ON mp.meeting_id = m.id
         WHERE m.id = ? AND mp.employee_id = ?`,
        [meetingId, empId],
      ),
    });
  });

  return router;
}
