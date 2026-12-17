import { Router } from 'express';
import type { AppDatabase } from '../db/database';
import { createAuthMiddleware, writeAuditLog } from '../middleware/auth';
import { nowIso } from '../utils/crypto';

export function createGrowthSupportRoutes(db: AppDatabase): Router {
  const router = Router();
  const { requireEmployee } = createAuthMiddleware(db);

  router.use(requireEmployee);

  // =========================================================
  // PERFORMANCE, GOALS & OKRs
  // =========================================================

  router.get('/performance', (req, res) => {
    const empId = req.auth!.employeeId!;
    const goals = db.queryAll('SELECT * FROM goals_okrs WHERE employee_id = ? ORDER BY updated_at DESC', [empId]);
    const reviews = db.queryAll('SELECT * FROM performance_reviews WHERE employee_id = ? ORDER BY created_at DESC', [
      empId,
    ]);
    res.json({ goals, reviews });
  });

  router.post('/performance/goals', (req, res) => {
    const empId = req.auth!.employeeId!;
    const cycle = String(req.body?.cycle ?? `Q2 ${new Date().getFullYear()}`).trim();
    const objectiveTitle = String(req.body?.objectiveTitle ?? '').trim();
    const keyResults = Array.isArray(req.body?.keyResults) ? req.body.keyResults : [];
    const deadline = String(req.body?.deadline ?? '').trim();
    const isDraft = req.body?.isDraft !== undefined ? Boolean(req.body.isDraft) : true;

    if (!objectiveTitle || !deadline) {
      res.status(400).json({ message: 'Objective title and deadline are required.' });
      return;
    }

    const result = db.run(
      `INSERT INTO goals_okrs (employee_id, cycle, objective_title, key_results_json, progress_percent, deadline, status, is_draft, updated_at)
       VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?)`,
      [empId, cycle, objectiveTitle, JSON.stringify(keyResults), deadline, isDraft ? 'Draft' : 'On Track', isDraft ? 1 : 0, nowIso()],
    );

    res.status(201).json({ goal: db.queryOne('SELECT * FROM goals_okrs WHERE id = ?', [result.lastInsertRowid]) });
  });

  router.patch('/performance/goals/:id', (req, res) => {
    const empId = req.auth!.employeeId!;
    const goalId = Number(req.params.id);
    const progress = Math.min(100, Math.max(0, Number(req.body?.progressPercent ?? 0)));
    const submitFinal = Boolean(req.body?.submitFinal);

    const existing = db.queryOne<{ id: number; is_draft: number }>(
      'SELECT id, is_draft FROM goals_okrs WHERE id = ? AND employee_id = ?',
      [goalId, empId],
    );
    if (!existing) {
      res.status(404).json({ message: 'Goal not found.' });
      return;
    }

    const nextDraft = submitFinal ? 0 : existing.is_draft;
    const nextStatus = progress === 100 ? 'Completed' : nextDraft ? 'Draft' : 'On Track';
    db.run(
      'UPDATE goals_okrs SET progress_percent = ?, is_draft = ?, status = ?, updated_at = ? WHERE id = ? AND employee_id = ?',
      [progress, nextDraft, nextStatus, nowIso(), goalId, empId],
    );

    res.json({ goal: db.queryOne('SELECT * FROM goals_okrs WHERE id = ?', [goalId]) });
  });

  router.post('/performance/reviews/:id/self-assessment', (req, res) => {
    const empId = req.auth!.employeeId!;
    const reviewId = Number(req.params.id);
    const selfAssessment = String(req.body?.selfAssessment ?? '').trim();
    const requestDiscussion = Boolean(req.body?.requestDiscussion);

    if (!selfAssessment) {
      res.status(400).json({ message: 'Self-assessment summary cannot be empty.' });
      return;
    }

    const result = db.run(
      `UPDATE performance_reviews SET self_assessment = ?, discussion_requested = ? WHERE id = ? AND employee_id = ?`,
      [selfAssessment, requestDiscussion ? 1 : 0, reviewId, empId],
    );
    if (result.changes === 0) {
      res.status(404).json({ message: 'Review record not found.' });
      return;
    }

    res.json({ review: db.queryOne('SELECT * FROM performance_reviews WHERE id = ?', [reviewId]) });
  });

  // =========================================================
  // LEARNING, SKILLS & RECOGNITION
  // =========================================================

  router.get('/learning', (req, res) => {
    const empId = req.auth!.employeeId!;
    const courses = db.queryAll(
      `SELECT c.*, el.progress_percent, el.status AS enrollment_status, el.certificate_code, el.completed_at
       FROM courses c
       LEFT JOIN employee_learning el ON el.course_id = c.id AND el.employee_id = ?
       ORDER BY c.is_assigned DESC, c.id ASC`,
      [empId],
    );
    const skills = db.queryAll('SELECT * FROM employee_skills WHERE employee_id = ? ORDER BY id DESC', [empId]);
    const mentorshipRequests = db.queryAll(
      'SELECT * FROM mentorship_requests WHERE employee_id = ? ORDER BY created_at DESC',
      [empId],
    );
    res.json({ courses, skills, mentorshipRequests });
  });

  router.post('/learning/mentorship', (req, res) => {
    const auth = req.auth!;
    const empId = auth.employeeId!;
    const focusArea = String(req.body?.focusArea ?? '').trim();
    const preferredMentor = String(req.body?.preferredMentor ?? '').trim();
    const goals = String(req.body?.goals ?? '').trim();

    if (!focusArea || !goals) {
      res.status(400).json({ message: 'Focus area and mentorship goals are required.' });
      return;
    }

    const result = db.run(
      `INSERT INTO mentorship_requests (employee_id, focus_area, preferred_mentor, goals, status, created_at)
       VALUES (?, ?, ?, ?, 'Pending L&D Review', ?)`,
      [empId, focusArea, preferredMentor, goals, nowIso()],
    );

    writeAuditLog(db, {
      userId: auth.userId,
      employeeId: empId,
      action: 'MENTORSHIP_REQUESTED',
      entityType: 'mentorship_request',
      entityId: result.lastInsertRowid,
      details: { focusArea },
      ipAddress: req.ip,
    });

    res.status(201).json({
      request: db.queryOne('SELECT * FROM mentorship_requests WHERE id = ?', [result.lastInsertRowid]),
    });
  });

  router.post('/learning/courses/:courseId/progress', (req, res) => {
    const empId = req.auth!.employeeId!;
    const courseId = Number(req.params.courseId);
    const progress = Math.min(100, Math.max(0, Number(req.body?.progressPercent ?? 0)));
    const status = progress === 100 ? 'Completed' : 'In Progress';
    const certCode = progress === 100 ? `BGG-CERT-${empId}-${courseId}` : '';
    const completedAt = progress === 100 ? nowIso() : null;

    db.run(
      `INSERT INTO employee_learning (employee_id, course_id, progress_percent, status, certificate_code, completed_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(employee_id, course_id) DO UPDATE SET
         progress_percent = excluded.progress_percent,
         status = excluded.status,
         certificate_code = CASE WHEN excluded.certificate_code != '' THEN excluded.certificate_code ELSE employee_learning.certificate_code END,
         completed_at = COALESCE(excluded.completed_at, employee_learning.completed_at)`,
      [empId, courseId, progress, status, certCode, completedAt],
    );

    res.json({ ok: true, progressPercent: progress, status, certificateCode: certCode });
  });

  router.post('/learning/skills', (req, res) => {
    const empId = req.auth!.employeeId!;
    const skillName = String(req.body?.skillName ?? '').trim();
    const skillType = String(req.body?.skillType ?? 'Technical').trim();
    const proficiency = String(req.body?.proficiency ?? 'Intermediate').trim();
    const certificationName = String(req.body?.certificationName ?? '').trim();
    const issuedBy = String(req.body?.issuedBy ?? '').trim();

    if (!skillName || !['Technical', 'Professional', 'Certification'].includes(skillType)) {
      res.status(400).json({ message: 'Skill name and valid skill type are required.' });
      return;
    }

    const result = db.run(
      `INSERT INTO employee_skills (employee_id, skill_name, skill_type, proficiency, certification_name, issued_by, verified)
       VALUES (?, ?, ?, ?, ?, ?, 0)`,
      [empId, skillName, skillType, proficiency, certificationName, issuedBy],
    );
    res.status(201).json({ skill: db.queryOne('SELECT * FROM employee_skills WHERE id = ?', [result.lastInsertRowid]) });
  });

  router.get('/recognition', (req, res) => {
    const empId = req.auth!.employeeId!;
    const awards = db.queryAll('SELECT * FROM recognitions WHERE employee_id = ? ORDER BY awarded_date DESC', [empId]);
    res.json({ awards });
  });

  // =========================================================
  // COMPANY ASSETS & IT REQUESTS
  // =========================================================

  router.get('/assets', (req, res) => {
    const empId = req.auth!.employeeId!;
    const assets = db.queryAll('SELECT * FROM company_assets WHERE employee_id = ? ORDER BY issue_date DESC', [empId]);
    const requests = db.queryAll('SELECT * FROM asset_requests WHERE employee_id = ? ORDER BY created_at DESC', [empId]);
    res.json({ assets, requests });
  });

  // Employees cannot alter official asset ownership records
  router.put('/assets/:id', (_req, res) => {
    res.status(403).json({
      message: 'Security Policy: Official asset ownership records are managed exclusively by IT/Operations.',
    });
  });

  router.post('/assets/requests', (req, res) => {
    const auth = req.auth!;
    const empId = auth.employeeId!;
    const assetId = req.body?.assetId ? Number(req.body.assetId) : null;
    const requestType = String(req.body?.requestType ?? '').trim();
    const itemType = String(req.body?.itemType ?? '').trim();
    const reason = String(req.body?.reason ?? '').trim();

    if (!['New Asset', 'Replacement', 'Damaged Report', 'Return Request'].includes(requestType) || !itemType || !reason) {
      res.status(400).json({ message: 'Valid request type, item type, and reason are required.' });
      return;
    }

    const result = db.run(
      `INSERT INTO asset_requests (employee_id, asset_id, request_type, item_type, reason, status, created_at)
       VALUES (?, ?, ?, ?, ?, 'Pending IT Approval', ?)`,
      [empId, assetId, requestType, itemType, reason, nowIso()],
    );

    writeAuditLog(db, {
      userId: auth.userId,
      employeeId: empId,
      action: 'ASSET_REQUEST_CREATED',
      entityType: 'asset_request',
      entityId: result.lastInsertRowid,
      details: { requestType, itemType },
      ipAddress: req.ip,
    });

    res.status(201).json({ request: db.queryOne('SELECT * FROM asset_requests WHERE id = ?', [result.lastInsertRowid]) });
  });

  router.get('/it-requests', (req, res) => {
    const empId = req.auth!.employeeId!;
    const tickets = db.queryAll('SELECT * FROM it_requests WHERE employee_id = ? ORDER BY created_at DESC', [empId]);
    res.json({ tickets });
  });

  router.post('/it-requests', (req, res) => {
    const auth = req.auth!;
    const empId = auth.employeeId!;
    const category = String(req.body?.category ?? '').trim();
    const priority = String(req.body?.priority ?? 'Medium').trim();
    const subject = String(req.body?.subject ?? '').trim();
    const description = String(req.body?.description ?? '').trim();

    if (!category || !subject || !description) {
      res.status(400).json({ message: 'Category, subject, and description are required.' });
      return;
    }

    const ts = nowIso();
    const ticketNumber = `IT-${new Date().getFullYear()}-${String(Math.floor(1000 + Math.random() * 9000))}`;
    // Access is never auto-granted on submission; always starts in Pending Approval
    const result = db.run(
      `INSERT INTO it_requests (
        employee_id, ticket_number, category, priority, subject, description,
        assigned_team, status, resolution_notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'Enterprise IT & Access Control', 'Pending Approval', 'Awaiting IT authorization & fulfillment.', ?, ?)`,
      [empId, ticketNumber, category, priority, subject, description, ts, ts],
    );

    writeAuditLog(db, {
      userId: auth.userId,
      employeeId: empId,
      action: 'IT_ACCESS_REQUEST_SUBMITTED',
      entityType: 'it_request',
      entityId: result.lastInsertRowid,
      details: { category, priority, ticketNumber },
      ipAddress: req.ip,
    });

    res.status(201).json({ ticket: db.queryOne('SELECT * FROM it_requests WHERE id = ?', [result.lastInsertRowid]) });
  });

  // =========================================================
  // ONBOARDING, OFFBOARDING, SURVEYS & WELLBEING
  // =========================================================

  router.get('/lifecycle', (req, res) => {
    const empId = req.auth!.employeeId!;
    const onboarding = db.queryAll('SELECT * FROM onboarding_items WHERE employee_id = ? ORDER BY id ASC', [empId]);
    const offboarding = db.queryAll('SELECT * FROM offboarding_requests WHERE employee_id = ? ORDER BY created_at DESC', [
      empId,
    ]);
    res.json({ onboarding, offboarding });
  });

  router.patch('/lifecycle/onboarding/:id', (req, res) => {
    const empId = req.auth!.employeeId!;
    const itemId = Number(req.params.id);
    const isCompleted = Boolean(req.body?.isCompleted);
    const result = db.run(
      'UPDATE onboarding_items SET is_completed = ?, completed_at = ? WHERE id = ? AND employee_id = ?',
      [isCompleted ? 1 : 0, isCompleted ? nowIso() : null, itemId, empId],
    );
    if (result.changes === 0) {
      res.status(404).json({ message: 'Onboarding checklist item not found.' });
      return;
    }
    res.json({ item: db.queryOne('SELECT * FROM onboarding_items WHERE id = ?', [itemId]) });
  });

  router.post('/lifecycle/offboarding', (req, res) => {
    const auth = req.auth!;
    const empId = auth.employeeId!;
    const resignationDate = String(req.body?.resignationDate ?? '').trim();
    const lastWorkingDay = String(req.body?.lastWorkingDay ?? '').trim();
    const reason = String(req.body?.reason ?? '').trim();
    const handoverNotes = String(req.body?.handoverNotes ?? '').trim();

    if (!resignationDate || !lastWorkingDay || !reason) {
      res.status(400).json({ message: 'Resignation date, requested last working day, and reason are required.' });
      return;
    }

    const result = db.run(
      `INSERT INTO offboarding_requests (
        employee_id, resignation_date, last_working_day, reason, handover_notes,
        status, created_at
      ) VALUES (?, ?, ?, ?, ?, 'Submitted for HR Review', ?)`,
      [empId, resignationDate, lastWorkingDay, reason, handoverNotes, nowIso()],
    );

    writeAuditLog(db, {
      userId: auth.userId,
      employeeId: empId,
      action: 'OFFBOARDING_SUBMITTED',
      entityType: 'offboarding_request',
      entityId: result.lastInsertRowid,
      details: { resignationDate, lastWorkingDay },
      ipAddress: req.ip,
    });

    res.status(201).json({
      offboardingRequest: db.queryOne('SELECT * FROM offboarding_requests WHERE id = ?', [result.lastInsertRowid]),
    });
  });

  router.get('/surveys', (req, res) => {
    const empId = req.auth!.employeeId!;
    const surveys = db.queryAll('SELECT * FROM surveys WHERE is_active = 1 ORDER BY id ASC');
    const myResponses = db.queryAll(
      'SELECT id, survey_id, is_anonymous, rating, feedback_text, submitted_at FROM survey_responses WHERE employee_id = ? ORDER BY submitted_at DESC',
      [empId],
    );
    const wellbeing = db.queryAll('SELECT * FROM wellbeing_resources ORDER BY id ASC');
    res.json({ surveys, myResponses, wellbeing });
  });

  router.post('/surveys/:surveyId/respond', (req, res) => {
    const empId = req.auth!.employeeId!;
    const surveyId = Number(req.params.surveyId);
    const rating = Number(req.body?.rating);
    const feedbackText = String(req.body?.feedbackText ?? '').trim();

    const survey = db.queryOne<{ id: number; is_anonymous: number }>('SELECT id, is_anonymous FROM surveys WHERE id = ?', [
      surveyId,
    ]);
    if (!survey) {
      res.status(404).json({ message: 'Survey not found.' });
      return;
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5 || !feedbackText) {
      res.status(400).json({ message: 'Rating (1-5) and feedback text are required.' });
      return;
    }

    // If anonymous survey, omit employee_id from stored record to honor anonymity
    const storedEmployeeId = survey.is_anonymous ? null : empId;
    const result = db.run(
      `INSERT INTO survey_responses (survey_id, employee_id, is_anonymous, rating, feedback_text, submitted_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [surveyId, storedEmployeeId, survey.is_anonymous, rating, feedbackText, nowIso()],
    );

    res.status(201).json({
      response: db.queryOne('SELECT * FROM survey_responses WHERE id = ?', [result.lastInsertRowid]),
      anonymityNote: survey.is_anonymous
        ? 'Submitted anonymously — your employee ID was not stored with this response.'
        : 'Submitted with employee attribution per survey policy.',
    });
  });

  // =========================================================
  // NOTIFICATIONS, SUPPORT TICKETS & PERSONAL PLANNER
  // =========================================================

  router.get('/notifications', (req, res) => {
    const empId = req.auth!.employeeId!;
    const notifications = db.queryAll(
      'SELECT * FROM notifications WHERE employee_id = ? ORDER BY created_at DESC',
      [empId],
    );
    const preferences = db.queryOne(
      'SELECT * FROM notification_preferences WHERE employee_id = ?',
      [empId],
    );
    res.json({ notifications, preferences });
  });

  router.patch('/notifications/:id/read', (req, res) => {
    const empId = req.auth!.employeeId!;
    const notifId = Number(req.params.id);
    db.run('UPDATE notifications SET is_read = 1 WHERE id = ? AND employee_id = ?', [notifId, empId]);
    res.json({ ok: true });
  });

  router.post('/notifications/mark-all-read', (req, res) => {
    const empId = req.auth!.employeeId!;
    db.run('UPDATE notifications SET is_read = 1 WHERE employee_id = ?', [empId]);
    res.json({ ok: true });
  });

  router.put('/notifications/preferences', (req, res) => {
    const empId = req.auth!.employeeId!;
    const emailEnabled = req.body?.emailEnabled ? 1 : 0;
    const inAppEnabled = req.body?.inAppEnabled ? 1 : 0;
    const attendanceReminders = req.body?.attendanceReminders ? 1 : 0;
    const taskAlerts = req.body?.taskAlerts ? 1 : 0;
    const payrollAlerts = req.body?.payrollAlerts ? 1 : 0;

    db.run(
      `INSERT INTO notification_preferences (employee_id, email_enabled, in_app_enabled, attendance_reminders, task_alerts, payroll_alerts)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(employee_id) DO UPDATE SET
         email_enabled = excluded.email_enabled,
         in_app_enabled = excluded.in_app_enabled,
         attendance_reminders = excluded.attendance_reminders,
         task_alerts = excluded.task_alerts,
         payroll_alerts = excluded.payroll_alerts`,
      [empId, emailEnabled, inAppEnabled, attendanceReminders, taskAlerts, payrollAlerts],
    );

    res.json({ preferences: db.queryOne('SELECT * FROM notification_preferences WHERE employee_id = ?', [empId]) });
  });

  router.get('/support', (req, res) => {
    const empId = req.auth!.employeeId!;
    const tickets = db.queryAll('SELECT * FROM support_tickets WHERE employee_id = ? ORDER BY created_at DESC', [empId]);
    const replies = db.queryAll(
      `SELECT str.* FROM support_ticket_replies str
       JOIN support_tickets st ON st.id = str.ticket_id
       WHERE st.employee_id = ? ORDER BY str.created_at ASC`,
      [empId],
    );
    res.json({ tickets, replies });
  });

  router.post('/support', (req, res) => {
    const empId = req.auth!.employeeId!;
    const category = String(req.body?.category ?? '').trim();
    const priority = String(req.body?.priority ?? 'Medium').trim();
    const subject = String(req.body?.subject ?? '').trim();
    const description = String(req.body?.description ?? '').trim();
    const attachmentName = String(req.body?.attachmentName ?? '').trim();

    if (!category || !subject || !description) {
      res.status(400).json({ message: 'Category, subject, and description are required.' });
      return;
    }

    const ts = nowIso();
    const ticketNumber = `SUP-${new Date().getFullYear()}-${String(Math.floor(1000 + Math.random() * 9000))}`;
    const result = db.run(
      `INSERT INTO support_tickets (
        employee_id, ticket_number, category, priority, subject, description,
        status, attachment_name, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'Open', ?, ?, ?)`,
      [empId, ticketNumber, category, priority, subject, description, attachmentName, ts, ts],
    );
    res.status(201).json({ ticket: db.queryOne('SELECT * FROM support_tickets WHERE id = ?', [result.lastInsertRowid]) });
  });

  router.post('/support/:id/reply', (req, res) => {
    const auth = req.auth!;
    const empId = auth.employeeId!;
    const ticketId = Number(req.params.id);
    const message = String(req.body?.message ?? '').trim();

    const ticket = db.queryOne<{ id: number; status: string }>(
      'SELECT id, status FROM support_tickets WHERE id = ? AND employee_id = ?',
      [ticketId, empId],
    );
    if (!ticket) {
      res.status(404).json({ message: 'Support ticket not found.' });
      return;
    }
    if (!message) {
      res.status(400).json({ message: 'Reply message cannot be empty.' });
      return;
    }

    const ts = nowIso();
    const result = db.run(
      `INSERT INTO support_ticket_replies (ticket_id, sender_name, sender_role, message, created_at)
       VALUES (?, ?, 'Employee', ?, ?)`,
      [ticketId, auth.fullName, message, ts],
    );
    db.run('UPDATE support_tickets SET updated_at = ? WHERE id = ?', [ts, ticketId]);

    res.status(201).json({
      reply: db.queryOne('SELECT * FROM support_ticket_replies WHERE id = ?', [result.lastInsertRowid]),
    });
  });

  router.post('/support/:id/reopen', (req, res) => {
    const empId = req.auth!.employeeId!;
    const ticketId = Number(req.params.id);
    const ticket = db.queryOne<{ id: number; status: string }>(
      'SELECT id, status FROM support_tickets WHERE id = ? AND employee_id = ?',
      [ticketId, empId],
    );
    if (!ticket) {
      res.status(404).json({ message: 'Support ticket not found.' });
      return;
    }
    if (ticket.status !== 'Resolved') {
      res.status(400).json({ message: 'Only resolved tickets can be reopened.' });
      return;
    }

    db.run(`UPDATE support_tickets SET status = 'Reopened', updated_at = ? WHERE id = ? AND employee_id = ?`, [
      nowIso(),
      ticketId,
      empId,
    ]);
    res.json({ ticket: db.queryOne('SELECT * FROM support_tickets WHERE id = ?', [ticketId]) });
  });

  router.get('/planner', (req, res) => {
    const empId = req.auth!.employeeId!;
    const notes = db.queryAll(
      'SELECT * FROM personal_notes WHERE employee_id = ? ORDER BY is_pinned DESC, updated_at DESC',
      [empId],
    );
    res.json({ notes });
  });

  router.post('/planner', (req, res) => {
    const empId = req.auth!.employeeId!;
    const title = String(req.body?.title ?? '').trim();
    const content = String(req.body?.content ?? '').trim();
    const noteType = String(req.body?.noteType ?? 'Note').trim();
    const dueDate = req.body?.dueDate ? String(req.body.dueDate).trim() : null;
    const priority = String(req.body?.priority ?? 'Medium').trim();

    if (!title || !['Note', 'Planner', 'Reminder', 'Todo', 'Link'].includes(noteType)) {
      res.status(400).json({ message: 'Title and valid note type are required.' });
      return;
    }

    const ts = nowIso();
    const result = db.run(
      `INSERT INTO personal_notes (employee_id, title, content, note_type, due_date, priority, is_completed, is_pinned, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?, ?)`,
      [empId, title, content, noteType, dueDate, priority, ts, ts],
    );
    res.status(201).json({ note: db.queryOne('SELECT * FROM personal_notes WHERE id = ?', [result.lastInsertRowid]) });
  });

  router.patch('/planner/:id', (req, res) => {
    const empId = req.auth!.employeeId!;
    const noteId = Number(req.params.id);
    const existing = db.queryOne<{ id: number; is_completed: number; is_pinned: number }>(
      'SELECT id, is_completed, is_pinned FROM personal_notes WHERE id = ? AND employee_id = ?',
      [noteId, empId],
    );
    if (!existing) {
      res.status(404).json({ message: 'Personal note not found.' });
      return;
    }

    const isCompleted =
      req.body?.isCompleted !== undefined ? (req.body.isCompleted ? 1 : 0) : existing.is_completed;
    const isPinned =
      req.body?.isPinned !== undefined ? (req.body.isPinned ? 1 : 0) : existing.is_pinned;

    db.run(
      'UPDATE personal_notes SET is_completed = ?, is_pinned = ?, updated_at = ? WHERE id = ? AND employee_id = ?',
      [isCompleted, isPinned, nowIso(), noteId, empId],
    );
    res.json({ note: db.queryOne('SELECT * FROM personal_notes WHERE id = ?', [noteId]) });
  });

  router.delete('/planner/:id', (req, res) => {
    const empId = req.auth!.employeeId!;
    const noteId = Number(req.params.id);
    const result = db.run('DELETE FROM personal_notes WHERE id = ? AND employee_id = ?', [noteId, empId]);
    if (result.changes === 0) {
      res.status(404).json({ message: 'Personal note not found.' });
      return;
    }
    res.json({ ok: true });
  });

  return router;
}
