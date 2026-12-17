import { Router } from 'express';
import type { AppDatabase } from '../db/database';
import { createAuthMiddleware, writeAuditLog } from '../middleware/auth';
import { nowIso } from '../utils/crypto';

export function createDashboardRoutes(db: AppDatabase): Router {
  const router = Router();
  const { requireEmployee } = createAuthMiddleware(db);

  router.use(requireEmployee);

  router.get('/overview', (req, res) => {
    const auth = req.auth!;
    const empId = auth.employeeId!;
    const today = new Date().toISOString().slice(0, 10);
    const currentMonthPrefix = today.slice(0, 7);

    const profile = db.queryOne<{
      id: number;
      employee_code: string;
      full_name: string;
      avatar_url: string;
      dob: string;
      phone: string;
      personal_email: string;
      work_email: string;
      address: string;
      emergency_contact_name: string;
      emergency_contact_phone: string;
      designation: string;
      employment_type: string;
      joining_date: string;
      reporting_manager_name: string;
      work_location: string;
      grade: string;
      employment_status: string;
      department_name: string;
    }>(
      `SELECT e.*, d.name AS department_name
       FROM employees e
       JOIN departments d ON d.id = e.department_id
       WHERE e.id = ?`,
      [empId],
    );

    if (!profile) {
      res.status(404).json({ message: 'Employee profile not found.' });
      return;
    }

    // Calculate profile completion accurately from persisted fields
    const completionFields = [
      profile.full_name,
      profile.dob,
      profile.phone,
      profile.personal_email,
      profile.address,
      profile.emergency_contact_name,
      profile.emergency_contact_phone,
      profile.work_location,
    ];
    const filledCount = completionFields.filter((v) => Boolean(v && v.trim())).length;
    const profileCompletion = Math.round((filledCount / completionFields.length) * 100);

    // Attendance summaries
    const todayAttendance = db.queryOne<{
      id: number;
      reported_login_time: string;
      reported_logout_time: string | null;
      login_location: string;
      total_work_minutes: number;
      status: string;
    }>(
      `SELECT id, reported_login_time, reported_logout_time, login_location, total_work_minutes, status
       FROM attendance_records WHERE employee_id = ? AND attendance_date = ?`,
      [empId, today],
    );

    const monthAttendance = db.queryAll<{
      attendance_date: string;
      total_work_minutes: number;
      status: string;
      is_late: number;
      overtime_minutes: number;
    }>(
      `SELECT attendance_date, total_work_minutes, status, is_late, overtime_minutes
       FROM attendance_records
       WHERE employee_id = ? AND attendance_date LIKE ?
       ORDER BY attendance_date ASC`,
      [empId, `${currentMonthPrefix}%`],
    );

    const recentAttendance = db.queryAll<{
      attendance_date: string;
      total_work_minutes: number;
      overtime_minutes: number;
      status: string;
    }>(
      `SELECT attendance_date, total_work_minutes, overtime_minutes, status
       FROM attendance_records
       WHERE employee_id = ?
       ORDER BY attendance_date DESC LIMIT 7`,
      [empId],
    ).reverse();

    const monthlyTotalMinutes = monthAttendance.reduce(
      (sum, row) => sum + Number(row.total_work_minutes || 0),
      0,
    );

    // Task summaries
    const taskRows = db.queryAll<{
      id: number;
      task_code: string;
      title: string;
      due_date: string;
      priority: string;
      status: string;
      progress_percent: number;
      project_name: string | null;
    }>(
      `SELECT t.id, t.task_code, t.title, t.due_date, t.priority, t.status, t.progress_percent, p.name AS project_name
       FROM tasks t
       LEFT JOIN projects p ON p.id = t.project_id
       WHERE t.employee_id = ?
       ORDER BY t.due_date ASC`,
      [empId],
    );

    const completedTasks = taskRows.filter((t) => t.status === 'Completed').length;
    const pendingTasks = taskRows.filter((t) => t.status !== 'Completed').length;
    const avgTaskProgress =
      taskRows.length > 0
        ? Math.round(
            taskRows.reduce((s, t) => s + Number(t.progress_percent || 0), 0) /
              taskRows.length,
          )
        : 0;

    // Projects
    const activeProjectsRow = db.queryOne<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt
       FROM project_members pm
       JOIN projects p ON p.id = pm.project_id
       WHERE pm.employee_id = ? AND p.status = 'Active'`,
      [empId],
    );

    // Upcoming meetings
    const upcomingMeetings = db.queryAll<{
      id: number;
      title: string;
      start_datetime: string;
      location: string;
      rsvp_status: string;
    }>(
      `SELECT m.id, m.title, m.start_datetime, m.location, mp.rsvp_status
       FROM meeting_participants mp
       JOIN meetings m ON m.id = mp.meeting_id
       WHERE mp.employee_id = ? AND m.start_datetime >= ?
       ORDER BY m.start_datetime ASC LIMIT 5`,
      [empId, today],
    );

    // Leave balance & pending approvals
    const leaveRows = db.queryAll<{
      allocated_days: number;
      used_days: number;
      pending_days: number;
    }>(
      `SELECT allocated_days, used_days, pending_days
       FROM leave_balances WHERE employee_id = ? AND year = ?`,
      [empId, new Date().getFullYear()],
    );
    const totalAvailableLeaves = leaveRows.reduce(
      (sum, row) => sum + Math.max(0, Number(row.allocated_days) - Number(row.used_days)),
      0,
    );

    const pendingLeaves = db.queryOne<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM leave_applications WHERE employee_id = ? AND status = 'Pending'`,
      [empId],
    )?.cnt ?? 0;
    const pendingCorrections = db.queryOne<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM attendance_corrections WHERE employee_id = ? AND status = 'Pending'`,
      [empId],
    )?.cnt ?? 0;
    const pendingExpenses = db.queryOne<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM expenses WHERE employee_id = ? AND status IN ('Submitted', 'Under Review')`,
      [empId],
    )?.cnt ?? 0;
    const pendingTotal = Number(pendingLeaves) + Number(pendingCorrections) + Number(pendingExpenses);

    // Announcements & events
    const announcements = db.queryAll<{
      id: number;
      title: string;
      body: string;
      scope: string;
      author_name: string;
      is_pinned: number;
      published_at: string;
    }>(
      `SELECT id, title, body, scope, author_name, is_pinned, published_at
       FROM announcements
       WHERE scope IN ('Company', 'News', 'Notice') OR department_id = ?
       ORDER BY is_pinned DESC, published_at DESC LIMIT 5`,
      [auth.departmentId],
    );

    const upcomingEvents = db.queryAll<{
      id: number;
      title: string;
      event_type: string;
      start_datetime: string;
      location: string;
    }>(
      `SELECT id, title, event_type, start_datetime, location
       FROM calendar_events
       WHERE (employee_id = ? OR is_company_wide = 1) AND start_datetime >= ?
       ORDER BY start_datetime ASC LIMIT 5`,
      [empId, today],
    );

    const notifications = db.queryAll<{
      id: number;
      type: string;
      title: string;
      message: string;
      link_module: string;
      is_read: number;
      created_at: string;
    }>(
      `SELECT id, type, title, message, link_module, is_read, created_at
       FROM notifications WHERE employee_id = ? ORDER BY created_at DESC LIMIT 6`,
      [empId],
    );

    const recentActivities = db.queryAll<{
      id: number;
      action: string;
      entity_type: string;
      created_at: string;
    }>(
      `SELECT id, action, entity_type, created_at
       FROM audit_logs WHERE employee_id = ? ORDER BY created_at DESC LIMIT 8`,
      [empId],
    );

    const goals = db.queryAll<{ progress_percent: number }>(
      `SELECT progress_percent FROM goals_okrs WHERE employee_id = ? AND is_draft = 0`,
      [empId],
    );
    const goalProgress =
      goals.length > 0
        ? Math.round(goals.reduce((s, g) => s + Number(g.progress_percent), 0) / goals.length)
        : avgTaskProgress;

    const prefs = db.queryOne<{
      hidden_widgets_json: string;
      pinned_shortcuts_json: string;
    }>('SELECT hidden_widgets_json, pinned_shortcuts_json FROM dashboard_preferences WHERE employee_id = ?', [
      empId,
    ]);

    const upcomingDeadlines = taskRows.filter((t) => t.status !== 'Completed').slice(0, 4);

    res.json({
      employee: {
        ...profile,
        profileCompletion,
        currentDate: today,
      },
      summaryCards: {
        todaysAttendance: todayAttendance
          ? `Checked In (${todayAttendance.reported_login_time})`
          : 'Not Checked In',
        todaysWorkingMinutes: Number(todayAttendance?.total_work_minutes ?? 0),
        monthlyWorkingMinutes: monthlyTotalMinutes,
        pendingTasks,
        completedTasks,
        activeProjects: Number(activeProjectsRow?.cnt ?? 0),
        upcomingMeetings: upcomingMeetings.length,
        leaveBalanceDays: totalAvailableLeaves,
        pendingApprovals: pendingTotal,
        monthlyPerformanceProgress: goalProgress,
        upcomingDeadlinesCount: upcomingDeadlines.length,
        latestAnnouncementsCount: announcements.length,
      },
      charts: {
        attendanceSeries: recentAttendance.map((r) => ({
          date: r.attendance_date.slice(5),
          hours: Number((Number(r.total_work_minutes) / 60).toFixed(1)),
          overtimeHours: Number((Number(r.overtime_minutes) / 60).toFixed(1)),
        })),
        taskDistribution: {
          completed: completedTasks,
          inProgress: taskRows.filter((t) => t.status === 'In Progress').length,
          pending: taskRows.filter((t) => ['New', 'Accepted', 'On Hold'].includes(t.status)).length,
          overdue: taskRows.filter((t) => t.status === 'Overdue').length,
        },
      },
      widgets: {
        upcomingCalendar: upcomingEvents,
        upcomingMeetings,
        priorityTasks: upcomingDeadlines,
        announcements,
        notifications,
        recentActivities,
      },
      preferences: {
        hiddenWidgets: JSON.parse(prefs?.hidden_widgets_json ?? '[]') as string[],
        pinnedShortcuts: JSON.parse(
          prefs?.pinned_shortcuts_json ?? '["attendance","tasks","leave","payroll"]',
        ) as string[],
      },
    });
  });

  router.put('/preferences', (req, res) => {
    const auth = req.auth!;
    const empId = auth.employeeId!;
    const hiddenWidgets = Array.isArray(req.body?.hiddenWidgets) ? req.body.hiddenWidgets : [];
    const pinnedShortcuts = Array.isArray(req.body?.pinnedShortcuts)
      ? req.body.pinnedShortcuts
      : ['attendance', 'tasks', 'leave', 'payroll'];

    db.run(
      `INSERT INTO dashboard_preferences (employee_id, hidden_widgets_json, pinned_shortcuts_json, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(employee_id) DO UPDATE SET
         hidden_widgets_json = excluded.hidden_widgets_json,
         pinned_shortcuts_json = excluded.pinned_shortcuts_json,
         updated_at = excluded.updated_at`,
      [empId, JSON.stringify(hiddenWidgets), JSON.stringify(pinnedShortcuts), nowIso()],
    );

    res.json({ hiddenWidgets, pinnedShortcuts });
  });

  router.get('/search', (req, res) => {
    const auth = req.auth!;
    const empId = auth.employeeId!;
    const q = String(req.query.q ?? '').trim().toLowerCase();
    const category = String(req.query.category ?? 'all').toLowerCase();

    if (!q) {
      res.json({ results: [] });
      return;
    }

    const pattern = `%${q}%`;
    const results: Array<{
      id: string;
      category: string;
      title: string;
      subtitle: string;
      module: string;
    }> = [];

    if (category === 'all' || category === 'tasks') {
      const tasks = db.queryAll<{ id: number; task_code: string; title: string; status: string }>(
        `SELECT id, task_code, title, status FROM tasks
         WHERE employee_id = ? AND (lower(title) LIKE ? OR lower(task_code) LIKE ? OR lower(description) LIKE ?)
         LIMIT 8`,
        [empId, pattern, pattern, pattern],
      );
      for (const t of tasks) {
        results.push({
          id: `task-${t.id}`,
          category: 'Tasks',
          title: `${t.task_code}: ${t.title}`,
          subtitle: `Status: ${t.status}`,
          module: 'tasks',
        });
      }
    }

    if (category === 'all' || category === 'projects') {
      const projects = db.queryAll<{ id: number; code: string; name: string; status: string }>(
        `SELECT p.id, p.code, p.name, p.status
         FROM projects p
         JOIN project_members pm ON pm.project_id = p.id
         WHERE pm.employee_id = ? AND (lower(p.name) LIKE ? OR lower(p.code) LIKE ?)
         LIMIT 6`,
        [empId, pattern, pattern],
      );
      for (const p of projects) {
        results.push({
          id: `project-${p.id}`,
          category: 'Projects',
          title: `${p.code}: ${p.name}`,
          subtitle: `Project Status: ${p.status}`,
          module: 'projects',
        });
      }
    }

    if (category === 'all' || category === 'documents') {
      const docs = db.queryAll<{ id: number; title: string; category: string; scope: string }>(
        `SELECT id, title, category, scope FROM documents
         WHERE (employee_id = ? OR scope = 'Company') AND (lower(title) LIKE ? OR lower(category) LIKE ?)
         LIMIT 8`,
        [empId, pattern, pattern],
      );
      for (const d of docs) {
        results.push({
          id: `doc-${d.id}`,
          category: d.scope === 'Company' ? 'Company Policies' : 'Documents',
          title: d.title,
          subtitle: d.category,
          module: 'documents',
        });
      }
    }

    if (category === 'all' || category === 'meetings') {
      const meetings = db.queryAll<{ id: number; title: string; start_datetime: string }>(
        `SELECT m.id, m.title, m.start_datetime
         FROM meetings m
         JOIN meeting_participants mp ON mp.meeting_id = m.id
         WHERE mp.employee_id = ? AND (lower(m.title) LIKE ? OR lower(m.agenda) LIKE ?)
         LIMIT 6`,
        [empId, pattern, pattern],
      );
      for (const m of meetings) {
        results.push({
          id: `meeting-${m.id}`,
          category: 'Meetings',
          title: m.title,
          subtitle: m.start_datetime.slice(0, 16).replace('T', ' '),
          module: 'meetings',
        });
      }
    }

    if (category === 'all' || category === 'announcements') {
      const anns = db.queryAll<{ id: number; title: string; scope: string }>(
        `SELECT id, title, scope FROM announcements
         WHERE (scope IN ('Company', 'News', 'Notice') OR department_id = ?) AND (lower(title) LIKE ? OR lower(body) LIKE ?)
         LIMIT 6`,
        [auth.departmentId, pattern, pattern],
      );
      for (const a of anns) {
        results.push({
          id: `ann-${a.id}`,
          category: 'Announcements',
          title: a.title,
          subtitle: `${a.scope} Announcement`,
          module: 'announcements',
        });
      }
    }

    if (category === 'all' || category === 'tickets') {
      const tickets = db.queryAll<{ id: number; ticket_number: string; subject: string; status: string }>(
        `SELECT id, ticket_number, subject, status FROM support_tickets
         WHERE employee_id = ? AND (lower(subject) LIKE ? OR lower(ticket_number) LIKE ?)
         LIMIT 6`,
        [empId, pattern, pattern],
      );
      for (const t of tickets) {
        results.push({
          id: `ticket-${t.id}`,
          category: 'Support Tickets',
          title: `${t.ticket_number}: ${t.subject}`,
          subtitle: t.status,
          module: 'support',
        });
      }
    }

    if (category === 'all' || category === 'notes') {
      const notes = db.queryAll<{ id: number; title: string; note_type: string }>(
        `SELECT id, title, note_type FROM personal_notes
         WHERE employee_id = ? AND (lower(title) LIKE ? OR lower(content) LIKE ?)
         LIMIT 6`,
        [empId, pattern, pattern],
      );
      for (const n of notes) {
        results.push({
          id: `note-${n.id}`,
          category: 'Personal Records',
          title: n.title,
          subtitle: n.note_type,
          module: 'planner',
        });
      }
    }

    writeAuditLog(db, {
      userId: auth.userId,
      employeeId: empId,
      action: 'GLOBAL_SEARCH',
      entityType: 'search',
      entityId: category,
      details: { queryLength: q.length, resultCount: results.length },
      ipAddress: req.ip,
    });

    res.json({ results });
  });

  return router;
}
