import { Router } from 'express';
import type { AppDatabase } from '../db/database';
import { createAuthMiddleware, writeAuditLog } from '../middleware/auth';
import { nowIso } from '../utils/crypto';

const RESTRICTED_PROFILE_FIELDS = [
  'role',
  'designation',
  'department_id',
  'departmentId',
  'grade',
  'salary',
  'employee_code',
  'employment_type',
  'employment_status',
];

interface ManagerScope {
  departments: Array<{
    id: number;
    name: string;
    code: string;
    head_name: string;
    can_create_projects: number;
    can_approve_leaves: number;
    can_approve_attendance_corrections: number;
    can_view_project_budgets: number;
  }>;
  departmentIds: number[];
  teamIds: number[];
  teamLeaderIds: number[];
  employeeIds: number[];
  permissions: {
    canCreateProjects: boolean;
    canApproveLeaves: boolean;
    canApproveAttendanceCorrections: boolean;
    canViewProjectBudgets: boolean;
  };
}

function getAuthorizedManagerScope(db: AppDatabase, managerEmployeeId: number): ManagerScope {
  const departments = db.queryAll<ManagerScope['departments'][number]>(
    `SELECT d.id, d.name, d.code, d.head_name,
            md.can_create_projects, md.can_approve_leaves,
            md.can_approve_attendance_corrections, md.can_view_project_budgets
     FROM manager_departments md
     JOIN departments d ON d.id = md.department_id
     WHERE md.manager_employee_id = ?
     ORDER BY d.id ASC`,
    [managerEmployeeId],
  );

  const departmentIds = departments.map((d) => Number(d.id));
  if (departmentIds.length === 0) {
    return {
      departments: [],
      departmentIds: [],
      teamIds: [],
      teamLeaderIds: [],
      employeeIds: [],
      permissions: {
        canCreateProjects: false,
        canApproveLeaves: false,
        canApproveAttendanceCorrections: false,
        canViewProjectBudgets: false,
      },
    };
  }

  const deptPlaceholders = departmentIds.map(() => '?').join(',');
  const teams = db.queryAll<{ id: number; leader_employee_id: number }>(
    `SELECT id, leader_employee_id FROM teams WHERE department_id IN (${deptPlaceholders})`,
    departmentIds,
  );
  const employees = db.queryAll<{ id: number }>(
    `SELECT id FROM employees WHERE department_id IN (${deptPlaceholders})`,
    departmentIds,
  );

  return {
    departments,
    departmentIds,
    teamIds: teams.map((t) => Number(t.id)),
    teamLeaderIds: Array.from(new Set(teams.map((t) => Number(t.leader_employee_id)))),
    employeeIds: employees.map((e) => Number(e.id)),
    permissions: {
      canCreateProjects: departments.some((d) => Boolean(d.can_create_projects)),
      canApproveLeaves: departments.some((d) => Boolean(d.can_approve_leaves)),
      canApproveAttendanceCorrections: departments.some((d) => Boolean(d.can_approve_attendance_corrections)),
      canViewProjectBudgets: departments.some((d) => Boolean(d.can_view_project_budgets)),
    },
  };
}

function inList(ids: number[]): { sql: string; params: number[] } {
  if (ids.length === 0) return { sql: '(-1)', params: [] };
  return { sql: `(${ids.map(() => '?').join(',')})`, params: ids };
}

function resolveDateRange(range: string, customStart?: string, customEnd?: string): { start: string; end: string } {
  const now = new Date();
  const end = customEnd && /^\d{4}-\d{2}-\d{2}$/.test(customEnd) ? customEnd : now.toISOString().slice(0, 10);
  if (range === 'custom' && customStart && /^\d{4}-\d{2}-\d{2}$/.test(customStart)) {
    return { start: customStart, end };
  }
  const d = new Date(now);
  if (range === 'today') {
    return { start: now.toISOString().slice(0, 10), end: now.toISOString().slice(0, 10) };
  }
  if (range === 'week') {
    d.setDate(d.getDate() - 7);
    return { start: d.toISOString().slice(0, 10), end };
  }
  if (range === 'quarter') {
    d.setDate(d.getDate() - 90);
    return { start: d.toISOString().slice(0, 10), end };
  }
  // Default: month
  d.setDate(d.getDate() - 30);
  return { start: d.toISOString().slice(0, 10), end };
}

