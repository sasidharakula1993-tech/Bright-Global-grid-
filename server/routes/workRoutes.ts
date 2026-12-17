import { Router } from 'express';
import type { AppDatabase } from '../db/database';
import { createAuthMiddleware, writeAuditLog } from '../middleware/auth';
import { nowIso } from '../utils/crypto';

export function createWorkRoutes(db: AppDatabase): Router {
  const router = Router();
  const { requireEmployee } = createAuthMiddleware(db);

  router.use(requireEmployee);

  router.get('/tasks', (req, res) => {
    const empId = req.auth!.employeeId!;
    const statusFilter = String(req.query.status ?? 'All');

    let clause = '';
    const params: (string | number)[] = [empId];
    if (statusFilter !== 'All') {
      clause = 'AND t.status = ?';
      params.push(statusFilter);
    }

    const tasks = db.queryAll<Record<string, unknown>>(
      `SELECT t.*, p.name AS project_name, d.name AS department_name
       FROM tasks t
       LEFT JOIN projects p ON p.id = t.project_id
       JOIN departments d ON d.id = t.department_id
       WHERE t.employee_id = ? ${clause}
       ORDER BY t.due_date ASC`,
      params,
    );

    const comments = db.queryAll<Record<string, unknown>>(
      `SELECT tc.* FROM task_comments tc
       JOIN tasks t ON t.id = tc.task_id
       WHERE t.employee_id = ?
       ORDER BY tc.created_at DESC`,
      [empId],
    );

    res.json({ tasks, comments });
  });

  router.patch('/tasks/:taskId', (req, res) => {
    const auth = req.auth!;
    const empId = auth.employeeId!;
    const taskId = Number(req.params.taskId);

    const task = db.queryOne<{ id: number; status: string; progress_percent: number }>(
      'SELECT id, status, progress_percent FROM tasks WHERE id = ? AND employee_id = ?',
      [taskId, empId],
    );
    if (!task) {
      res.status(404).json({ message: 'Task not found for this employee.' });
      return;
    }

    const action = String(req.body?.action ?? '');
    const progress =
      req.body?.progressPercent !== undefined
        ? Math.min(100, Math.max(0, Number(req.body.progressPercent)))
        : task.progress_percent;
    const note = String(req.body?.note ?? '').trim();
    const attachmentName = String(req.body?.attachmentName ?? '').trim();
    const extensionDate = String(req.body?.extensionRequestedDate ?? '').trim();
    const extensionReason = String(req.body?.extensionReason ?? '').trim();
    const ts = nowIso();

    let nextStatus = task.status;
    let nextProgress = progress;

    switch (action) {
      case 'accept':
        nextStatus = 'Accepted';
        break;
      case 'start':
        nextStatus = 'In Progress';
        nextProgress = Math.max(10, nextProgress);
        break;
      case 'hold':
        nextStatus = 'On Hold';
        break;
      case 'update_progress':
        nextStatus = nextProgress === 100 ? 'Submitted' : 'In Progress';
        break;
      case 'submit_review':
        nextStatus = 'Submitted';
        nextProgress = 100;
        break;
      case 'request_extension':
        if (!extensionDate || !extensionReason) {
          res.status(400).json({ message: 'Extension date and reason are required.' });
          return;
        }
        db.run(
          `UPDATE tasks SET extension_requested_date = ?, extension_reason = ?, extension_status = 'Pending Manager Approval', updated_at = ?
           WHERE id = ? AND employee_id = ?`,
          [extensionDate, extensionReason, ts, taskId, empId],
        );
        break;
      case 'add_note':
        if (!note && !attachmentName) {
          res.status(400).json({ message: 'Note text or deliverable attachment name is required.' });
          return;
        }
        break;
      default:
        res.status(400).json({ message: 'Unsupported task action.' });
        return;
    }

    if (action !== 'request_extension' && action !== 'add_note') {
      db.run(
        'UPDATE tasks SET status = ?, progress_percent = ?, updated_at = ? WHERE id = ? AND employee_id = ?',
        [nextStatus, nextProgress, ts, taskId, empId],
      );
    }

    if (note || attachmentName) {
      db.run(
        `INSERT INTO task_comments (task_id, employee_id, author_name, comment_type, content, attachment_name, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          taskId,
          empId,
          auth.fullName,
          attachmentName ? 'Deliverable' : 'Work Note',
          note || `Uploaded deliverable: ${attachmentName}`,
          attachmentName,
          ts,
        ],
      );
    }

    writeAuditLog(db, {
      userId: auth.userId,
      employeeId: empId,
      action: `TASK_${action.toUpperCase()}`,
      entityType: 'task',
      entityId: taskId,
      details: { nextStatus, nextProgress },
      ipAddress: req.ip,
    });

    res.json({
      task: db.queryOne('SELECT * FROM tasks WHERE id = ?', [taskId]),
      comments: db.queryAll('SELECT * FROM task_comments WHERE task_id = ? ORDER BY created_at DESC', [taskId]),
    });
  });

  router.get('/projects', (req, res) => {
    const empId = req.auth!.employeeId!;
    const projects = db.queryAll<Record<string, unknown>>(
      `SELECT p.*, pm.role_in_project, pm.responsibilities, d.name AS department_name
       FROM projects p
       JOIN project_members pm ON pm.project_id = p.id
       JOIN departments d ON d.id = p.department_id
       WHERE pm.employee_id = ?
       ORDER BY p.start_date DESC`,
      [empId],
    );

    const projectIds = projects.map((p) => Number(p.id));
    if (projectIds.length === 0) {
      res.json({ projects: [], milestones: [], members: [], discussions: [] });
      return;
    }

    const placeholders = projectIds.map(() => '?').join(',');
    const milestones = db.queryAll(
      `SELECT * FROM project_milestones WHERE project_id IN (${placeholders}) ORDER BY due_date ASC`,
      projectIds,
    );
    const members = db.queryAll(
      `SELECT pm.project_id, pm.role_in_project, pm.responsibilities, e.full_name, e.designation
       FROM project_members pm
       JOIN employees e ON e.id = pm.employee_id
       WHERE pm.project_id IN (${placeholders})`,
      projectIds,
    );
    const discussions = db.queryAll(
      `SELECT * FROM project_discussions WHERE project_id IN (${placeholders}) ORDER BY created_at DESC`,
      projectIds,
    );

    res.json({ projects, milestones, members, discussions });
  });

  router.post('/projects/:projectId/discussions', (req, res) => {
    const auth = req.auth!;
    const empId = auth.employeeId!;
    const projectId = Number(req.params.projectId);
    const message = String(req.body?.message ?? '').trim();

    if (!message) {
      res.status(400).json({ message: 'Discussion message cannot be empty.' });
      return;
    }

    const membership = db.queryOne<{ id: number }>(
      'SELECT id FROM project_members WHERE project_id = ? AND employee_id = ?',
      [projectId, empId],
    );
    if (!membership) {
      res.status(403).json({ message: 'Forbidden: you are not assigned to this project.' });
      return;
    }

    const result = db.run(
      `INSERT INTO project_discussions (project_id, author_employee_id, author_name, message, created_at)
       VALUES (?, ?, ?, ?, ?)`,
      [projectId, empId, auth.fullName, message, nowIso()],
    );

    res.status(201).json({
      discussion: db.queryOne('SELECT * FROM project_discussions WHERE id = ?', [result.lastInsertRowid]),
    });
  });

  router.get('/work-reports', (req, res) => {
    const empId = req.auth!.employeeId!;
    const reports = db.queryAll(
      'SELECT * FROM work_reports WHERE employee_id = ? ORDER BY submitted_at DESC',
      [empId],
    );
    res.json({ reports });
  });

  router.post('/work-reports', (req, res) => {
    const empId = req.auth!.employeeId!;
    const reportType = String(req.body?.reportType ?? 'Daily');
    const periodStart = String(req.body?.periodStart ?? '').trim();
    const periodEnd = String(req.body?.periodEnd ?? '').trim();
    const summary = String(req.body?.summary ?? '').trim();
    const accomplishments = String(req.body?.accomplishments ?? '').trim();
    const blockers = String(req.body?.blockers ?? '').trim();

    if (!['Daily', 'Weekly', 'Monthly'].includes(reportType) || !periodStart || !periodEnd || !summary || !accomplishments) {
      res.status(400).json({ message: 'Report type, period dates, summary, and accomplishments are required.' });
      return;
    }

    const result = db.run(
      `INSERT INTO work_reports (employee_id, report_type, period_start, period_end, summary, accomplishments, blockers, submitted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [empId, reportType, periodStart, periodEnd, summary, accomplishments, blockers, nowIso()],
    );

    res.status(201).json({
      report: db.queryOne('SELECT * FROM work_reports WHERE id = ?', [result.lastInsertRowid]),
    });
  });

  return router;
}