function logTaskActivity(
  db: AppDatabase,
  taskId: number,
  actorEmpId: number | null,
  actorName: string,
  action: string,
  details: string,
): void {
  db.run(
    `INSERT INTO task_activity_logs (task_id, actor_employee_id, actor_name, action, details, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [taskId, actorEmpId, actorName, action, details, nowIso()],
  );
}

export function createManagerRoutes(db: AppDatabase): Router {
  const router = Router();
  const { requireManager } = createAuthMiddleware(db);

  router.use(requireManager);

  // Explicit RBAC security blocks on restricted actions
  router.get('/payroll', (_req, res) => {
    res.status(403).json({ message: 'Forbidden: Unrestricted salary and payroll data is restricted to Employee & Finance.' });
  });
  router.put('/payroll/:id', (_req, res) => {
    res.status(403).json({ message: 'Forbidden: Managers cannot modify employee payroll or salary records.' });
  });
  router.post('/accounts', (_req, res) => {
    res.status(403).json({ message: 'Forbidden: Managers cannot create CEO, HR, or privileged role accounts.' });
  });
  router.put('/attendance/:id', (_req, res) => {
    res.status(403).json({ message: 'Forbidden: Original attendance records are immutable. Review correction requests instead.' });
  });

  // =========================================================
  // 1. OVERVIEW, SEARCH & PREFERENCES
  // =========================================================

  router.get('/overview', (req, res) => {
    const auth = req.auth!;
    const mgrEmpId = auth.employeeId!;
    const scope = getAuthorizedManagerScope(db, mgrEmpId);
    const range = String(req.query.range ?? 'month');
    const { start, end } = resolveDateRange(
      range,
      req.query.startDate ? String(req.query.startDate) : undefined,
      req.query.endDate ? String(req.query.endDate) : undefined,
    );

    const deptIn = inList(scope.departmentIds);
    const empIn = inList(scope.employeeIds);
    const teamIn = inList(scope.teamIds);
    const today = new Date().toISOString().slice(0, 10);

    const mgrProfile = db.queryOne<Record<string, any>>(
      `SELECT e.*, d.name AS department_name FROM employees e
       JOIN departments d ON d.id = e.department_id WHERE e.id = ?`,
      [mgrEmpId],
    );

    const employees = db.queryAll<{ id: number; full_name: string }>(
      `SELECT e.id, e.full_name FROM employees e
       JOIN users u ON u.id = e.user_id
       WHERE e.department_id IN ${deptIn.sql} AND u.role IN ('employee', 'team_leader')`,
      deptIn.params,
    );

    const projects = db.queryAll<Record<string, any>>(
      `SELECT p.*, tp.is_delayed FROM projects p
       LEFT JOIN team_projects tp ON tp.project_id = p.id
       WHERE p.department_id IN ${deptIn.sql}`,
      deptIn.params,
    );

    const tasks = db.queryAll<Record<string, any>>(
      `SELECT t.*, e.full_name AS employee_name, td.expected_duration_hours
       FROM tasks t
       JOIN employees e ON e.id = t.employee_id
       LEFT JOIN task_tl_details td ON td.task_id = t.id
       WHERE t.department_id IN ${deptIn.sql} AND t.assigned_date <= ?`,
      [...deptIn.params, end],
    );

    const completedTasks = tasks.filter((t) => t.status === 'Completed').length;
    const overdueTasks = tasks.filter((t) => t.status === 'Overdue' || (t.status !== 'Completed' && t.due_date < today)).length;
    const pendingLeaves =
      db.queryOne<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM leave_applications WHERE employee_id IN ${empIn.sql} AND status = 'Pending'`,
        empIn.params,
      )?.cnt ?? 0;

    const openIssues =
      db.queryOne<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM team_issues WHERE team_id IN ${teamIn.sql} AND status NOT IN ('Resolved', 'Closed')`,
        teamIn.params,
      )?.cnt ?? 0;

    const attendanceRows = db.queryAll<{ attendance_date: string; employee_id: number; total_work_minutes: number; status: string }>(
      `SELECT attendance_date, employee_id, total_work_minutes, status
       FROM attendance_records
       WHERE employee_id IN ${empIn.sql} AND attendance_date BETWEEN ? AND ?
       ORDER BY attendance_date ASC`,
      [...empIn.params, start, end],
    );

    const todayAttendance = attendanceRows.filter((a) => a.attendance_date === today).length;
    const deptPerfScore =
      tasks.length > 0
        ? Math.round(tasks.reduce((s, t) => s + Number(t.progress_percent || 0), 0) / tasks.length)
        : 0;

    // Group attendance trends by date
    const attByDate = new Map<string, { date: string; count: number; hours: number }>();
    for (const a of attendanceRows) {
      const entry = attByDate.get(a.attendance_date) ?? { date: a.attendance_date, count: 0, hours: 0 };
      entry.count += 1;
      entry.hours = Number((entry.hours + Number(a.total_work_minutes || 0) / 60).toFixed(1));
      attByDate.set(a.attendance_date, entry);
    }

    const workloadByEmployee = employees.map((emp) => {
      const empTasks = tasks.filter((t) => t.employee_id === emp.id && t.status !== 'Completed');
      const allocatedHours = empTasks.reduce((s, t) => s + Number(t.expected_duration_hours ?? 8), 0);
      return {
        employeeId: emp.id,
        fullName: emp.full_name,
        pendingTasks: empTasks.length,
        allocatedHours,
      };
    });

    const deptGoals = db.queryAll(
      `SELECT * FROM department_goals WHERE department_id IN ${deptIn.sql} ORDER BY deadline ASC`,
      deptIn.params,
    );

    const pref = db.queryOne<{ theme_mode: string }>('SELECT theme_mode FROM manager_preferences WHERE employee_id = ?', [
      mgrEmpId,
    ]);
    const notifications = db.queryAll('SELECT * FROM notifications WHERE employee_id = ? ORDER BY created_at DESC LIMIT 8', [
      mgrEmpId,
    ]);

    res.json({
      manager: { ...mgrProfile, currentDate: today },
      departments: scope.departments,
      permissions: scope.permissions,
      dateRange: { range, start, end },
      themeMode: pref?.theme_mode ?? 'light',
      summaryCards: {
        totalEmployees: employees.length,
        totalTeamLeaders: scope.teamLeaderIds.length,
        activeProjects: projects.filter((p) => ['Active', 'In Progress', 'Planning', 'Under Review'].includes(p.status)).length,
        completedProjects: projects.filter((p) => p.status === 'Completed').length,
        pendingProjects: projects.filter((p) => ['Planning', 'Not Started', 'On Hold'].includes(p.status)).length,
        totalAssignedTasks: tasks.length,
        completedTasks,
        overdueTasks,
        attendanceSummaryCount: todayAttendance,
        pendingLeaveRequests: Number(pendingLeaves),
        departmentPerformanceScore: deptPerfScore,
        openDepartmentIssues: Number(openIssues),
      },
      charts: {
        attendanceTrends: Array.from(attByDate.values()).slice(-10),
        projectStatus: projects.map((p) => ({ name: p.name, progress: Number(p.progress_percent), status: p.status })),
        taskCompletion: {
          completed: completedTasks,
          inProgress: tasks.filter((t) => t.status === 'In Progress').length,
          review: tasks.filter((t) => ['Submitted', 'Under Review'].includes(t.status)).length,
          overdue: overdueTasks,
        },
        workloadDistribution: workloadByEmployee,
        departmentGoals: deptGoals,
      },
      notifications,
    });
  });

  router.put('/preferences', (req, res) => {
    const themeMode = req.body?.themeMode === 'dark' ? 'dark' : 'light';
    db.run(
      `INSERT INTO manager_preferences (employee_id, theme_mode, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(employee_id) DO UPDATE SET theme_mode = excluded.theme_mode, updated_at = excluded.updated_at`,
      [req.auth!.employeeId!, themeMode, nowIso()],
    );
    res.json({ themeMode });
  });

  router.get('/search', (req, res) => {
    const scope = getAuthorizedManagerScope(db, req.auth!.employeeId!);
    const q = String(req.query.q ?? '').trim().toLowerCase();
    if (!q) {
      res.json({ results: [] });
      return;
    }

    const pattern = `%${q}%`;
    const deptIn = inList(scope.departmentIds);
    const teamIn = inList(scope.teamIds);
    const results: Array<{ id: string; category: string; title: string; subtitle: string; module: string }> = [];

    const emps = db.queryAll<{ id: number; full_name: string; designation: string }>(
      `SELECT id, full_name, designation FROM employees WHERE department_id IN ${deptIn.sql} AND (lower(full_name) LIKE ? OR lower(designation) LIKE ?) LIMIT 6`,
      [...deptIn.params, pattern, pattern],
    );
    for (const e of emps) {
      results.push({ id: `emp-${e.id}`, category: 'Employee', title: e.full_name, subtitle: e.designation, module: 'employees' });
    }

    const prjs = db.queryAll<{ id: number; code: string; name: string; status: string }>(
      `SELECT id, code, name, status FROM projects WHERE department_id IN ${deptIn.sql} AND (lower(name) LIKE ? OR lower(code) LIKE ?) LIMIT 6`,
      [...deptIn.params, pattern, pattern],
    );
    for (const p of prjs) {
      results.push({ id: `prj-${p.id}`, category: 'Project', title: `${p.code}: ${p.name}`, subtitle: p.status, module: 'projects' });
    }

    const tsks = db.queryAll<{ id: number; task_code: string; title: string; status: string }>(
      `SELECT id, task_code, title, status FROM tasks WHERE department_id IN ${deptIn.sql} AND (lower(title) LIKE ? OR lower(task_code) LIKE ?) LIMIT 6`,
      [...deptIn.params, pattern, pattern],
    );
    for (const t of tsks) {
      results.push({ id: `tsk-${t.id}`, category: 'Task', title: `${t.task_code}: ${t.title}`, subtitle: t.status, module: 'tasks' });
    }

    const iss = db.queryAll<{ id: number; title: string; status: string }>(
      `SELECT id, title, status FROM team_issues WHERE team_id IN ${teamIn.sql} AND lower(title) LIKE ? LIMIT 6`,
      [...teamIn.params, pattern],
    );
    for (const i of iss) {
      results.push({ id: `iss-${i.id}`, category: 'Issue', title: i.title, subtitle: i.status, module: 'issues' });
    }

    res.json({ results });
  });

  // =========================================================
  // 2. DEPARTMENT, TEAM LEADERS & EMPLOYEE MONITORING
  // =========================================================

  router.get('/department', (req, res) => {
    const scope = getAuthorizedManagerScope(db, req.auth!.employeeId!);
    const deptIn = inList(scope.departmentIds);
    const teamIn = inList(scope.teamIds);

    const details = db.queryAll(`SELECT * FROM department_details WHERE department_id IN ${deptIn.sql}`, deptIn.params);
    const goals = db.queryAll(`SELECT * FROM department_goals WHERE department_id IN ${deptIn.sql} ORDER BY deadline ASC`, deptIn.params);
    const teams = db.queryAll(`SELECT t.*, e.full_name AS leader_name FROM teams t JOIN employees e ON e.id = t.leader_employee_id WHERE t.id IN ${teamIn.sql}`, teamIn.params);
    const announcements = db.queryAll(
      `SELECT * FROM announcements WHERE department_id IN ${deptIn.sql} OR scope = 'Company' ORDER BY published_at DESC LIMIT 10`,
      deptIn.params,
    );
    res.json({ departments: scope.departments, details, goals, teams, announcements });
  });

  router.put('/department', (req, res) => {
    const scope = getAuthorizedManagerScope(db, req.auth!.employeeId!);
    const deptId = Number(req.body?.departmentId || scope.departmentIds[0]);
    if (!scope.departmentIds.includes(deptId)) {
      res.status(403).json({ message: 'Forbidden: Cannot update a department outside your assigned scope.' });
      return;
    }

    const mission = String(req.body?.mission ?? '').trim();
    const targets = Array.isArray(req.body?.targets) ? req.body.targets : [];
    const status = String(req.body?.status ?? 'Active').trim();

    db.run(
      `INSERT INTO department_details (department_id, mission, targets_json, status, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(department_id) DO UPDATE SET mission = excluded.mission, targets_json = excluded.targets_json, status = excluded.status, updated_at = excluded.updated_at`,
      [deptId, mission, JSON.stringify(targets), status, nowIso()],
    );
    writeAuditLog(db, {
      userId: req.auth!.userId,
      employeeId: req.auth!.employeeId,
      action: 'MGR_DEPARTMENT_UPDATED',
      entityType: 'department',
      entityId: deptId,
      details: { status },
      ipAddress: req.ip,
    });
    res.json({ message: 'Permitted department overview & targets updated.' });
  });

  router.get('/team-leaders', (req, res) => {
    const scope = getAuthorizedManagerScope(db, req.auth!.employeeId!);
    const teamIn = inList(scope.teamIds);
    const deptIn = inList(scope.departmentIds);

    const teams = db.queryAll<Record<string, any>>(
      `SELECT t.*, e.id AS tl_employee_id, e.full_name AS tl_name, e.employee_code AS tl_code,
              e.designation AS tl_designation, e.work_email AS tl_email, e.work_location AS tl_location
       FROM teams t
       JOIN employees e ON e.id = t.leader_employee_id
       WHERE t.id IN ${teamIn.sql}`,
      teamIn.params,
    );

    const enriched = teams.map((team) => {
      const members = db.queryAll<{ employee_id: number }>(
        'SELECT employee_id FROM team_members WHERE team_id = ?',
        [team.id],
      );
      const mIds = members.map((m) => Number(m.employee_id));
      const mIn = inList(mIds);
      const tsks = db.queryAll<{ status: string; progress_percent: number }>(
        `SELECT status, progress_percent FROM tasks WHERE employee_id IN ${mIn.sql}`,
        mIn.params,
      );
      const prjs = db.queryAll<{ progress_percent: number }>(
        `SELECT p.progress_percent FROM projects p JOIN team_projects tp ON tp.project_id = p.id WHERE tp.team_id = ?`,
        [team.id],
      );
      const goals = db.queryAll<{ current_progress: number }>('SELECT current_progress FROM team_goals WHERE team_id = ?', [
        team.id,
      ]);
      const openIssues =
        db.queryOne<{ cnt: number }>(
          "SELECT COUNT(*) AS cnt FROM team_issues WHERE team_id = ? AND status NOT IN ('Resolved','Closed')",
          [team.id],
        )?.cnt ?? 0;

      const avgProj = prjs.length > 0 ? Math.round(prjs.reduce((s, p) => s + Number(p.progress_percent), 0) / prjs.length) : 0;
      const avgGoal = goals.length > 0 ? Math.round(goals.reduce((s, g) => s + Number(g.current_progress), 0) / goals.length) : 0;
      const avgProd = tsks.length > 0 ? Math.round(tsks.reduce((s, t) => s + Number(t.progress_percent), 0) / tsks.length) : 0;

      return {
        ...team,
        memberCount: mIds.length,
        tasksCompleted: tsks.filter((t) => t.status === 'Completed').length,
        tasksPending: tsks.filter((t) => t.status !== 'Completed').length,
        projectProgress: avgProj,
        teamProductivity: avgProd,
        goalAchievement: avgGoal,
        openIssues: Number(openIssues),
      };
    });

    const reports = db.queryAll(
      `SELECT tr.*, t.name AS team_name FROM team_reports tr JOIN teams t ON t.id = tr.team_id
       WHERE tr.team_id IN ${teamIn.sql} ORDER BY tr.created_at DESC`,
      teamIn.params,
    );
    const feedback = db.queryAll(
      `SELECT tlf.*, e.full_name AS tl_name FROM team_leader_feedback tlf
       JOIN employees e ON e.id = tlf.team_leader_employee_id
       WHERE tlf.department_id IN ${deptIn.sql} ORDER BY tlf.created_at DESC`,
      deptIn.params,
    );

    res.json({ teamLeaders: enriched, teamReports: reports, feedback });
  });

  router.post('/team-leaders/:tlId/feedback', (req, res) => {
    const auth = req.auth!;
    const scope = getAuthorizedManagerScope(db, auth.employeeId!);
    const tlId = Number(req.params.tlId);

    if (!scope.teamLeaderIds.includes(tlId)) {
      res.status(403).json({ message: 'Forbidden: Team Leader does not belong to your assigned department.' });
      return;
    }

    const feedbackType = String(req.body?.feedbackType ?? 'Feedback').trim();
    const title = String(req.body?.title ?? '').trim();
    const content = String(req.body?.content ?? '').trim();
    if (!title || !content || !['Feedback', 'Responsibility', 'Target', 'Escalation'].includes(feedbackType)) {
      res.status(400).json({ message: 'Valid feedback type, title, and content are required.' });
      return;
    }

    const ins = db.run(
      `INSERT INTO team_leader_feedback (department_id, team_leader_employee_id, manager_employee_id, feedback_type, title, content, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [scope.departmentIds[0], tlId, auth.employeeId!, feedbackType, title, content, nowIso()],
    );

    db.run(
      `INSERT INTO notifications (employee_id, type, title, message, link_module, is_read, created_at)
       VALUES (?, 'Manager Feedback', ?, ?, 'notifications', 0, ?)`,
      [tlId, `Manager ${feedbackType}: ${title}`, content, nowIso()],
    );

    res.status(201).json({ item: db.queryOne('SELECT * FROM team_leader_feedback WHERE id = ?', [ins.lastInsertRowid]) });
  });

  router.post('/team-leaders/reports/:reportId/feedback', (req, res) => {
    const scope = getAuthorizedManagerScope(db, req.auth!.employeeId!);
    const reportId = Number(req.params.reportId);
    const feedback = String(req.body?.feedback ?? '').trim();

    const rep = db.queryOne<{ id: number; team_id: number }>('SELECT id, team_id FROM team_reports WHERE id = ?', [
      reportId,
    ]);
    if (!rep || !scope.teamIds.includes(rep.team_id)) {
      res.status(403).json({ message: 'Forbidden: Team report is outside your assigned department.' });
      return;
    }
    if (!feedback) {
      res.status(400).json({ message: 'Feedback comment is required.' });
      return;
    }

    db.run('UPDATE team_reports SET manager_feedback = ? WHERE id = ?', [feedback, reportId]);
    res.json({ report: db.queryOne('SELECT * FROM team_reports WHERE id = ?', [reportId]) });
  });

  router.get('/employees', (req, res) => {
    const scope = getAuthorizedManagerScope(db, req.auth!.employeeId!);
    const deptIn = inList(scope.departmentIds);
    const q = String(req.query.q ?? '').trim().toLowerCase();

    // Strictly exclude confidential HR/salary fields (personal_email, dob, address, emergency contacts, payroll)
    const rows = db.queryAll<Record<string, any>>(
      `SELECT e.id, e.employee_code, e.full_name, e.designation, e.work_email,
              e.joining_date, e.reporting_manager_name, e.work_location, e.employment_status,
              d.name AS department_name, u.role AS system_role,
              t.name AS assigned_team_name, tl.full_name AS assigned_team_leader
       FROM employees e
       JOIN users u ON u.id = e.user_id
       JOIN departments d ON d.id = e.department_id
       LEFT JOIN team_members tm ON tm.employee_id = e.id
       LEFT JOIN teams t ON t.id = tm.team_id
       LEFT JOIN employees tl ON tl.id = t.leader_employee_id
       WHERE e.department_id IN ${deptIn.sql} AND u.role IN ('employee', 'team_leader')
       ORDER BY e.full_name ASC`,
      deptIn.params,
    );

    const filtered = rows.filter(
      (r) =>
        !q ||
        String(r.full_name).toLowerCase().includes(q) ||
        String(r.designation).toLowerCase().includes(q) ||
        String(r.employee_code).toLowerCase().includes(q),
    );

    res.json({ employees: filtered });
  });

  router.get('/employees/:employeeId', (req, res) => {
    const scope = getAuthorizedManagerScope(db, req.auth!.employeeId!);
    const targetEmpId = Number(req.params.employeeId);
    if (!scope.employeeIds.includes(targetEmpId)) {
      res.status(403).json({
        message: 'Forbidden: Employee does not belong to your assigned department.',
      });
      return;
    }

    const employee = db.queryOne(
      `SELECT e.id, e.employee_code, e.full_name, e.designation, e.work_email, e.joining_date,
              e.reporting_manager_name, e.work_location, e.employment_status, d.name AS department_name
       FROM employees e JOIN departments d ON d.id = e.department_id WHERE e.id = ?`,
      [targetEmpId],
    );
    const tasks = db.queryAll('SELECT id, task_code, title, priority, status, due_date, progress_percent FROM tasks WHERE employee_id = ?', [
      targetEmpId,
    ]);
    const projects = db.queryAll(
      `SELECT p.code, p.name, p.status, p.progress_percent, pm.role_in_project
       FROM project_members pm JOIN projects p ON p.id = pm.project_id WHERE pm.employee_id = ?`,
      [targetEmpId],
    );
    const attendance = db.queryAll(
      'SELECT attendance_date, reported_login_time, reported_logout_time, total_work_minutes, status FROM attendance_records WHERE employee_id = ? ORDER BY attendance_date DESC LIMIT 10',
      [targetEmpId],
    );
    const leaves = db.queryAll(
      'SELECT category, start_date, end_date, total_days, status FROM leave_applications WHERE employee_id = ? ORDER BY created_at DESC LIMIT 8',
      [targetEmpId],
    );
    const reviews = db.queryAll(
      'SELECT review_period, reviewer_name, manager_feedback, development_recommendations, status FROM performance_reviews WHERE employee_id = ?',
      [targetEmpId],
    );

    res.json({ employee, tasks, projects, attendance, leaves, reviews });
  });

  // =========================================================
  // 3. PROJECTS & TASKS (WITH ACTIVITY HISTORY)
  // =========================================================

  router.get('/projects', (req, res) => {
    const scope = getAuthorizedManagerScope(db, req.auth!.employeeId!);
    const deptIn = inList(scope.departmentIds);

    const projects = db.queryAll<Record<string, any>>(
      `SELECT p.*, d.name AS department_name, tp.team_id, tp.objectives, tp.priority AS mgr_priority, tp.is_delayed,
              t.name AS team_name, tl.full_name AS team_leader_name
       FROM projects p
       JOIN departments d ON d.id = p.department_id
       LEFT JOIN team_projects tp ON tp.project_id = p.id
       LEFT JOIN teams t ON t.id = tp.team_id
       LEFT JOIN employees tl ON tl.id = t.leader_employee_id
       WHERE p.department_id IN ${deptIn.sql}
       ORDER BY p.start_date DESC`,
      deptIn.params,
    );

    const prjIds = projects.map((p) => Number(p.id));
    const prjIn = inList(prjIds);
    const milestones = db.queryAll(`SELECT * FROM project_milestones WHERE project_id IN ${prjIn.sql} ORDER BY due_date ASC`, prjIn.params);
    const members = db.queryAll(
      `SELECT pm.*, e.full_name, e.designation FROM project_members pm JOIN employees e ON e.id = pm.employee_id WHERE pm.project_id IN ${prjIn.sql}`,
      prjIn.params,
    );
    const risks = db.queryAll(
      `SELECT ti.* FROM team_issues ti WHERE ti.project_id IN ${prjIn.sql} ORDER BY ti.created_at DESC`,
      prjIn.params,
    );

    res.json({ projects, milestones, members, risks, canCreateProjects: scope.permissions.canCreateProjects });
  });

  router.post('/projects', (req, res) => {
    const auth = req.auth!;
    const scope = getAuthorizedManagerScope(db, auth.employeeId!);
    if (!scope.permissions.canCreateProjects) {
      res.status(403).json({ message: 'Forbidden: Project creation permission not granted.' });
      return;
    }

    const deptId = Number(req.body?.departmentId || scope.departmentIds[0]);
    const teamId = req.body?.teamId ? Number(req.body.teamId) : scope.teamIds[0];
    if (!scope.departmentIds.includes(deptId) || (teamId && !scope.teamIds.includes(teamId))) {
      res.status(403).json({ message: 'Forbidden: Project and team must belong to your assigned department.' });
      return;
    }

    const name = String(req.body?.name ?? '').trim();
    const description = String(req.body?.description ?? '').trim();
    const code = String(req.body?.code ?? '').trim() || `BGG-PRJ-${Math.floor(400 + Math.random() * 500)}`;
    const objectives = String(req.body?.objectives ?? '').trim();
    const startDate = String(req.body?.startDate ?? '').trim();
    const endDate = String(req.body?.endDate ?? '').trim();
    const priority = String(req.body?.priority ?? 'High').trim();
    const status = String(req.body?.status ?? 'Planning').trim();
    const milestoneTitle = String(req.body?.milestoneTitle ?? '').trim();
    const deliverables = String(req.body?.deliverables ?? '').trim();

    if (!name || !description || !startDate || !endDate) {
      res.status(400).json({ message: 'Project name, description, start date, and due date are required.' });
      return;
    }

    const createdId = db.transaction(() => {
      const ins = db.run(
        `INSERT INTO projects (code, name, description, department_id, manager_name, start_date, end_date, status, progress_percent)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)`,
        [code, name, description, deptId, auth.fullName, startDate, endDate, status],
        false,
      );
      if (teamId) {
        db.run(
          `INSERT INTO team_projects (project_id, team_id, objectives, priority, created_by_employee_id, is_delayed)
           VALUES (?, ?, ?, ?, ?, 0)`,
          [ins.lastInsertRowid, teamId, objectives, priority, auth.employeeId!],
          false,
        );
      }
      if (milestoneTitle) {
        db.run(
          `INSERT INTO project_milestones (project_id, title, due_date, status, deliverables)
           VALUES (?, ?, ?, 'In Progress', ?)`,
          [ins.lastInsertRowid, milestoneTitle, endDate, deliverables],
          false,
        );
      }
      return ins.lastInsertRowid;
    });

    writeAuditLog(db, {
      userId: auth.userId,
      employeeId: auth.employeeId,
      action: 'MGR_PROJECT_CREATED',
      entityType: 'project',
      entityId: createdId,
      details: { code, name, deptId },
      ipAddress: req.ip,
    });

    res.status(201).json({ project: db.queryOne('SELECT * FROM projects WHERE id = ?', [createdId]) });
  });

  router.patch('/projects/:projectId', (req, res) => {
    const auth = req.auth!;
    const scope = getAuthorizedManagerScope(db, auth.employeeId!);
    const projectId = Number(req.params.projectId);
    const prj = db.queryOne<{ id: number; department_id: number }>('SELECT id, department_id FROM projects WHERE id = ?', [
      projectId,
    ]);
    if (!prj || !scope.departmentIds.includes(prj.department_id)) {
      res.status(403).json({ message: 'Forbidden: Project outside your assigned department.' });
      return;
    }

    const status = req.body?.status ? String(req.body.status) : null;
    const progress = req.body?.progressPercent !== undefined ? Math.min(100, Math.max(0, Number(req.body.progressPercent))) : null;
    const nextProgress = status === 'Completed' ? 100 : progress;

    db.run(
      'UPDATE projects SET status = COALESCE(?, status), progress_percent = COALESCE(?, progress_percent) WHERE id = ?',
      [status, nextProgress, projectId],
    );
    if (req.body?.isDelayed !== undefined) {
      db.run('UPDATE team_projects SET is_delayed = ? WHERE project_id = ?', [req.body.isDelayed ? 1 : 0, projectId]);
    }

    writeAuditLog(db, {
      userId: auth.userId,
      employeeId: auth.employeeId,
      action: status === 'Completed' ? 'MGR_PROJECT_CLOSED' : 'MGR_PROJECT_UPDATED',
      entityType: 'project',
      entityId: projectId,
      details: { status, nextProgress },
      ipAddress: req.ip,
    });

    res.json({ project: db.queryOne('SELECT * FROM projects WHERE id = ?', [projectId]) });
  });

  router.get('/tasks', (req, res) => {
    const scope = getAuthorizedManagerScope(db, req.auth!.employeeId!);
    const deptIn = inList(scope.departmentIds);

    const tasks = db.queryAll(
      `SELECT t.*, e.full_name AS employee_name, e.employee_code, p.name AS project_name,
              td.expected_duration_hours, td.instructions, td.attachment_name
       FROM tasks t
       JOIN employees e ON e.id = t.employee_id
       LEFT JOIN projects p ON p.id = t.project_id
       LEFT JOIN task_tl_details td ON td.task_id = t.id
       WHERE t.department_id IN ${deptIn.sql}
       ORDER BY t.due_date ASC`,
      deptIn.params,
    );

    const activity = db.queryAll(
      `SELECT tal.* FROM task_activity_logs tal
       JOIN tasks t ON t.id = tal.task_id
       WHERE t.department_id IN ${deptIn.sql}
       ORDER BY tal.created_at DESC`,
      deptIn.params,
    );

    res.json({ tasks, activity });
  });

  router.post('/tasks', (req, res) => {
    const auth = req.auth!;
    const scope = getAuthorizedManagerScope(db, auth.employeeId!);
    const employeeId = Number(req.body?.employeeId);
    if (!scope.employeeIds.includes(employeeId)) {
      res.status(403).json({ message: 'Forbidden: Assignee must belong to your assigned department.' });
      return;
    }

    const title = String(req.body?.title ?? '').trim();
    const description = String(req.body?.description ?? '').trim();
    const priority = String(req.body?.priority ?? 'High').trim();
    const dueDate = String(req.body?.dueDate ?? '').trim();
    const deliverables = String(req.body?.deliverables ?? '').trim();
    const projectId = req.body?.projectId ? Number(req.body.projectId) : null;
    const attachmentName = String(req.body?.attachmentName ?? '').trim();

    if (!title || !description || !dueDate || !deliverables || !['Low', 'Medium', 'High', 'Critical'].includes(priority)) {
      res.status(400).json({ message: 'Title, description, valid priority, due date, and deliverables are required.' });
      return;
    }

    const emp = db.queryOne<{ department_id: number; full_name: string }>('SELECT department_id, full_name FROM employees WHERE id = ?', [
      employeeId,
    ])!;
    const taskCode = `TASK-${Math.floor(600 + Math.random() * 9000)}`;
    const ts = nowIso();
    const today = ts.slice(0, 10);

    const taskId = db.transaction(() => {
      const ins = db.run(
        `INSERT INTO tasks (
          task_code, employee_id, project_id, department_id, title, description,
          assigned_by, assigned_date, start_date, due_date, priority, status,
          progress_percent, expected_deliverables, manager_feedback, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'New', 0, ?, '', ?)`,
        [taskCode, employeeId, projectId, emp.department_id, title, description, auth.fullName, today, today, dueDate, priority, deliverables, ts],
        false,
      );
      if (scope.teamIds.length > 0) {
        db.run(
          `INSERT INTO task_tl_details (task_id, team_id, attachment_name, tl_status) VALUES (?, ?, ?, 'Assigned')`,
          [ins.lastInsertRowid, scope.teamIds[0], attachmentName],
          false,
        );
      }
      db.run(
        `INSERT INTO notifications (employee_id, type, title, message, link_module, is_read, created_at)
         VALUES (?, 'New Task', ?, ?, 'tasks', 0, ?)`,
        [employeeId, `Manager Task Assigned: ${taskCode}`, `${auth.fullName} assigned "${title}" (Due ${dueDate}).`, ts],
        false,
      );
      return ins.lastInsertRowid;
    });

    logTaskActivity(db, taskId, auth.employeeId, auth.fullName, 'TASK_CREATED_AND_ASSIGNED', `Assigned ${taskCode} to ${emp.full_name} (${priority})`);

    res.status(201).json({ task: db.queryOne('SELECT * FROM tasks WHERE id = ?', [taskId]) });
  });

  router.patch('/tasks/:taskId', (req, res) => {
    const auth = req.auth!;
    const scope = getAuthorizedManagerScope(db, auth.employeeId!);
    const taskId = Number(req.params.taskId);
    const task = db.queryOne<{ id: number; department_id: number; employee_id: number; task_code: string }>(
      'SELECT id, department_id, employee_id, task_code FROM tasks WHERE id = ?',
      [taskId],
    );
    if (!task || !scope.departmentIds.includes(task.department_id)) {
      res.status(403).json({ message: 'Forbidden: Task outside your assigned department.' });
      return;
    }

    const action = String(req.body?.action ?? 'update');
    const ts = nowIso();
    if (action === 'reassign') {
      const nextEmp = Number(req.body?.employeeId);
      if (!scope.employeeIds.includes(nextEmp)) {
        res.status(403).json({ message: 'Forbidden: Cannot reassign task outside assigned department.' });
        return;
      }
      db.run('UPDATE tasks SET employee_id = ?, updated_at = ? WHERE id = ?', [nextEmp, ts, taskId]);
      logTaskActivity(db, taskId, auth.employeeId, auth.fullName, 'TASK_REASSIGNED', `Reassigned ${task.task_code} to employee #${nextEmp}`);
    } else if (action === 'approve' || action === 'request_corrections') {
      const comments = String(req.body?.comments ?? '').trim();
      const nextStatus = action === 'approve' ? 'Completed' : 'Rework Required';
      const nextPct = action === 'approve' ? 100 : 75;
      db.run('UPDATE tasks SET status = ?, progress_percent = ?, manager_feedback = ?, updated_at = ? WHERE id = ?', [
        nextStatus,
        nextPct,
        comments || nextStatus,
        ts,
        taskId,
      ]);
      logTaskActivity(
        db,
        taskId,
        auth.employeeId,
        auth.fullName,
        action === 'approve' ? 'TASK_APPROVED_COMPLETED' : 'TASK_CORRECTIONS_REQUESTED',
        comments || nextStatus,
      );
    } else {
      const priority = req.body?.priority ? String(req.body.priority) : null;
      const status = req.body?.status ? String(req.body.status) : null;
      const mappedStatus = status === 'To Do' ? 'New' : status === 'Blocked' ? 'On Hold' : status;
      db.run(
        'UPDATE tasks SET priority = COALESCE(?, priority), status = COALESCE(?, status), updated_at = ? WHERE id = ?',
        [priority, mappedStatus, ts, taskId],
      );
      logTaskActivity(db, taskId, auth.employeeId, auth.fullName, 'TASK_UPDATED', `Updated priority/status`);
    }

    res.json({ task: db.queryOne('SELECT * FROM tasks WHERE id = ?', [taskId]) });
  });

  // =========================================================
  // 4. ATTENDANCE & LEAVE MONITORING
  // =========================================================

  router.get('/attendance', (req, res) => {
    const scope = getAuthorizedManagerScope(db, req.auth!.employeeId!);
    const empIn = inList(scope.employeeIds);

    const records = db.queryAll(
      `SELECT ar.*, e.full_name AS employee_name, e.employee_code, t.name AS team_name
       FROM attendance_records ar
       JOIN employees e ON e.id = ar.employee_id
       LEFT JOIN team_members tm ON tm.employee_id = e.id
       LEFT JOIN teams t ON t.id = tm.team_id
       WHERE ar.employee_id IN ${empIn.sql}
       ORDER BY ar.attendance_date DESC LIMIT 120`,
      empIn.params,
    );

    const corrections = db.queryAll(
      `SELECT ac.*, e.full_name AS employee_name, e.employee_code,
              ar.reported_login_time AS original_login_time, ar.reported_logout_time AS original_logout_time
       FROM attendance_corrections ac
       JOIN employees e ON e.id = ac.employee_id
       LEFT JOIN attendance_records ar ON ar.id = ac.attendance_id
       WHERE ac.employee_id IN ${empIn.sql}
       ORDER BY ac.created_at DESC`,
      empIn.params,
    );

    const auditLogs = db.queryAll(
      `SELECT aal.*, e.full_name AS employee_name FROM attendance_audit_logs aal
       JOIN employees e ON e.id = aal.employee_id
       WHERE aal.employee_id IN ${empIn.sql} ORDER BY aal.created_at DESC LIMIT 30`,
      empIn.params,
    );

    res.json({
      records,
      corrections,
      auditLogs,
      canApproveCorrections: scope.permissions.canApproveAttendanceCorrections,
    });
  });

  router.post('/attendance/corrections/:id/review', (req, res) => {
    const auth = req.auth!;
    const scope = getAuthorizedManagerScope(db, auth.employeeId!);
    const corrId = Number(req.params.id);
    const decision = String(req.body?.decision ?? '').trim();
    const remarks = String(req.body?.remarks ?? '').trim();

    if (!scope.permissions.canApproveAttendanceCorrections) {
      res.status(403).json({ message: 'Forbidden: Attendance correction approval permission not granted.' });
      return;
    }

    const corr = db.queryOne<{
      id: number;
      employee_id: number;
      attendance_id: number | null;
      attendance_date: string;
      requested_login_time: string | null;
      requested_logout_time: string | null;
    }>('SELECT * FROM attendance_corrections WHERE id = ?', [corrId]);

    if (!corr || !scope.employeeIds.includes(corr.employee_id)) {
      res.status(403).json({ message: 'Forbidden: Correction request outside assigned department.' });
      return;
    }
    if (corr.employee_id === auth.employeeId) {
      res.status(403).json({ message: 'Forbidden: Managers cannot approve their own attendance corrections.' });
      return;
    }
    if (!['Approved', 'Rejected'].includes(decision)) {
      res.status(400).json({ message: 'Decision must be Approved or Rejected.' });
      return;
    }

    const ts = nowIso();
    db.transaction(() => {
      db.run(
        `UPDATE attendance_corrections SET status = ?, approver_name = ?, reviewed_at = ? WHERE id = ?`,
        [decision, `${auth.fullName} (${remarks || decision})`, ts, corrId],
        false,
      );

      db.run(
        `INSERT INTO attendance_audit_logs (attendance_id, employee_id, action, previous_data_json, new_data_json, actor_user_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          corr.attendance_id,
          corr.employee_id,
          `MGR_CORRECTION_${decision.toUpperCase()}`,
          JSON.stringify({
            requestedLogin: corr.requested_login_time,
            requestedLogout: corr.requested_logout_time,
          }),
          JSON.stringify({ decision, remarks, originalRecordPreserved: true }),
          auth.userId,
          ts,
        ],
        false,
      );
    });

    res.json({ correction: db.queryOne('SELECT * FROM attendance_corrections WHERE id = ?', [corrId]) });
  });

  router.get('/leaves', (req, res) => {
    const scope = getAuthorizedManagerScope(db, req.auth!.employeeId!);
    const empIn = inList(scope.employeeIds);

    const requests = db.queryAll(
      `SELECT la.*, e.full_name AS employee_name, e.employee_code, t.name AS team_name
       FROM leave_applications la
       JOIN employees e ON e.id = la.employee_id
       LEFT JOIN team_members tm ON tm.employee_id = e.id
       LEFT JOIN teams t ON t.id = tm.team_id
       WHERE la.employee_id IN ${empIn.sql}
       ORDER BY la.created_at DESC`,
      empIn.params,
    );

    res.json({ requests, canApproveLeaves: scope.permissions.canApproveLeaves });
  });

  router.post('/leaves/:id/review', (req, res) => {
    const auth = req.auth!;
    const scope = getAuthorizedManagerScope(db, auth.employeeId!);
    const leaveId = Number(req.params.id);
    const decision = String(req.body?.decision ?? '').trim();
    const comments = String(req.body?.comments ?? '').trim();

    const leave = db.queryOne<{ id: number; employee_id: number; category: string; total_days: number; status: string }>(
      'SELECT * FROM leave_applications WHERE id = ?',
      [leaveId],
    );
    if (!leave || !scope.employeeIds.includes(leave.employee_id)) {
      res.status(403).json({ message: 'Forbidden: Leave request outside assigned department.' });
      return;
    }
    if (leave.employee_id === auth.employeeId) {
      res.status(403).json({ message: 'Forbidden: Managers cannot approve their own leave requests.' });
      return;
    }
    if ((decision === 'Approved' || decision === 'Rejected') && !scope.permissions.canApproveLeaves) {
      res.status(403).json({ message: 'Forbidden: Delegated leave approval permission not granted.' });
      return;
    }
    if (!['Approved', 'Rejected', 'Forward to HR'].includes(decision)) {
      res.status(400).json({ message: 'Decision must be Approved, Rejected, or Forward to HR.' });
      return;
    }

    const ts = nowIso();
    const year = new Date().getFullYear();

    db.transaction(() => {
      if (decision === 'Forward to HR') {
        db.run(
          `UPDATE leave_applications SET approver_role = 'HR Review Requested', decision_notes = ?, updated_at = ? WHERE id = ?`,
          [`Forwarded to HR by ${auth.fullName}: ${comments}`, ts, leaveId],
          false,
        );
      } else {
        db.run(
          `UPDATE leave_applications SET status = ?, approver_name = ?, approver_role = 'Department Manager', decision_notes = ?, updated_at = ? WHERE id = ?`,
          [decision, auth.fullName, `${comments || decision} (Reviewed ${ts.slice(0, 10)})`, ts, leaveId],
          false,
        );
        if (leave.status === 'Pending') {
          if (decision === 'Approved') {
            db.run(
              `UPDATE leave_balances SET pending_days = MAX(0, pending_days - ?), used_days = used_days + ? WHERE employee_id = ? AND year = ? AND category = ?`,
              [leave.total_days, leave.total_days, leave.employee_id, year, leave.category],
              false,
            );
          } else {
            db.run(
              `UPDATE leave_balances SET pending_days = MAX(0, pending_days - ?) WHERE employee_id = ? AND year = ? AND category = ?`,
              [leave.total_days, leave.employee_id, year, leave.category],
              false,
            );
          }
        }
      }

      db.run(
        `INSERT INTO notifications (employee_id, type, title, message, link_module, is_read, created_at)
         VALUES (?, ?, ?, ?, 'leaves', 0, ?)`,
        [
          leave.employee_id,
          decision === 'Approved' ? 'Leave Approval' : 'Leave Update',
          `Leave Request ${decision}`,
          `${auth.fullName} updated your ${leave.category} request: ${comments || decision}`,
          ts,
        ],
        false,
      );
    });

    writeAuditLog(db, {
      userId: auth.userId,
      employeeId: auth.employeeId,
      action: `MGR_LEAVE_${decision.toUpperCase().replace(/\s+/g, '_')}`,
      entityType: 'leave_application',
      entityId: leaveId,
      details: { comments },
      ipAddress: req.ip,
    });

    res.json({ application: db.queryOne('SELECT * FROM leave_applications WHERE id = ?', [leaveId]) });
  });

  // =========================================================
  // 5. PERFORMANCE, WORKLOAD, MEETINGS, REPORTS, ISSUES, BUDGET
  // =========================================================

  router.get('/performance', (req, res) => {
    const scope = getAuthorizedManagerScope(db, req.auth!.employeeId!);
    const deptIn = inList(scope.departmentIds);
    const today = new Date().toISOString().slice(0, 10);

    const goals = db.queryAll(`SELECT * FROM department_goals WHERE department_id IN ${deptIn.sql} ORDER BY deadline ASC`, deptIn.params);
    const tasks = db.queryAll<{ status: string; due_date: string; employee_id: number }>(
      `SELECT status, due_date, employee_id FROM tasks WHERE department_id IN ${deptIn.sql}`,
      deptIn.params,
    );
    const projects = db.queryAll<{ status: string; progress_percent: number }>(
      `SELECT status, progress_percent FROM projects WHERE department_id IN ${deptIn.sql}`,
      deptIn.params,
    );

    const completedTasks = tasks.filter((t) => t.status === 'Completed').length;
    const overdueTasks = tasks.filter((t) => t.status !== 'Completed' && t.due_date < today).length;
    const taskCompletionRate = tasks.length > 0 ? Math.round((completedTasks / tasks.length) * 100) : 0;
    const deadlineCompliance = tasks.length > 0 ? Math.round(((tasks.length - overdueTasks) / tasks.length) * 100) : 100;
    const avgProjectDelivery =
      projects.length > 0 ? Math.round(projects.reduce((s, p) => s + Number(p.progress_percent), 0) / projects.length) : 0;

    res.json({
      kpis: {
        taskCompletionRate,
        deadlineCompliance,
        projectDelivery: avgProjectDelivery,
        totalTasks: tasks.length,
        completedTasks,
        overdueTasks,
      },
      goals,
    });
  });

  router.post('/performance/goals', (req, res) => {
    const auth = req.auth!;
    const scope = getAuthorizedManagerScope(db, auth.employeeId!);
    const title = String(req.body?.title ?? '').trim();
    const metricLabel = String(req.body?.metricLabel ?? 'Completion %').trim();
    const targetValue = Number(req.body?.targetValue ?? 100);
    const deadline = String(req.body?.deadline ?? '').trim();
    if (!title || !deadline) {
      res.status(400).json({ message: 'Target title and deadline are required.' });
      return;
    }

    const ins = db.run(
      `INSERT INTO department_goals (department_id, manager_employee_id, title, metric_label, target_value, current_value, deadline, status, created_at)
       VALUES (?, ?, ?, ?, ?, 0, ?, 'On Track', ?)`,
      [scope.departmentIds[0], auth.employeeId!, title, metricLabel, targetValue, deadline, nowIso()],
    );
    res.status(201).json({ goal: db.queryOne('SELECT * FROM department_goals WHERE id = ?', [ins.lastInsertRowid]) });
  });

  router.get('/workload', (req, res) => {
    const scope = getAuthorizedManagerScope(db, req.auth!.employeeId!);
    const deptIn = inList(scope.departmentIds);
    const employees = db.queryAll<{ id: number; full_name: string; designation: string; weekly_capacity_hours: number | null }>(
      `SELECT e.id, e.full_name, e.designation, tm.weekly_capacity_hours
       FROM employees e
       JOIN users u ON u.id = e.user_id
       LEFT JOIN team_members tm ON tm.employee_id = e.id
       WHERE e.department_id IN ${deptIn.sql} AND u.role IN ('employee', 'team_leader')`,
      deptIn.params,
    );

    const tasks = db.queryAll<{ id: number; employee_id: number; status: string; expected_duration_hours: number | null; task_code: string; title: string }>(
      `SELECT t.id, t.employee_id, t.status, t.task_code, t.title, td.expected_duration_hours
       FROM tasks t LEFT JOIN task_tl_details td ON td.task_id = t.id
       WHERE t.department_id IN ${deptIn.sql}`,
      deptIn.params,
    );

    const capacity = employees.map((emp) => {
      const pending = tasks.filter((t) => t.employee_id === emp.id && t.status !== 'Completed');
      const allocatedHours = pending.reduce((s, t) => s + Number(t.expected_duration_hours ?? 8), 0);
      const cap = Number(emp.weekly_capacity_hours ?? 40);
      return {
        employeeId: emp.id,
        fullName: emp.full_name,
        designation: emp.designation,
        capacityHours: cap,
        allocatedHours,
        utilizationPct: Math.round((allocatedHours / Math.max(1, cap)) * 100),
        pendingTasks: pending.length,
      };
    });

    res.json({ capacity, assignableTasks: tasks.filter((t) => t.status !== 'Completed') });
  });

  router.get('/communications', (req, res) => {
    const auth = req.auth!;
    const scope = getAuthorizedManagerScope(db, auth.employeeId!);
    const deptIn = inList(scope.departmentIds);
    const teamIn = inList(scope.teamIds);

    const meetings = db.queryAll(
      `SELECT DISTINCT m.* FROM meetings m
       LEFT JOIN meeting_participants mp ON mp.meeting_id = m.id
       WHERE m.organizer_email = ? OR mp.employee_id = ?
       ORDER BY m.start_datetime DESC`,
      [auth.email, auth.employeeId!],
    );
    const actionItems = db.queryAll(
      `SELECT * FROM meeting_action_items WHERE team_id IN ${teamIn.sql} ORDER BY created_at DESC`,
      teamIn.params,
    );
    const announcements = db.queryAll(
      `SELECT * FROM announcements WHERE department_id IN ${deptIn.sql} OR scope = 'Company' ORDER BY published_at DESC`,
      deptIn.params,
    );
    const messages = db.queryAll(
      `SELECT m.*, s.full_name AS sender_name, r.full_name AS recipient_name
       FROM messages m JOIN employees s ON s.id = m.sender_employee_id
       LEFT JOIN employees r ON r.id = m.recipient_employee_id
       WHERE m.sender_employee_id = ? OR m.recipient_employee_id = ?
       ORDER BY m.created_at DESC`,
      [auth.employeeId!, auth.employeeId!],
    );

    res.json({ meetings, actionItems, announcements, messages });
  });

  router.post('/communications/announcements', (req, res) => {
    const auth = req.auth!;
    const scope = getAuthorizedManagerScope(db, auth.employeeId!);
    const title = String(req.body?.title ?? '').trim();
    const body = String(req.body?.body ?? '').trim();
    if (!title || !body) {
      res.status(400).json({ message: 'Announcement title and body are required.' });
      return;
    }

    const ins = db.run(
      `INSERT INTO announcements (title, body, scope, department_id, author_name, is_pinned, published_at)
       VALUES (?, ?, 'Department', ?, ?, 1, ?)`,
      [title, body, scope.departmentIds[0], `${auth.fullName} (Manager)`, nowIso()],
    );
    res.status(201).json({ announcement: db.queryOne('SELECT * FROM announcements WHERE id = ?', [ins.lastInsertRowid]) });
  });

  router.post('/communications/meetings', (req, res) => {
    const auth = req.auth!;
    const scope = getAuthorizedManagerScope(db, auth.employeeId!);
    const title = String(req.body?.title ?? '').trim();
    const agenda = String(req.body?.agenda ?? '').trim();
    const startDatetime = String(req.body?.startDatetime ?? '').trim();
    const endDatetime = String(req.body?.endDatetime ?? '').trim();
    const location = String(req.body?.location ?? 'HQ Boardroom / Teams').trim();
    const meetingLink = String(req.body?.meetingLink ?? '').trim();

    if (!title || !agenda || !startDatetime || !endDatetime) {
      res.status(400).json({ message: 'Meeting title, agenda, start and end times are required.' });
      return;
    }

    const mtgId = db.transaction(() => {
      const ins = db.run(
        `INSERT INTO meetings (title, agenda, organizer_name, organizer_email, start_datetime, end_datetime, location, meeting_link, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Scheduled')`,
        [title, agenda, auth.fullName, auth.email, startDatetime, endDatetime, location, meetingLink],
        false,
      );
      for (const empId of scope.employeeIds) {
        const emp = db.queryOne<{ full_name: string }>('SELECT full_name FROM employees WHERE id = ?', [empId]);
        db.run(
          `INSERT OR IGNORE INTO meeting_participants (meeting_id, employee_id, participant_name, rsvp_status) VALUES (?, ?, ?, 'Invited')`,
          [ins.lastInsertRowid, empId, emp?.full_name ?? 'Member'],
          false,
        );
      }
      return ins.lastInsertRowid;
    });

    res.status(201).json({ meeting: db.queryOne('SELECT * FROM meetings WHERE id = ?', [mtgId]) });
  });

  router.post('/communications/messages', (req, res) => {
    const auth = req.auth!;
    const scope = getAuthorizedManagerScope(db, auth.employeeId!);
    const recipientEmployeeId = Number(req.body?.recipientEmployeeId);
    const subject = String(req.body?.subject ?? '').trim();
    const body = String(req.body?.body ?? '').trim();

    if (!scope.employeeIds.includes(recipientEmployeeId)) {
      res.status(403).json({ message: 'Forbidden: Recipient outside assigned department.' });
      return;
    }
    if (!subject || !body) {
      res.status(400).json({ message: 'Subject and message body are required.' });
      return;
    }

    const ins = db.run(
      `INSERT INTO messages (channel_name, sender_employee_id, recipient_employee_id, department_id, subject, body, is_read, created_at)
       VALUES ('Direct', ?, ?, ?, ?, ?, 0, ?)`,
      [auth.employeeId!, recipientEmployeeId, scope.departmentIds[0], subject, body, nowIso()],
    );
    res.status(201).json({ messageRecord: db.queryOne('SELECT * FROM messages WHERE id = ?', [ins.lastInsertRowid]) });
  });

  router.get('/reports/export', (req, res) => {
    const scope = getAuthorizedManagerScope(db, req.auth!.employeeId!);
    const deptIn = inList(scope.departmentIds);
    const reportType = String(req.query.type ?? 'Department Overview Report');
    const format = String(req.query.format ?? 'csv');

    const tasks = db.queryAll<Record<string, any>>(
      `SELECT t.task_code, t.title, t.status, t.priority, t.due_date, t.progress_percent, e.full_name AS employee_name
       FROM tasks t JOIN employees e ON e.id = t.employee_id WHERE t.department_id IN ${deptIn.sql}`,
      deptIn.params,
    );

    if (format === 'html') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="bgg-manager-report.html"');
      res.send(`<!doctype html><html><head><meta charset="utf-8"><title>${reportType}</title>
        <style>body{font-family:Arial,sans-serif;margin:32px;color:#14243A}h1{color:#1264D8}table{width:100%;border-collapse:collapse;margin-top:14px}th,td{border:1px solid #DCE3EC;padding:8px;text-align:left}th{background:#F1F4F8}</style></head>
        <body><h1>BRIGHT GRID GLOBAL — ${reportType}</h1>
        <p>Department Manager: ${req.auth!.fullName} | Departments: ${scope.departments.map((d) => d.name).join(', ')}</p>
        <table><tr><th>Code</th><th>Task</th><th>Employee</th><th>Priority</th><th>Status</th><th>Due</th><th>Progress</th></tr>
        ${tasks.map((t) => `<tr><td>${t.task_code}</td><td>${t.title}</td><td>${t.employee_name}</td><td>${t.priority}</td><td>${t.status}</td><td>${t.due_date}</td><td>${t.progress_percent}%</td></tr>`).join('')}
        </table></body></html>`);
      return;
    }

    const lines = [
      'TaskCode,Title,Employee,Priority,Status,DueDate,ProgressPercent',
      ...tasks.map((t) => `${t.task_code},"${t.title}","${t.employee_name}",${t.priority},${t.status},${t.due_date},${t.progress_percent}`),
    ];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="bgg-manager-report.csv"');
    res.send(lines.join('\n'));
  });

  router.get('/issues', (req, res) => {
    const scope = getAuthorizedManagerScope(db, req.auth!.employeeId!);
    const teamIn = inList(scope.teamIds);
    const deptIn = inList(scope.departmentIds);

    const issues = db.queryAll(
      `SELECT ti.*, e.full_name AS owner_name, p.name AS project_name, t.name AS team_name
       FROM team_issues ti
       JOIN teams t ON t.id = ti.team_id
       LEFT JOIN employees e ON e.id = ti.owner_employee_id
       LEFT JOIN projects p ON p.id = ti.project_id
       WHERE ti.team_id IN ${teamIn.sql}
       ORDER BY ti.created_at DESC`,
      teamIn.params,
    );
    const escalations = db.queryAll(
      `SELECT * FROM manager_escalations WHERE department_id IN ${deptIn.sql} ORDER BY created_at DESC`,
      deptIn.params,
    );
    res.json({ issues, escalations });
  });

  router.post('/issues', (req, res) => {
    const scope = getAuthorizedManagerScope(db, req.auth!.employeeId!);
    const title = String(req.body?.title ?? '').trim();
    const description = String(req.body?.description ?? '').trim();
    const priority = String(req.body?.priority ?? 'High').trim();
    const targetResolutionDate = String(req.body?.targetResolutionDate ?? '').trim();
    const ownerEmployeeId = req.body?.ownerEmployeeId ? Number(req.body.ownerEmployeeId) : null;

    if (!title || !description || !targetResolutionDate) {
      res.status(400).json({ message: 'Issue title, description, and deadline are required.' });
      return;
    }
    const ts = nowIso();
    const ins = db.run(
      `INSERT INTO team_issues (team_id, issue_type, title, description, owner_employee_id, priority, target_resolution_date, status, escalated_to_manager, created_at, updated_at)
       VALUES (?, 'Operational Issue', ?, ?, ?, ?, ?, 'Open', 0, ?, ?)`,
      [scope.teamIds[0], title, description, ownerEmployeeId, priority, targetResolutionDate, ts, ts],
    );
    res.status(201).json({ issue: db.queryOne('SELECT * FROM team_issues WHERE id = ?', [ins.lastInsertRowid]) });
  });

  router.post('/issues/:id/escalate', (req, res) => {
    const auth = req.auth!;
    const scope = getAuthorizedManagerScope(db, auth.employeeId!);
    const issueId = Number(req.params.id);
    const issue = db.queryOne<{ id: number; team_id: number; title: string }>(
      'SELECT id, team_id, title FROM team_issues WHERE id = ?',
      [issueId],
    );
    if (!issue || !scope.teamIds.includes(issue.team_id)) {
      res.status(403).json({ message: 'Forbidden: Issue outside your assigned department.' });
      return;
    }

    const details = String(req.body?.details ?? '').trim() || `Escalated issue: ${issue.title}`;
    const ts = nowIso();
    const escId = db.transaction(() => {
      db.run("UPDATE team_issues SET status = 'Blocked', escalated_to_manager = 1, updated_at = ? WHERE id = ?", [
        ts,
        issueId,
      ], false);
      const ins = db.run(
        `INSERT INTO manager_escalations (department_id, manager_employee_id, issue_id, target_authority, subject, details, priority, status, created_at)
         VALUES (?, ?, ?, 'CEO', ?, ?, 'Critical', 'Escalated to CEO', ?)`,
        [scope.departmentIds[0], auth.employeeId!, issueId, `CEO Escalation: ${issue.title}`, details, ts],
        false,
      );
      return ins.lastInsertRowid;
    });

    res.status(201).json({ escalation: db.queryOne('SELECT * FROM manager_escalations WHERE id = ?', [escId]) });
  });

  router.get('/budget', (req, res) => {
    const scope = getAuthorizedManagerScope(db, req.auth!.employeeId!);
    if (!scope.permissions.canViewProjectBudgets) {
      res.status(403).json({ message: 'Forbidden: Budget visibility permission not granted.' });
      return;
    }
    const deptIn = inList(scope.departmentIds);
    const empIn = inList(scope.employeeIds);

    const budgetDetails = db.queryAll(`SELECT * FROM department_details WHERE department_id IN ${deptIn.sql}`, deptIn.params);
    const expenses = db.queryAll(
      `SELECT ex.id, ex.expense_date, ex.category, ex.amount, ex.currency, ex.description, ex.status, e.full_name AS employee_name
       FROM expenses ex JOIN employees e ON e.id = ex.employee_id
       WHERE ex.employee_id IN ${empIn.sql} AND ex.status IN ('Approved', 'Paid')
       ORDER BY ex.expense_date DESC`,
      empIn.params,
    );
    const requests = db.queryAll(
      `SELECT * FROM department_budget_requests WHERE department_id IN ${deptIn.sql} ORDER BY created_at DESC`,
      deptIn.params,
    );
    res.json({ budgetDetails, expenses, requests });
  });

  router.post('/budget/requests', (req, res) => {
    const auth = req.auth!;
    const scope = getAuthorizedManagerScope(db, auth.employeeId!);
    const requestType = String(req.body?.requestType ?? 'Budget Allocation').trim();
    const title = String(req.body?.title ?? '').trim();
    const amountUsd = Number(req.body?.amountUsd);
    const justification = String(req.body?.justification ?? '').trim();

    if (!['Budget Allocation', 'Resource Purchase'].includes(requestType) || !title || !Number.isFinite(amountUsd) || amountUsd <= 0 || !justification) {
      res.status(400).json({ message: 'Valid request type, title, positive amount, and justification are required.' });
      return;
    }

    const ins = db.run(
      `INSERT INTO department_budget_requests (department_id, manager_employee_id, request_type, title, amount_usd, justification, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'Pending Finance Approval', ?)`,
      [scope.departmentIds[0], auth.employeeId!, requestType, title, amountUsd, justification, nowIso()],
    );
    res.status(201).json({ request: db.queryOne('SELECT * FROM department_budget_requests WHERE id = ?', [ins.lastInsertRowid]) });
  });

  router.get('/notifications', (req, res) => {
    const mgrEmpId = req.auth!.employeeId!;
    const notifications = db.queryAll('SELECT * FROM notifications WHERE employee_id = ? ORDER BY created_at DESC', [
      mgrEmpId,
    ]);
    const preferences = db.queryOne('SELECT * FROM notification_preferences WHERE employee_id = ?', [mgrEmpId]);
    res.json({ notifications, preferences });
  });

  router.patch('/notifications/:id/read', (req, res) => {
    db.run('UPDATE notifications SET is_read = 1 WHERE id = ? AND employee_id = ?', [
      Number(req.params.id),
      req.auth!.employeeId!,
    ]);
    res.json({ ok: true });
  });

  router.post('/notifications/mark-all-read', (req, res) => {
    db.run('UPDATE notifications SET is_read = 1 WHERE employee_id = ?', [req.auth!.employeeId!]);
    res.json({ ok: true });
  });

  router.put('/notifications/preferences', (req, res) => {
    const mgrEmpId = req.auth!.employeeId!;
    db.run(
      `INSERT INTO notification_preferences (employee_id, email_enabled, in_app_enabled, attendance_reminders, task_alerts, payroll_alerts)
       VALUES (?, ?, ?, ?, ?, 0)
       ON CONFLICT(employee_id) DO UPDATE SET
         email_enabled = excluded.email_enabled,
         in_app_enabled = excluded.in_app_enabled,
         attendance_reminders = excluded.attendance_reminders,
         task_alerts = excluded.task_alerts`,
      [
        mgrEmpId,
        req.body?.emailEnabled ? 1 : 0,
        req.body?.inAppEnabled ? 1 : 0,
        req.body?.attendanceReminders ? 1 : 0,
        req.body?.taskAlerts ? 1 : 0,
      ],
    );
    res.json({ preferences: db.queryOne('SELECT * FROM notification_preferences WHERE employee_id = ?', [mgrEmpId]) });
  });

  router.get('/profile', (req, res) => {
    const auth = req.auth!;
    const scope = getAuthorizedManagerScope(db, auth.employeeId!);
    const profile = db.queryOne(
      `SELECT e.*, d.name AS department_name FROM employees e JOIN departments d ON d.id = e.department_id WHERE e.id = ?`,
      [auth.employeeId!],
    );
    res.json({ profile, assignedDepartments: scope.departments });
  });

  router.put('/profile', (req, res) => {
    const auth = req.auth!;
    for (const key of RESTRICTED_PROFILE_FIELDS) {
      if (key in (req.body ?? {})) {
        res.status(403).json({ message: `Forbidden: Field '${key}' cannot be modified by managers.` });
        return;
      }
    }
    const phone = String(req.body?.phone ?? '').trim();
    const personalEmail = String(req.body?.personalEmail ?? '').trim();
    const address = String(req.body?.address ?? '').trim();
    db.run('UPDATE employees SET phone = ?, personal_email = ?, address = ?, updated_at = ? WHERE id = ?', [
      phone,
      personalEmail,
      address,
      nowIso(),
      auth.employeeId!,
    ]);
    res.json({ message: 'Permitted manager personal details updated.' });
  });

  return router;
}
