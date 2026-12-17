import { Router } from 'express';
import type { AppDatabase } from '../db/database';
import { createAuthMiddleware, writeAuditLog } from '../middleware/auth';
import { nowIso } from '../utils/crypto';

const ALLOWED_DOC_EXTENSIONS = /\.(pdf|docx?|xlsx?|csv|png|jpe?g|txt)$/i;
const RESTRICTED_HR_FIELDS = [
  'designation',
  'department_id',
  'departmentId',
  'salary',
  'role',
  'grade',
  'employment_type',
  'employment_status',
  'employee_code',
];

interface TeamScope {
  teams: Array<{
    id: number;
    team_code: string;
    name: string;
    department_id: number;
    department_name: string;
    leader_employee_id: number;
    description: string;
    can_approve_attendance_corrections: number;
    can_approve_leaves: number;
    created_at: string;
  }>;
  teamIds: number[];
  memberEmployeeIds: number[];
}

function getAuthorizedTeamScope(db: AppDatabase, leaderEmployeeId: number): TeamScope {
  const teams = db.queryAll<TeamScope['teams'][number]>(
    `SELECT t.*, d.name AS department_name
     FROM teams t
     JOIN departments d ON d.id = t.department_id
     WHERE t.leader_employee_id = ?
     ORDER BY t.id ASC`,
    [leaderEmployeeId],
  );

  const teamIds = teams.map((t) => Number(t.id));
  if (teamIds.length === 0) {
    return { teams: [], teamIds: [], memberEmployeeIds: [] };
  }

  const placeholders = teamIds.map(() => '?').join(',');
  const memberRows = db.queryAll<{ employee_id: number }>(
    `SELECT DISTINCT employee_id FROM team_members WHERE team_id IN (${placeholders})`,
    teamIds,
  );
  const memberEmployeeIds = memberRows.map((m) => Number(m.employee_id));

  return { teams, teamIds, memberEmployeeIds };
}

function inListClause(ids: number[]): { sql: string; params: number[] } {
  if (ids.length === 0) {
    return { sql: '(-1)', params: [] };
  }
  return {
    sql: `(${ids.map(() => '?').join(',')})`,
    params: ids,
  };
}

export function createTeamLeaderRoutes(db: AppDatabase): Router {
  const router = Router();
  const { requireTeamLeader } = createAuthMiddleware(db);

  router.use(requireTeamLeader);

  // =========================================================
  // 1. OVERVIEW & GLOBAL SEARCH
  // =========================================================

  router.get('/overview', (req, res) => {
    const auth = req.auth!;
    const tlEmpId = auth.employeeId!;
    const today = new Date().toISOString().slice(0, 10);
    const scope = getAuthorizedTeamScope(db, tlEmpId);

    const tlProfile = db.queryOne<Record<string, any>>(
      `SELECT e.*, d.name AS department_name
       FROM employees e
       JOIN departments d ON d.id = e.department_id
       WHERE e.id = ?`,
      [tlEmpId],
    );

    const empClause = inListClause(scope.memberEmployeeIds);
    const teamClause = inListClause(scope.teamIds);

    const totalMembers = scope.memberEmployeeIds.length;

    const todayAttendance = db.queryAll<{ employee_id: number; status: string; is_late: number }>(
      `SELECT employee_id, status, is_late FROM attendance_records
       WHERE employee_id IN ${empClause.sql} AND attendance_date = ?`,
      [...empClause.params, today],
    );

    const onLeaveToday = db.queryAll<{ employee_id: number }>(
      `SELECT DISTINCT employee_id FROM leave_applications
       WHERE employee_id IN ${empClause.sql} AND status = 'Approved' AND start_date <= ? AND end_date >= ?`,
      [...empClause.params, today, today],
    );

    const activeEmployees = todayAttendance.length;
    const employeesOnLeave = onLeaveToday.length;
    const employeesAbsent = Math.max(0, totalMembers - activeEmployees - employeesOnLeave);

    const tasks = db.queryAll<{
      id: number;
      status: string;
      due_date: string;
      progress_percent: number;
      employee_id: number;
      expected_duration_hours: number | null;
      tl_status: string | null;
    }>(
      `SELECT t.id, t.status, t.due_date, t.progress_percent, t.employee_id,
              td.expected_duration_hours, td.tl_status
       FROM tasks t
       LEFT JOIN task_tl_details td ON td.task_id = t.id
       WHERE t.employee_id IN ${empClause.sql}`,
      empClause.params,
    );

    const activeTasks = tasks.filter((t) => t.tl_status !== 'Cancelled');
    const tasksAssigned = activeTasks.length;
    const tasksCompleted = activeTasks.filter((t) => t.status === 'Completed').length;
    const tasksPending = activeTasks.filter((t) => t.status !== 'Completed').length;
    const tasksOverdue = activeTasks.filter(
      (t) => t.status === 'Overdue' || (t.status !== 'Completed' && t.due_date < today),
    ).length;

    const projects = db.queryAll<{ id: number; name: string; status: string; progress_percent: number; end_date: string }>(
      `SELECT p.id, p.name, p.status, p.progress_percent, p.end_date
       FROM projects p
       JOIN team_projects tp ON tp.project_id = p.id
       WHERE tp.team_id IN ${teamClause.sql}`,
      teamClause.params,
    );

    const activeProjects = projects.filter((p) => p.status === 'Active');
    const upcomingDeadlines = activeTasks.filter((t) => t.status !== 'Completed' && t.due_date >= today).length;
    const teamProductivity =
      tasksAssigned > 0
        ? Math.round(activeTasks.reduce((s, t) => s + Number(t.progress_percent || 0), 0) / tasksAssigned)
        : 0;

    const pendingLeaves =
      db.queryOne<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM leave_applications WHERE employee_id IN ${empClause.sql} AND status = 'Pending'`,
        empClause.params,
      )?.cnt ?? 0;
    const pendingCorrections =
      db.queryOne<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM attendance_corrections WHERE employee_id IN ${empClause.sql} AND status = 'Pending'`,
        empClause.params,
      )?.cnt ?? 0;
    const pendingReviews = activeTasks.filter((t) => t.status === 'Submitted' || t.status === 'Under Review').length;
    const pendingTeamRequests = Number(pendingLeaves) + Number(pendingCorrections) + pendingReviews;

    // Charts
    const attendanceSeries = db.queryAll<{ attendance_date: string; present_count: number; total_hours: number }>(
      `SELECT attendance_date, COUNT(*) AS present_count,
              ROUND(SUM(total_work_minutes) / 60.0, 1) AS total_hours
       FROM attendance_records
       WHERE employee_id IN ${empClause.sql}
       GROUP BY attendance_date
       ORDER BY attendance_date DESC LIMIT 7`,
      empClause.params,
    ).reverse();

    const workloadDistribution = db.queryAll<{
      employee_id: number;
      full_name: string;
      weekly_capacity_hours: number;
    }>(
      `SELECT tm.employee_id, e.full_name, tm.weekly_capacity_hours
       FROM team_members tm
       JOIN employees e ON e.id = tm.employee_id
       WHERE tm.team_id IN ${teamClause.sql}`,
      teamClause.params,
    ).map((m) => {
      const empTasks = activeTasks.filter((t) => t.employee_id === m.employee_id && t.status !== 'Completed');
      const allocatedHours = empTasks.reduce((s, t) => s + Number(t.expected_duration_hours ?? 8), 0);
      return {
        employeeId: m.employee_id,
        fullName: m.full_name,
        capacityHours: Number(m.weekly_capacity_hours),
        allocatedHours,
        pendingTasks: empTasks.length,
      };
    });

    const taskStatusCounts = ['New', 'Accepted', 'In Progress', 'Submitted', 'Under Review', 'Completed', 'Rework Required', 'Overdue'].map(
      (status) => ({
        status,
        count: activeTasks.filter((t) => t.status === status).length,
      }),
    );

    const notifications = db.queryAll(
      'SELECT * FROM notifications WHERE employee_id = ? ORDER BY created_at DESC LIMIT 8',
      [tlEmpId],
    );

    res.json({
      leader: {
        ...tlProfile,
        teamNames: scope.teams.map((t) => t.name),
        primaryTeam: scope.teams[0] ?? null,
        currentDate: today,
      },
      teams: scope.teams,
      summaryCards: {
        totalTeamMembers: totalMembers,
        activeEmployees,
        employeesOnLeave,
        employeesAbsent,
        tasksAssigned,
        tasksCompleted,
        pendingTasks: tasksPending,
        overdueTasks: tasksOverdue,
        activeProjects: activeProjects.length,
        upcomingDeadlines,
        teamProductivity,
        pendingTeamRequests,
      },
      charts: {
        attendanceSeries,
        workloadDistribution,
        projectProgress: projects.map((p) => ({
          name: p.name,
          progress: Number(p.progress_percent),
          status: p.status,
        })),
        taskStatusDistribution: taskStatusCounts,
      },
      notifications,
    });
  });

  router.get('/search', (req, res) => {
    const scope = getAuthorizedTeamScope(db, req.auth!.employeeId!);
    const q = String(req.query.q ?? '').trim().toLowerCase();
    if (!q) {
      res.json({ results: [] });
      return;
    }

    const pattern = `%${q}%`;
    const empClause = inListClause(scope.memberEmployeeIds);
    const teamClause = inListClause(scope.teamIds);
    const results: Array<{ id: string; category: string; title: string; subtitle: string; module: string }> = [];

    const members = db.queryAll<{ id: number; full_name: string; designation: string }>(
      `SELECT id, full_name, designation FROM employees
       WHERE id IN ${empClause.sql} AND (lower(full_name) LIKE ? OR lower(designation) LIKE ?) LIMIT 6`,
      [...empClause.params, pattern, pattern],
    );
    for (const m of members) {
      results.push({ id: `mem-${m.id}`, category: 'Team Member', title: m.full_name, subtitle: m.designation, module: 'team-directory' });
    }

    const tasks = db.queryAll<{ id: number; task_code: string; title: string; status: string }>(
      `SELECT id, task_code, title, status FROM tasks
       WHERE employee_id IN ${empClause.sql} AND (lower(title) LIKE ? OR lower(task_code) LIKE ?) LIMIT 8`,
      [...empClause.params, pattern, pattern],
    );
    for (const t of tasks) {
      results.push({ id: `task-${t.id}`, category: 'Task', title: `${t.task_code}: ${t.title}`, subtitle: t.status, module: 'task-monitoring' });
    }

    const projects = db.queryAll<{ id: number; code: string; name: string; status: string }>(
      `SELECT p.id, p.code, p.name, p.status FROM projects p
       JOIN team_projects tp ON tp.project_id = p.id
       WHERE tp.team_id IN ${teamClause.sql} AND (lower(p.name) LIKE ? OR lower(p.code) LIKE ?) LIMIT 6`,
      [...teamClause.params, pattern, pattern],
    );
    for (const p of projects) {
      results.push({ id: `prj-${p.id}`, category: 'Project', title: `${p.code}: ${p.name}`, subtitle: p.status, module: 'projects' });
    }

    const issues = db.queryAll<{ id: number; title: string; status: string }>(
      `SELECT id, title, status FROM team_issues
       WHERE team_id IN ${teamClause.sql} AND lower(title) LIKE ? LIMIT 6`,
      [...teamClause.params, pattern],
    );
    for (const iss of issues) {
      results.push({ id: `iss-${iss.id}`, category: 'Issue / Risk', title: iss.title, subtitle: iss.status, module: 'issues' });
    }

    const docs = db.queryAll<{ id: number; title: string; folder: string }>(
      `SELECT id, title, folder FROM team_documents
       WHERE team_id IN ${teamClause.sql} AND lower(title) LIKE ? LIMIT 6`,
      [...teamClause.params, pattern],
    );
    for (const d of docs) {
      results.push({ id: `doc-${d.id}`, category: 'Document', title: d.title, subtitle: d.folder, module: 'documents' });
    }

    res.json({ results });
  });

  // =========================================================
  // 2. TEAM MANAGEMENT & WORKLOAD
  // =========================================================

  router.get('/team', (req, res) => {
    const scope = getAuthorizedTeamScope(db, req.auth!.employeeId!);
    const teamClause = inListClause(scope.teamIds);
    const empClause = inListClause(scope.memberEmployeeIds);
    const today = new Date().toISOString().slice(0, 10);

    // Strictly select authorized team fields (omit personal_email, dob, address, emergency contacts, salary)
    const members = db.queryAll<Record<string, any>>(
      `SELECT e.id, e.employee_code, e.full_name, e.avatar_url, e.designation,
              e.work_email, e.phone, e.privacy_show_phone, e.work_location,
              e.reporting_manager_name, d.name AS department_name,
              tm.team_id, tm.role_in_team, tm.weekly_capacity_hours, tm.responsibilities, tm.joined_at
       FROM team_members tm
       JOIN employees e ON e.id = tm.employee_id
       JOIN departments d ON d.id = e.department_id
       WHERE tm.team_id IN ${teamClause.sql}
       ORDER BY e.full_name ASC`,
      teamClause.params,
    ).map((m): Record<string, any> => ({
      ...m,
      authorizedPhone: m.privacy_show_phone ? m.phone : 'Private',
      phone: undefined,
    }));

    const todayAtt = db.queryAll<{ employee_id: number; reported_login_time: string; login_location: string; status: string }>(
      `SELECT employee_id, reported_login_time, login_location, status
       FROM attendance_records WHERE employee_id IN ${empClause.sql} AND attendance_date = ?`,
      [...empClause.params, today],
    );

    const activeLeaves = db.queryAll<{ employee_id: number; category: string; start_date: string; end_date: string }>(
      `SELECT employee_id, category, start_date, end_date
       FROM leave_applications WHERE employee_id IN ${empClause.sql} AND status = 'Approved' AND start_date <= ? AND end_date >= ?`,
      [...empClause.params, today, today],
    );

    const tasks = db.queryAll<{
      id: number;
      employee_id: number;
      task_code: string;
      title: string;
      status: string;
      priority: string;
      due_date: string;
      expected_duration_hours: number | null;
      tl_status: string | null;
    }>(
      `SELECT t.id, t.employee_id, t.task_code, t.title, t.status, t.priority, t.due_date,
              td.expected_duration_hours, td.tl_status
       FROM tasks t
       LEFT JOIN task_tl_details td ON td.task_id = t.id
       WHERE t.employee_id IN ${empClause.sql}
       ORDER BY t.due_date ASC`,
      empClause.params,
    );

    const skills = db.queryAll(
      `SELECT employee_id, skill_name, skill_type, proficiency, certification_name, verified
       FROM employee_skills WHERE employee_id IN ${empClause.sql}`,
      empClause.params,
    );

    const teamProjects = db.queryAll(
      `SELECT p.*, tp.team_id, tp.priority AS tl_priority
       FROM projects p JOIN team_projects tp ON tp.project_id = p.id
       WHERE tp.team_id IN ${teamClause.sql}`,
      teamClause.params,
    );

    const enrichedMembers = members.map((m) => {
      const att = todayAtt.find((a) => a.employee_id === m.id);
      const leave = activeLeaves.find((l) => l.employee_id === m.id);
      const empTasks = tasks.filter((t) => t.employee_id === m.id && t.tl_status !== 'Cancelled');
      const currentTask = empTasks.find((t) => t.status !== 'Completed') ?? empTasks[0] ?? null;
      const pendingHours = empTasks
        .filter((t) => t.status !== 'Completed')
        .reduce((s, t) => s + Number(t.expected_duration_hours ?? 8), 0);

      return {
        ...m,
        availability: leave ? 'On Leave' : att ? `Active (${att.login_location})` : 'Available / Pending Check-in',
        attendanceStatus: att ? att.status : leave ? 'On Approved Leave' : 'Not Checked In',
        currentTaskTitle: currentTask ? `${currentTask.task_code}: ${currentTask.title}` : 'No active task',
        currentTaskStatus: currentTask ? currentTask.status : 'Idle',
        assignedTasksCount: empTasks.length,
        pendingTasksCount: empTasks.filter((t) => t.status !== 'Completed').length,
        overdueTasksCount: empTasks.filter((t) => t.status !== 'Completed' && t.due_date < today).length,
        allocatedHours: pendingHours,
        capacityPercent: Math.round((pendingHours / Math.max(1, Number(m.weekly_capacity_hours))) * 100),
        skills: skills.filter((s: any) => s.employee_id === m.id),
      };
    });

    res.json({ teams: scope.teams, members: enrichedMembers, teamProjects });
  });

  router.get('/team/members/:employeeId', (req, res) => {
    const scope = getAuthorizedTeamScope(db, req.auth!.employeeId!);
    const targetEmpId = Number(req.params.employeeId);
    if (!scope.memberEmployeeIds.includes(targetEmpId)) {
      res.status(403).json({
        message: 'Forbidden: Employee does not belong to your authorized teams.',
      });
      return;
    }

    const member = db.queryOne<Record<string, any>>(
      `SELECT e.id, e.employee_code, e.full_name, e.designation, e.work_email, e.work_location,
              e.joining_date, e.reporting_manager_name, e.work_experience_years, d.name AS department_name,
              tm.role_in_team, tm.weekly_capacity_hours, tm.responsibilities
       FROM employees e
       JOIN departments d ON d.id = e.department_id
       JOIN team_members tm ON tm.employee_id = e.id
       WHERE e.id = ? LIMIT 1`,
      [targetEmpId],
    );

    const tasks = db.queryAll('SELECT * FROM tasks WHERE employee_id = ? ORDER BY due_date ASC', [targetEmpId]);
    const attendance = db.queryAll(
      'SELECT attendance_date, reported_login_time, reported_logout_time, total_work_minutes, status FROM attendance_records WHERE employee_id = ? ORDER BY attendance_date DESC LIMIT 14',
      [targetEmpId],
    );
    const leaves = db.queryAll(
      'SELECT id, category, start_date, end_date, total_days, status FROM leave_applications WHERE employee_id = ? ORDER BY created_at DESC LIMIT 10',
      [targetEmpId],
    );
    const projects = db.queryAll(
      `SELECT p.code, p.name, p.status, p.progress_percent, pm.role_in_project
       FROM project_members pm JOIN projects p ON p.id = pm.project_id
       WHERE pm.employee_id = ?`,
      [targetEmpId],
    );
    const reviews = db.queryAll(
      'SELECT review_period, reviewer_name, manager_feedback, development_recommendations, status FROM performance_reviews WHERE employee_id = ?',
      [targetEmpId],
    );

    res.json({ member, tasks, attendance, leaves, projects, reviews });
  });

  // Explicit RBAC blocks on restricted operations
  router.put('/payroll/:id', (_req, res) => {
    res.status(403).json({ message: 'Forbidden: Team Leaders cannot view or modify employee salary/payroll records.' });
  });
  router.put('/employees/:id/designation', (_req, res) => {
    res.status(403).json({ message: 'Forbidden: Official employee designations are controlled by HR.' });
  });

  // =========================================================
  // 3. TASK ASSIGNMENT, MONITORING & REVIEW WORKFLOW
  // =========================================================

  router.get('/tasks', (req, res) => {
    const scope = getAuthorizedTeamScope(db, req.auth!.employeeId!);
    const empClause = inListClause(scope.memberEmployeeIds);

    const tasks = db.queryAll<Record<string, any>>(
      `SELECT t.*, e.full_name AS employee_name, e.employee_code, p.name AS project_name,
              td.team_id, td.expected_duration_hours, td.time_spent_hours, td.instructions,
              td.attachment_name, td.tl_status, td.reviewed_by, td.reviewed_at, td.review_decision, td.review_comments
       FROM tasks t
       JOIN employees e ON e.id = t.employee_id
       LEFT JOIN projects p ON p.id = t.project_id
       LEFT JOIN task_tl_details td ON td.task_id = t.id
       WHERE t.employee_id IN ${empClause.sql}
       ORDER BY t.due_date ASC`,
      empClause.params,
    );

    const comments = db.queryAll(
      `SELECT tc.* FROM task_comments tc
       JOIN tasks t ON t.id = tc.task_id
       WHERE t.employee_id IN ${empClause.sql}
       ORDER BY tc.created_at DESC`,
      empClause.params,
    );

    const reviewHistory = db.queryAll(
      `SELECT trh.* FROM task_review_history trh
       JOIN tasks t ON t.id = trh.task_id
       WHERE t.employee_id IN ${empClause.sql}
       ORDER BY trh.created_at DESC`,
      empClause.params,
    );

    res.json({ tasks, comments, reviewHistory });
  });

  router.post('/tasks', (req, res) => {
    const auth = req.auth!;
    const scope = getAuthorizedTeamScope(db, auth.employeeId!);

    const title = String(req.body?.title ?? '').trim();
    const description = String(req.body?.description ?? '').trim();
    const customTaskCode = String(req.body?.taskCode ?? '').trim();
    const employeeId = Number(req.body?.employeeId);
    const teamId = Number(req.body?.teamId || scope.teamIds[0]);
    const projectId = req.body?.projectId ? Number(req.body.projectId) : null;
    const priority = String(req.body?.priority ?? 'Medium').trim();
    const startDate = String(req.body?.startDate ?? new Date().toISOString().slice(0, 10)).trim();
    const dueDate = String(req.body?.dueDate ?? '').trim();
    const expectedDurationHours = Math.max(0.5, Number(req.body?.expectedDurationHours ?? 8));
    const deliverables = String(req.body?.deliverables ?? '').trim();
    const attachmentName = String(req.body?.attachmentName ?? '').trim();
    const instructions = String(req.body?.instructions ?? '').trim();

    if (!scope.teamIds.includes(teamId) || !scope.memberEmployeeIds.includes(employeeId)) {
      res.status(403).json({
        message: 'Forbidden: Tasks can only be assigned to members of your authorized team.',
      });
      return;
    }

    if (!title || !description || !dueDate || !deliverables || !['Low', 'Medium', 'High', 'Critical'].includes(priority)) {
      res.status(400).json({ message: 'Title, description, due date, deliverables, and valid priority are required.' });
      return;
    }

    const team = scope.teams.find((t) => t.id === teamId)!;
    const taskCode = customTaskCode || `TASK-${Math.floor(500 + Math.random() * 9000)}`;
    const ts = nowIso();
    const assignedDate = ts.slice(0, 10);

    const result = db.transaction(() => {
      const ins = db.run(
        `INSERT INTO tasks (
          task_code, employee_id, project_id, department_id, title, description,
          assigned_by, assigned_date, start_date, due_date, priority, status,
          progress_percent, expected_deliverables, manager_feedback, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'New', 0, ?, '', ?)`,
        [
          taskCode,
          employeeId,
          projectId,
          team.department_id,
          title,
          description,
          auth.fullName,
          assignedDate,
          startDate,
          dueDate,
          priority,
          deliverables,
          ts,
        ],
        false,
      );

      db.run(
        `INSERT INTO task_tl_details (task_id, team_id, expected_duration_hours, instructions, attachment_name, tl_status)
         VALUES (?, ?, ?, ?, ?, 'Assigned')`,
        [ins.lastInsertRowid, teamId, expectedDurationHours, instructions, attachmentName],
        false,
      );

      // Notify assigned employee
      db.run(
        `INSERT INTO notifications (employee_id, type, title, message, link_module, is_read, created_at)
         VALUES (?, 'New Task', ?, ?, 'tasks', 0, ?)`,
        [
          employeeId,
          `New Task Assigned: ${taskCode}`,
          `${auth.fullName} assigned "${title}" (Due ${dueDate}).`,
          ts,
        ],
        false,
      );

      return ins;
    });

    writeAuditLog(db, {
      userId: auth.userId,
      employeeId: auth.employeeId,
      action: 'TL_TASK_ASSIGNED',
      entityType: 'task',
      entityId: result.lastInsertRowid,
      details: { taskCode, employeeId, teamId, priority },
      ipAddress: req.ip,
    });

    res.status(201).json({
      task: db.queryOne('SELECT * FROM tasks WHERE id = ?', [result.lastInsertRowid]),
    });
  });

  router.patch('/tasks/:taskId', (req, res) => {
    const auth = req.auth!;
    const scope = getAuthorizedTeamScope(db, auth.employeeId!);
    const taskId = Number(req.params.taskId);

    const existing = db.queryOne<{ id: number; employee_id: number; status: string; priority: string; due_date: string }>(
      'SELECT id, employee_id, status, priority, due_date FROM tasks WHERE id = ?',
      [taskId],
    );
    if (!existing || !scope.memberEmployeeIds.includes(existing.employee_id)) {
      res.status(403).json({ message: 'Forbidden: Task does not belong to your authorized team.' });
      return;
    }

    const action = String(req.body?.action ?? 'update');
    const ts = nowIso();

    if (action === 'reassign') {
      const nextEmployeeId = Number(req.body?.employeeId);
      if (!scope.memberEmployeeIds.includes(nextEmployeeId)) {
        res.status(403).json({ message: 'Forbidden: Cannot reassign task outside your authorized team.' });
        return;
      }
      db.run('UPDATE tasks SET employee_id = ?, updated_at = ? WHERE id = ?', [nextEmployeeId, ts, taskId]);
      db.run(
        `INSERT INTO notifications (employee_id, type, title, message, link_module, is_read, created_at)
         VALUES (?, 'New Task', 'Task Reassigned to You', ?, 'tasks', 0, ?)`,
        [nextEmployeeId, `${auth.fullName} reassigned task #${taskId} to you.`, ts],
      );
    } else if (action === 'cancel') {
      if (existing.status === 'Completed') {
        res.status(400).json({ message: 'Completed tasks cannot be cancelled.' });
        return;
      }
      db.run("UPDATE tasks SET status = 'On Hold', updated_at = ? WHERE id = ?", [ts, taskId]);
      db.run(
        `INSERT INTO task_tl_details (task_id, team_id, tl_status)
         VALUES (?, ?, 'Cancelled')
         ON CONFLICT(task_id) DO UPDATE SET tl_status = 'Cancelled'`,
        [taskId, scope.teamIds[0]],
      );
    } else {
      const priority = req.body?.priority ? String(req.body.priority) : existing.priority;
      const dueDate = req.body?.dueDate ? String(req.body.dueDate) : existing.due_date;
      const instructions = req.body?.instructions !== undefined ? String(req.body.instructions) : null;
      const title = req.body?.title ? String(req.body.title).trim() : null;

      db.run(
        `UPDATE tasks SET priority = ?, due_date = ?, title = COALESCE(?, title), updated_at = ? WHERE id = ?`,
        [priority, dueDate, title, ts, taskId],
      );

      if (instructions !== null) {
        db.run(
          `INSERT INTO task_tl_details (task_id, team_id, instructions)
           VALUES (?, ?, ?)
           ON CONFLICT(task_id) DO UPDATE SET instructions = excluded.instructions`,
          [taskId, scope.teamIds[0], instructions],
        );
      }
    }

    writeAuditLog(db, {
      userId: auth.userId,
      employeeId: auth.employeeId,
      action: `TL_TASK_${action.toUpperCase()}`,
      entityType: 'task',
      entityId: taskId,
      details: req.body ?? {},
      ipAddress: req.ip,
    });

    res.json({ task: db.queryOne('SELECT * FROM tasks WHERE id = ?', [taskId]) });
  });

  router.post('/tasks/:taskId/review', (req, res) => {
    const auth = req.auth!;
    const scope = getAuthorizedTeamScope(db, auth.employeeId!);
    const taskId = Number(req.params.taskId);
    const decision = String(req.body?.decision ?? '').trim();
    const comments = String(req.body?.comments ?? '').trim();

    const task = db.queryOne<{ id: number; employee_id: number; task_code: string; title: string; status: string }>(
      'SELECT id, employee_id, task_code, title, status FROM tasks WHERE id = ?',
      [taskId],
    );
    if (!task || !scope.memberEmployeeIds.includes(task.employee_id)) {
      res.status(403).json({ message: 'Forbidden: Task does not belong to your authorized team.' });
      return;
    }

    if (!['Approved', 'Rejected', 'Corrections Requested', 'Under Review'].includes(decision)) {
      res.status(400).json({ message: 'Decision must be Approved, Rejected, Corrections Requested, or Under Review.' });
      return;
    }

    if ((decision === 'Rejected' || decision === 'Corrections Requested') && !comments) {
      res.status(400).json({ message: 'Review comments/reason are required when rejecting or requesting corrections.' });
      return;
    }

    if (decision === 'Approved' && !['Submitted', 'Under Review'].includes(task.status)) {
      res.status(400).json({
        message: 'Task cannot be marked Completed unless it has been submitted for review by the employee.',
      });
      return;
    }

    const nextTaskStatus =
      decision === 'Approved'
        ? 'Completed'
        : decision === 'Under Review'
          ? 'Under Review'
          : 'Rework Required';
    const nextProgress = decision === 'Approved' ? 100 : decision === 'Under Review' ? 95 : 70;
    const ts = nowIso();

    db.transaction(() => {
      db.run(
        `UPDATE tasks SET status = ?, progress_percent = ?, manager_feedback = ?, updated_at = ? WHERE id = ?`,
        [nextTaskStatus, nextProgress, comments || `${decision} by ${auth.fullName}`, ts, taskId],
        false,
      );

      db.run(
        `INSERT INTO task_tl_details (task_id, team_id, tl_status, reviewed_by, reviewed_at, review_decision, review_comments)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(task_id) DO UPDATE SET
           tl_status = excluded.tl_status,
           reviewed_by = excluded.reviewed_by,
           reviewed_at = excluded.reviewed_at,
           review_decision = excluded.review_decision,
           review_comments = excluded.review_comments`,
        [taskId, scope.teamIds[0], decision, auth.fullName, ts, decision, comments],
        false,
      );

      db.run(
        `INSERT INTO task_review_history (task_id, reviewer_employee_id, reviewer_name, decision, comments, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [taskId, auth.employeeId!, auth.fullName, decision, comments || decision, ts],
        false,
      );

      db.run(
        `INSERT INTO task_comments (task_id, employee_id, author_name, comment_type, content, attachment_name, created_at)
         VALUES (?, ?, ?, 'Review', ?, '', ?)`,
        [taskId, auth.employeeId!, auth.fullName, `[${decision}] ${comments || 'Approved'}`, ts],
        false,
      );

      db.run(
        `INSERT INTO notifications (employee_id, type, title, message, link_module, is_read, created_at)
         VALUES (?, 'Task Review', ?, ?, 'tasks', 0, ?)`,
        [
          task.employee_id,
          `${task.task_code} Review: ${decision}`,
          `${auth.fullName} reviewed "${task.title}": ${comments || decision}`,
          ts,
        ],
        false,
      );
    });

    writeAuditLog(db, {
      userId: auth.userId,
      employeeId: auth.employeeId,
      action: 'TL_TASK_REVIEWED',
      entityType: 'task',
      entityId: taskId,
      details: { decision, nextTaskStatus },
      ipAddress: req.ip,
    });

    res.json({
      task: db.queryOne('SELECT * FROM tasks WHERE id = ?', [taskId]),
      history: db.queryAll('SELECT * FROM task_review_history WHERE task_id = ? ORDER BY created_at DESC', [taskId]),
    });
  });

  // =========================================================
  // 4. PROJECTS, MILESTONES & TEAM GOALS / OKRs
  // =========================================================

  router.get('/projects', (req, res) => {
    const scope = getAuthorizedTeamScope(db, req.auth!.employeeId!);
    const teamClause = inListClause(scope.teamIds);

    const projects = db.queryAll<Record<string, any>>(
      `SELECT p.*, tp.team_id, tp.objectives, tp.priority AS tl_priority, tp.is_delayed, d.name AS department_name
       FROM projects p
       JOIN team_projects tp ON tp.project_id = p.id
       JOIN departments d ON d.id = p.department_id
       WHERE tp.team_id IN ${teamClause.sql}
       ORDER BY p.start_date DESC`,
      teamClause.params,
    );

    const projectIds = projects.map((p) => Number(p.id));
    const prjClause = inListClause(projectIds);

    const milestones = db.queryAll(
      `SELECT * FROM project_milestones WHERE project_id IN ${prjClause.sql} ORDER BY due_date ASC`,
      prjClause.params,
    );
    const members = db.queryAll(
      `SELECT pm.*, e.full_name, e.designation FROM project_members pm
       JOIN employees e ON e.id = pm.employee_id
       WHERE pm.project_id IN ${prjClause.sql}`,
      prjClause.params,
    );
    const discussions = db.queryAll(
      `SELECT * FROM project_discussions WHERE project_id IN ${prjClause.sql} ORDER BY created_at DESC`,
      prjClause.params,
    );

    res.json({ projects, milestones, members, discussions });
  });

  router.post('/projects', (req, res) => {
    const auth = req.auth!;
    const scope = getAuthorizedTeamScope(db, auth.employeeId!);
    const teamId = Number(req.body?.teamId || scope.teamIds[0]);

    if (!scope.teamIds.includes(teamId)) {
      res.status(403).json({ message: 'Forbidden: Cannot create project outside your authorized team.' });
      return;
    }

    const name = String(req.body?.name ?? '').trim();
    const description = String(req.body?.description ?? '').trim();
    const code = String(req.body?.code ?? '').trim() || `BGG-PRJ-${Math.floor(300 + Math.random() * 600)}`;
    const objectives = String(req.body?.objectives ?? '').trim();
    const startDate = String(req.body?.startDate ?? '').trim();
    const endDate = String(req.body?.endDate ?? '').trim();
    const priority = String(req.body?.priority ?? 'High').trim();
    const memberIds: number[] = Array.isArray(req.body?.memberIds) ? req.body.memberIds.map(Number) : [];
    const milestoneTitle = String(req.body?.milestoneTitle ?? '').trim();
    const deliverables = String(req.body?.deliverables ?? '').trim();

    if (!name || !description || !startDate || !endDate) {
      res.status(400).json({ message: 'Project name, description, start date, and expected completion date are required.' });
      return;
    }

    for (const mId of memberIds) {
      if (!scope.memberEmployeeIds.includes(mId)) {
        res.status(403).json({ message: 'Forbidden: All project members must belong to your authorized team.' });
        return;
      }
    }

    const team = scope.teams.find((t) => t.id === teamId)!;
    const ts = nowIso();

    const createdId = db.transaction(() => {
      const ins = db.run(
        `INSERT INTO projects (code, name, description, department_id, manager_name, start_date, end_date, status, progress_percent)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'Active', 0)`,
        [code, name, description, team.department_id, auth.fullName, startDate, endDate],
        false,
      );
      const prjId = ins.lastInsertRowid;

      db.run(
        `INSERT INTO team_projects (project_id, team_id, objectives, priority, created_by_employee_id, is_delayed)
         VALUES (?, ?, ?, ?, ?, 0)`,
        [prjId, teamId, objectives, priority, auth.employeeId!],
        false,
      );

      for (const mId of memberIds) {
        db.run(
          `INSERT OR IGNORE INTO project_members (project_id, employee_id, role_in_project, responsibilities, joined_at)
           VALUES (?, ?, 'Squad Contributor', ?, ?)`,
          [prjId, mId, deliverables || 'Assigned project deliverables', ts],
          false,
        );
      }

      if (milestoneTitle) {
        db.run(
          `INSERT INTO project_milestones (project_id, title, due_date, status, deliverables)
           VALUES (?, ?, ?, 'In Progress', ?)`,
          [prjId, milestoneTitle, endDate, deliverables || 'Initial milestone deliverables'],
          false,
        );
      }

      return prjId;
    });

    writeAuditLog(db, {
      userId: auth.userId,
      employeeId: auth.employeeId,
      action: 'TL_PROJECT_CREATED',
      entityType: 'project',
      entityId: createdId,
      details: { code, name, teamId },
      ipAddress: req.ip,
    });

    res.status(201).json({ project: db.queryOne('SELECT * FROM projects WHERE id = ?', [createdId]) });
  });

  router.patch('/projects/:projectId', (req, res) => {
    const scope = getAuthorizedTeamScope(db, req.auth!.employeeId!);
    const projectId = Number(req.params.projectId);
    const link = db.queryOne<{ team_id: number }>('SELECT team_id FROM team_projects WHERE project_id = ?', [projectId]);
    if (!link || !scope.teamIds.includes(link.team_id)) {
      res.status(403).json({ message: 'Forbidden: Project is outside your authorized team scope.' });
      return;
    }

    const progress = req.body?.progressPercent !== undefined ? Math.min(100, Math.max(0, Number(req.body.progressPercent))) : null;
    const status = req.body?.status ? String(req.body.status) : null;
    const isDelayed = req.body?.isDelayed !== undefined ? (req.body.isDelayed ? 1 : 0) : null;

    db.run(
      `UPDATE projects SET progress_percent = COALESCE(?, progress_percent), status = COALESCE(?, status) WHERE id = ?`,
      [progress, status, projectId],
    );
    if (isDelayed !== null) {
      db.run('UPDATE team_projects SET is_delayed = ? WHERE project_id = ?', [isDelayed, projectId]);
    }
    res.json({ project: db.queryOne('SELECT * FROM projects WHERE id = ?', [projectId]) });
  });

  router.post('/projects/:projectId/milestones', (req, res) => {
    const scope = getAuthorizedTeamScope(db, req.auth!.employeeId!);
    const projectId = Number(req.params.projectId);
    const link = db.queryOne<{ team_id: number }>('SELECT team_id FROM team_projects WHERE project_id = ?', [projectId]);
    if (!link || !scope.teamIds.includes(link.team_id)) {
      res.status(403).json({ message: 'Forbidden: Project is outside your authorized team scope.' });
      return;
    }

    const title = String(req.body?.title ?? '').trim();
    const dueDate = String(req.body?.dueDate ?? '').trim();
    const deliverables = String(req.body?.deliverables ?? '').trim();
    if (!title || !dueDate) {
      res.status(400).json({ message: 'Milestone title and due date are required.' });
      return;
    }

    const ins = db.run(
      `INSERT INTO project_milestones (project_id, title, due_date, status, deliverables) VALUES (?, ?, ?, 'In Progress', ?)`,
      [projectId, title, dueDate, deliverables],
    );
    res.status(201).json({ milestone: db.queryOne('SELECT * FROM project_milestones WHERE id = ?', [ins.lastInsertRowid]) });
  });

  router.get('/goals', (req, res) => {
    const scope = getAuthorizedTeamScope(db, req.auth!.employeeId!);
    const teamClause = inListClause(scope.teamIds);
    const goals = db.queryAll(
      `SELECT tg.*, e.full_name AS owner_name, t.name AS team_name
       FROM team_goals tg
       JOIN teams t ON t.id = tg.team_id
       LEFT JOIN employees e ON e.id = tg.owner_employee_id
       WHERE tg.team_id IN ${teamClause.sql}
       ORDER BY tg.deadline ASC`,
      teamClause.params,
    );
    res.json({ goals });
  });

  router.post('/goals', (req, res) => {
    const auth = req.auth!;
    const scope = getAuthorizedTeamScope(db, auth.employeeId!);
    const teamId = Number(req.body?.teamId || scope.teamIds[0]);
    const ownerEmployeeId = req.body?.ownerEmployeeId ? Number(req.body.ownerEmployeeId) : null;
    const cycle = String(req.body?.cycle ?? 'Quarterly');
    const objective = String(req.body?.objective ?? '').trim();
    const keyResults = Array.isArray(req.body?.keyResults) ? req.body.keyResults : [];
    const targetValue = String(req.body?.targetValue ?? '').trim();
    const deadline = String(req.body?.deadline ?? '').trim();

    if (!scope.teamIds.includes(teamId)) {
      res.status(403).json({ message: 'Forbidden: Team outside authorized scope.' });
      return;
    }
    if (ownerEmployeeId && !scope.memberEmployeeIds.includes(ownerEmployeeId)) {
      res.status(403).json({ message: 'Forbidden: Goal owner must be a member of your authorized team.' });
      return;
    }
    if (!objective || !deadline || !['Quarterly', 'Annual'].includes(cycle)) {
      res.status(400).json({ message: 'Cycle, objective, and deadline are required.' });
      return;
    }

    const ts = nowIso();
    const ins = db.run(
      `INSERT INTO team_goals (team_id, owner_employee_id, cycle, objective, key_results_json, target_value, current_progress, deadline, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?, 'On Track', ?, ?)`,
      [teamId, ownerEmployeeId, cycle, objective, JSON.stringify(keyResults), targetValue, deadline, ts, ts],
    );
    res.status(201).json({ goal: db.queryOne('SELECT * FROM team_goals WHERE id = ?', [ins.lastInsertRowid]) });
  });

  router.patch('/goals/:goalId', (req, res) => {
    const scope = getAuthorizedTeamScope(db, req.auth!.employeeId!);
    const goalId = Number(req.params.goalId);
    const goal = db.queryOne<{ id: number; team_id: number }>('SELECT id, team_id FROM team_goals WHERE id = ?', [goalId]);
    if (!goal || !scope.teamIds.includes(goal.team_id)) {
      res.status(403).json({ message: 'Forbidden: Goal outside authorized team.' });
      return;
    }

    const progress = Math.min(100, Math.max(0, Number(req.body?.currentProgress ?? 0)));
    const status = String(req.body?.status ?? (progress === 100 ? 'Completed' : 'On Track'));
    db.run('UPDATE team_goals SET current_progress = ?, status = ?, updated_at = ? WHERE id = ?', [
      progress,
      status,
      nowIso(),
      goalId,
    ]);
    res.json({ goal: db.queryOne('SELECT * FROM team_goals WHERE id = ?', [goalId]) });
  });

  // =========================================================
  // 5. TEAM ATTENDANCE MONITORING & LEAVE MONITORING
  // =========================================================

  router.get('/attendance', (req, res) => {
    const scope = getAuthorizedTeamScope(db, req.auth!.employeeId!);
    const empClause = inListClause(scope.memberEmployeeIds);
    const view = String(req.query.view ?? 'all');
    const today = new Date().toISOString().slice(0, 10);

    let dateFilter = '';
    const params: (string | number)[] = [...empClause.params];
    if (view === 'daily') {
      dateFilter = 'AND ar.attendance_date = ?';
      params.push(today);
    } else if (view === 'weekly') {
      const d = new Date();
      d.setDate(d.getDate() - 7);
      dateFilter = 'AND ar.attendance_date >= ?';
      params.push(d.toISOString().slice(0, 10));
    } else if (view === 'monthly') {
      dateFilter = 'AND ar.attendance_date LIKE ?';
      params.push(`${today.slice(0, 7)}%`);
    }

    const records = db.queryAll(
      `SELECT ar.*, e.full_name AS employee_name, e.employee_code
       FROM attendance_records ar
       JOIN employees e ON e.id = ar.employee_id
       WHERE ar.employee_id IN ${empClause.sql} ${dateFilter}
       ORDER BY ar.attendance_date DESC, e.full_name ASC`,
      params,
    );

    const corrections = db.queryAll(
      `SELECT ac.*, e.full_name AS employee_name, e.employee_code,
              ar.reported_login_time AS original_login_time, ar.reported_logout_time AS original_logout_time
       FROM attendance_corrections ac
       JOIN employees e ON e.id = ac.employee_id
       LEFT JOIN attendance_records ar ON ar.id = ac.attendance_id
       WHERE ac.employee_id IN ${empClause.sql}
       ORDER BY ac.created_at DESC`,
      empClause.params,
    );

    res.json({
      records,
      corrections,
      canApproveCorrections: scope.teams.some((t) => Boolean(t.can_approve_attendance_corrections)),
    });
  });

  // Team Leader must never directly edit employee-reported attendance times
  router.put('/attendance/:id', (_req, res) => {
    res.status(403).json({
      message: 'Forbidden: Team Leaders cannot directly edit employee-reported attendance records. Use controlled correction requests.',
    });
  });

  router.post('/attendance/corrections/:id/review', (req, res) => {
    const auth = req.auth!;
    const scope = getAuthorizedTeamScope(db, auth.employeeId!);
    const corrId = Number(req.params.id);
    const decision = String(req.body?.decision ?? 'Remarks Added').trim();
    const remarks = String(req.body?.remarks ?? '').trim();

    const corr = db.queryOne<{ id: number; employee_id: number; attendance_id: number | null; attendance_date: string }>(
      'SELECT id, employee_id, attendance_id, attendance_date FROM attendance_corrections WHERE id = ?',
      [corrId],
    );
    if (!corr || !scope.memberEmployeeIds.includes(corr.employee_id)) {
      res.status(403).json({ message: 'Forbidden: Correction request outside authorized team.' });
      return;
    }

    const canApprove = scope.teams.some((t) => Boolean(t.can_approve_attendance_corrections));
    if ((decision === 'Approved' || decision === 'Rejected') && !canApprove) {
      res.status(403).json({
        message: 'Authorization Required: Attendance correction approval requires explicit delegated Manager/HR permission.',
      });
      return;
    }

    const ts = nowIso();
    if (decision === 'Remarks Added') {
      db.run(
        `UPDATE attendance_corrections SET approver_name = ?, reviewed_at = ? WHERE id = ?`,
        [`${auth.fullName} (TL Remarks: ${remarks})`, ts, corrId],
      );
    } else {
      db.run(
        `UPDATE attendance_corrections SET status = ?, approver_name = ?, reviewed_at = ? WHERE id = ?`,
        [decision, `${auth.fullName} (${remarks || decision})`, ts, corrId],
      );
    }

    db.run(
      `INSERT INTO attendance_audit_logs (attendance_id, employee_id, action, previous_data_json, new_data_json, actor_user_id, created_at)
       VALUES (?, ?, 'TL_CORRECTION_REVIEW', '{}', ?, ?, ?)`,
      [corr.attendance_id, corr.employee_id, JSON.stringify({ corrId, decision, remarks }), auth.userId, ts],
    );

    res.json({ correction: db.queryOne('SELECT * FROM attendance_corrections WHERE id = ?', [corrId]) });
  });

  router.get('/leaves', (req, res) => {
    const scope = getAuthorizedTeamScope(db, req.auth!.employeeId!);
    const empClause = inListClause(scope.memberEmployeeIds);
    const requests = db.queryAll(
      `SELECT la.*, e.full_name AS employee_name, e.employee_code
       FROM leave_applications la
       JOIN employees e ON e.id = la.employee_id
       WHERE la.employee_id IN ${empClause.sql}
       ORDER BY la.created_at DESC`,
      empClause.params,
    );
    res.json({
      requests,
      canApproveLeaves: scope.teams.some((t) => Boolean(t.can_approve_leaves)),
    });
  });

  router.post('/leaves/:id/review', (req, res) => {
    const auth = req.auth!;
    const scope = getAuthorizedTeamScope(db, auth.employeeId!);
    const leaveId = Number(req.params.id);
    const action = String(req.body?.action ?? 'Remarks').trim();
    const remarks = String(req.body?.remarks ?? '').trim();

    const leave = db.queryOne<{ id: number; employee_id: number }>(
      'SELECT id, employee_id FROM leave_applications WHERE id = ?',
      [leaveId],
    );
    if (!leave || !scope.memberEmployeeIds.includes(leave.employee_id)) {
      res.status(403).json({ message: 'Forbidden: Leave request outside authorized team.' });
      return;
    }

    if (leave.employee_id === auth.employeeId) {
      res.status(403).json({ message: 'Forbidden: Team Leaders cannot approve their own leave requests.' });
      return;
    }

    const canApprove = scope.teams.some((t) => Boolean(t.can_approve_leaves));
    if ((action === 'Approved' || action === 'Rejected') && !canApprove) {
      res.status(403).json({
        message: 'Authorization Required: Final leave approval requires delegated Manager/HR authority. Add Team Leader coverage remarks instead.',
      });
      return;
    }

    const ts = nowIso();
    if (action === 'Remarks') {
      db.run('UPDATE leave_applications SET decision_notes = ?, updated_at = ? WHERE id = ?', [
        `TL Coverage Note (${auth.fullName}): ${remarks}`,
        ts,
        leaveId,
      ]);
    } else {
      db.run(
        'UPDATE leave_applications SET status = ?, approver_name = ?, decision_notes = ?, updated_at = ? WHERE id = ?',
        [action, auth.fullName, remarks, ts, leaveId],
      );
    }

    res.json({ application: db.queryOne('SELECT * FROM leave_applications WHERE id = ?', [leaveId]) });
  });

  // =========================================================
  // 6. PERFORMANCE, TRAINING, RECOGNITION & COMMUNICATION
  // =========================================================

  router.get('/performance', (req, res) => {
    const scope = getAuthorizedTeamScope(db, req.auth!.employeeId!);
    const empClause = inListClause(scope.memberEmployeeIds);
    const today = new Date().toISOString().slice(0, 10);

    const members = db.queryAll<{ id: number; full_name: string; designation: string }>(
      `SELECT id, full_name, designation FROM employees WHERE id IN ${empClause.sql}`,
      empClause.params,
    );
    const tasks = db.queryAll<{ employee_id: number; status: string; due_date: string; progress_percent: number }>(
      `SELECT employee_id, status, due_date, progress_percent FROM tasks WHERE employee_id IN ${empClause.sql}`,
      empClause.params,
    );
    const goals = db.queryAll(
      `SELECT g.*, e.full_name AS employee_name FROM goals_okrs g
       JOIN employees e ON e.id = g.employee_id WHERE g.employee_id IN ${empClause.sql}`,
      empClause.params,
    );
    const reviews = db.queryAll(
      `SELECT pr.*, e.full_name AS employee_name FROM performance_reviews pr
       JOIN employees e ON e.id = pr.employee_id WHERE pr.employee_id IN ${empClause.sql} ORDER BY pr.created_at DESC`,
      empClause.params,
    );

    const memberProgress = members.map((m) => {
      const mTasks = tasks.filter((t) => t.employee_id === m.id);
      const completed = mTasks.filter((t) => t.status === 'Completed').length;
      const overdue = mTasks.filter((t) => t.status !== 'Completed' && t.due_date < today).length;
      const pending = mTasks.filter((t) => t.status !== 'Completed').length;
      const onTimePct = mTasks.length > 0 ? Math.round(((mTasks.length - overdue) / mTasks.length) * 100) : 100;
      return {
        employeeId: m.id,
        fullName: m.full_name,
        designation: m.designation,
        completedTasks: completed,
        pendingTasks: pending,
        overdueTasks: overdue,
        onTimeCompletionRate: onTimePct,
      };
    });

    res.json({ memberProgress, goals, reviews });
  });

  router.post('/performance/reviews', (req, res) => {
    const auth = req.auth!;
    const scope = getAuthorizedTeamScope(db, auth.employeeId!);
    const employeeId = Number(req.body?.employeeId);
    const reviewPeriod = String(req.body?.reviewPeriod ?? `Q2 ${new Date().getFullYear()}`).trim();
    const managerFeedback = String(req.body?.feedback ?? '').trim();
    const developmentRecommendations = String(req.body?.developmentAreas ?? '').trim();

    if (!scope.memberEmployeeIds.includes(employeeId)) {
      res.status(403).json({ message: 'Forbidden: Employee outside authorized team.' });
      return;
    }
    if (!managerFeedback) {
      res.status(400).json({ message: 'Performance feedback cannot be empty.' });
      return;
    }

    const ins = db.run(
      `INSERT INTO performance_reviews (employee_id, review_period, reviewer_name, manager_feedback, development_recommendations, status, created_at)
       VALUES (?, ?, ?, ?, ?, 'Submitted by Team Leader', ?)`,
      [employeeId, reviewPeriod, auth.fullName, managerFeedback, developmentRecommendations, nowIso()],
    );
    res.status(201).json({ review: db.queryOne('SELECT * FROM performance_reviews WHERE id = ?', [ins.lastInsertRowid]) });
  });

  router.get('/training', (req, res) => {
    const scope = getAuthorizedTeamScope(db, req.auth!.employeeId!);
    const empClause = inListClause(scope.memberEmployeeIds);
    const teamClause = inListClause(scope.teamIds);

    const skills = db.queryAll(
      `SELECT es.*, e.full_name AS employee_name FROM employee_skills es
       JOIN employees e ON e.id = es.employee_id WHERE es.employee_id IN ${empClause.sql}`,
      empClause.params,
    );
    const progress = db.queryAll(
      `SELECT el.*, e.full_name AS employee_name, c.title AS course_title, c.category
       FROM employee_learning el
       JOIN employees e ON e.id = el.employee_id
       JOIN courses c ON c.id = el.course_id
       WHERE el.employee_id IN ${empClause.sql}`,
      empClause.params,
    );
    const recommendations = db.queryAll(
      `SELECT tr.*, e.full_name AS employee_name FROM training_recommendations tr
       JOIN employees e ON e.id = tr.employee_id
       WHERE tr.team_id IN ${teamClause.sql} ORDER BY tr.created_at DESC`,
      teamClause.params,
    );
    res.json({ skills, progress, recommendations });
  });

  router.post('/training/recommend', (req, res) => {
    const auth = req.auth!;
    const scope = getAuthorizedTeamScope(db, auth.employeeId!);
    const employeeId = Number(req.body?.employeeId);
    const skillGap = String(req.body?.skillGap ?? '').trim();
    const courseTitle = String(req.body?.courseTitle ?? '').trim();
    const priority = String(req.body?.priority ?? 'Medium').trim();
    const notes = String(req.body?.notes ?? '').trim();

    if (!scope.memberEmployeeIds.includes(employeeId)) {
      res.status(403).json({ message: 'Forbidden: Employee outside authorized team.' });
      return;
    }
    if (!skillGap || !courseTitle) {
      res.status(400).json({ message: 'Skill gap and recommended course title are required.' });
      return;
    }

    const ins = db.run(
      `INSERT INTO training_recommendations (team_id, employee_id, recommended_by_employee_id, skill_gap, course_title, priority, notes, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'Recommended', ?)`,
      [scope.teamIds[0], employeeId, auth.employeeId!, skillGap, courseTitle, priority, notes, nowIso()],
    );
    res.status(201).json({
      recommendation: db.queryOne('SELECT * FROM training_recommendations WHERE id = ?', [ins.lastInsertRowid]),
    });
  });

  router.get('/recognition', (req, res) => {
    const scope = getAuthorizedTeamScope(db, req.auth!.employeeId!);
    const empClause = inListClause(scope.memberEmployeeIds);
    const teamClause = inListClause(scope.teamIds);

    const verifiedAwards = db.queryAll(
      `SELECT r.*, e.full_name AS employee_name FROM recognitions r
       JOIN employees e ON e.id = r.employee_id WHERE r.employee_id IN ${empClause.sql} ORDER BY r.awarded_date DESC`,
      empClause.params,
    );
    const recommendations = db.queryAll(
      `SELECT rr.*, e.full_name AS employee_name FROM recognition_recommendations rr
       JOIN employees e ON e.id = rr.employee_id WHERE rr.team_id IN ${teamClause.sql} ORDER BY rr.created_at DESC`,
      teamClause.params,
    );
    res.json({ verifiedAwards, recommendations });
  });

  router.post('/recognition', (req, res) => {
    const auth = req.auth!;
    const scope = getAuthorizedTeamScope(db, auth.employeeId!);
    const employeeId = Number(req.body?.employeeId);
    const awardType = String(req.body?.awardType ?? 'Spot Award Nomination').trim();
    const projectContribution = String(req.body?.projectContribution ?? '').trim();
    const appreciationMessage = String(req.body?.appreciationMessage ?? '').trim();

    if (!scope.memberEmployeeIds.includes(employeeId)) {
      res.status(403).json({ message: 'Forbidden: Employee outside authorized team.' });
      return;
    }
    if (employeeId === auth.employeeId) {
      res.status(403).json({ message: 'Forbidden: Self-recognition is not permitted.' });
      return;
    }
    if (!projectContribution || !appreciationMessage) {
      res.status(400).json({ message: 'Project contribution and appreciation message are required.' });
      return;
    }

    const ins = db.run(
      `INSERT INTO recognition_recommendations (team_id, employee_id, recommended_by_employee_id, award_type, project_contribution, appreciation_message, approval_status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'Pending Manager/HR Approval', ?)`,
      [scope.teamIds[0], employeeId, auth.employeeId!, awardType, projectContribution, appreciationMessage, nowIso()],
    );
    res.status(201).json({
      recommendation: db.queryOne('SELECT * FROM recognition_recommendations WHERE id = ?', [ins.lastInsertRowid]),
    });
  });

  // =========================================================
  // 7. COMMUNICATION, MEETINGS & TEAM DOCUMENTS
  // =========================================================

  router.get('/communications', (req, res) => {
    const auth = req.auth!;
    const tlEmpId = auth.employeeId!;
    const scope = getAuthorizedTeamScope(db, tlEmpId);
    const empClause = inListClause(scope.memberEmployeeIds);

    const messages = db.queryAll(
      `SELECT m.*, s.full_name AS sender_name, r.full_name AS recipient_name
       FROM messages m
       JOIN employees s ON s.id = m.sender_employee_id
       LEFT JOIN employees r ON r.id = m.recipient_employee_id
       WHERE m.sender_employee_id = ? OR m.recipient_employee_id = ? OR (m.channel_name = 'Team' AND m.department_id = ?)
       ORDER BY m.created_at DESC`,
      [tlEmpId, tlEmpId, auth.departmentId],
    );

    const announcements = db.queryAll(
      `SELECT a.*, d.name AS department_name FROM announcements a
       LEFT JOIN departments d ON d.id = a.department_id
       WHERE a.scope IN ('Company', 'News', 'Notice') OR a.department_id = ?
       ORDER BY a.is_pinned DESC, a.published_at DESC`,
      [auth.departmentId],
    );

    const recipients = db.queryAll(
      `SELECT id, full_name, designation FROM employees WHERE id IN ${empClause.sql} ORDER BY full_name ASC`,
      empClause.params,
    );

    res.json({ messages, announcements, recipients });
  });

  router.post('/communications/messages', (req, res) => {
    const auth = req.auth!;
    const scope = getAuthorizedTeamScope(db, auth.employeeId!);
    const recipientEmployeeId = req.body?.recipientEmployeeId ? Number(req.body.recipientEmployeeId) : null;
    const channelName = String(req.body?.channelName ?? 'Direct').trim();
    const subject = String(req.body?.subject ?? '').trim();
    const body = String(req.body?.body ?? '').trim();

    if (recipientEmployeeId && !scope.memberEmployeeIds.includes(recipientEmployeeId)) {
      res.status(403).json({ message: 'Forbidden: Recipient is outside your authorized team.' });
      return;
    }
    if (!subject || !body) {
      res.status(400).json({ message: 'Message subject and body are required.' });
      return;
    }

    const ts = nowIso();
    const ins = db.run(
      `INSERT INTO messages (channel_name, sender_employee_id, recipient_employee_id, department_id, subject, body, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
      [channelName, auth.employeeId!, recipientEmployeeId, auth.departmentId, subject, body, ts],
    );
    if (recipientEmployeeId) {
      db.run(
        `INSERT INTO notifications (employee_id, type, title, message, link_module, is_read, created_at)
         VALUES (?, 'New Message', ?, ?, 'messages', 0, ?)`,
        [recipientEmployeeId, `Message from ${auth.fullName}`, subject, ts],
      );
    }
    res.status(201).json({ messageRecord: db.queryOne('SELECT * FROM messages WHERE id = ?', [ins.lastInsertRowid]) });
  });

  router.post('/communications/announcements', (req, res) => {
    const auth = req.auth!;
    const title = String(req.body?.title ?? '').trim();
    const body = String(req.body?.body ?? '').trim();
    const isPinned = Boolean(req.body?.isPinned);

    if (!title || !body) {
      res.status(400).json({ message: 'Announcement title and content are required.' });
      return;
    }

    const ins = db.run(
      `INSERT INTO announcements (title, body, scope, department_id, author_name, is_pinned, published_at)
       VALUES (?, ?, 'Team', ?, ?, ?, ?)`,
      [title, body, auth.departmentId, `${auth.fullName} (Team Leader)`, isPinned ? 1 : 0, nowIso()],
    );
    res.status(201).json({ announcement: db.queryOne('SELECT * FROM announcements WHERE id = ?', [ins.lastInsertRowid]) });
  });

  router.get('/meetings', (req, res) => {
    const auth = req.auth!;
    const scope = getAuthorizedTeamScope(db, auth.employeeId!);
    const teamClause = inListClause(scope.teamIds);

    const meetings = db.queryAll(
      `SELECT m.*, mp.rsvp_status
       FROM meetings m
       JOIN meeting_participants mp ON mp.meeting_id = m.id
       WHERE mp.employee_id = ? OR m.organizer_email = ?
       ORDER BY m.start_datetime DESC`,
      [auth.employeeId!, auth.email],
    );
    const actionItems = db.queryAll(
      `SELECT * FROM meeting_action_items WHERE team_id IN ${teamClause.sql} ORDER BY created_at DESC`,
      teamClause.params,
    );
    res.json({ meetings, actionItems });
  });

  router.post('/meetings', (req, res) => {
    const auth = req.auth!;
    const scope = getAuthorizedTeamScope(db, auth.employeeId!);
    const title = String(req.body?.title ?? '').trim();
    const agenda = String(req.body?.agenda ?? '').trim();
    const startDatetime = String(req.body?.startDatetime ?? '').trim();
    const endDatetime = String(req.body?.endDatetime ?? '').trim();
    const location = String(req.body?.location ?? 'Hybrid').trim();
    const meetingLink = String(req.body?.meetingLink ?? '').trim();
    const participantIds: number[] = Array.isArray(req.body?.participantIds) ? req.body.participantIds.map(Number) : [];

    if (!title || !agenda || !startDatetime || !endDatetime) {
      res.status(400).json({ message: 'Meeting title, agenda, start time, and end time are required.' });
      return;
    }

    for (const pId of participantIds) {
      if (!scope.memberEmployeeIds.includes(pId)) {
        res.status(403).json({ message: 'Forbidden: Participants must belong to your authorized team.' });
        return;
      }
    }

    const ts = nowIso();
    const meetingId = db.transaction(() => {
      const ins = db.run(
        `INSERT INTO meetings (title, agenda, organizer_name, organizer_email, start_datetime, end_datetime, location, meeting_link, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Scheduled')`,
        [title, agenda, auth.fullName, auth.email, startDatetime, endDatetime, location, meetingLink],
        false,
      );
      const id = ins.lastInsertRowid;

      db.run(
        `INSERT OR IGNORE INTO meeting_participants (meeting_id, employee_id, participant_name, rsvp_status)
         VALUES (?, ?, ?, 'Accepted')`,
        [id, auth.employeeId!, auth.fullName],
        false,
      );

      for (const pId of participantIds) {
        const emp = db.queryOne<{ full_name: string }>('SELECT full_name FROM employees WHERE id = ?', [pId]);
        db.run(
          `INSERT OR IGNORE INTO meeting_participants (meeting_id, employee_id, participant_name, rsvp_status)
           VALUES (?, ?, ?, 'Invited')`,
          [id, pId, emp?.full_name ?? 'Team Member'],
          false,
        );
        db.run(
          `INSERT INTO notifications (employee_id, type, title, message, link_module, is_read, created_at)
           VALUES (?, 'Meeting Invitation', ?, ?, 'meetings', 0, ?)`,
          [pId, `Meeting Invitation: ${title}`, `${auth.fullName} scheduled ${title} (${startDatetime}).`, ts],
          false,
        );
      }
      return id;
    });

    res.status(201).json({ meeting: db.queryOne('SELECT * FROM meetings WHERE id = ?', [meetingId]) });
  });

  router.post('/meetings/:meetingId/action-items', (req, res) => {
    const scope = getAuthorizedTeamScope(db, req.auth!.employeeId!);
    const meetingId = Number(req.params.meetingId);
    const title = String(req.body?.title ?? '').trim();
    const ownerName = String(req.body?.ownerName ?? '').trim();
    const dueDate = String(req.body?.dueDate ?? '').trim();
    const decisionsSummary = String(req.body?.decisionsSummary ?? '').trim();

    if (!title || !ownerName || !dueDate) {
      res.status(400).json({ message: 'Action item title, owner, and due date are required.' });
      return;
    }

    const ins = db.run(
      `INSERT INTO meeting_action_items (meeting_id, team_id, title, owner_name, due_date, status, decisions_summary, created_at)
       VALUES (?, ?, ?, ?, ?, 'Open', ?, ?)`,
      [meetingId, scope.teamIds[0], title, ownerName, dueDate, decisionsSummary, nowIso()],
    );
    res.status(201).json({ actionItem: db.queryOne('SELECT * FROM meeting_action_items WHERE id = ?', [ins.lastInsertRowid]) });
  });

  router.get('/documents', (req, res) => {
    const scope = getAuthorizedTeamScope(db, req.auth!.employeeId!);
    const teamClause = inListClause(scope.teamIds);
    const documents = db.queryAll(
      `SELECT * FROM team_documents WHERE team_id IN ${teamClause.sql} ORDER BY created_at DESC`,
      teamClause.params,
    );
    res.json({ documents });
  });

  router.post('/documents', (req, res) => {
    const auth = req.auth!;
    const scope = getAuthorizedTeamScope(db, auth.employeeId!);
    const title = String(req.body?.title ?? '').trim();
    const folder = String(req.body?.folder ?? 'Shared Resources').trim();
    const docType = String(req.body?.docType ?? 'Team Guidelines').trim();
    const fileName = String(req.body?.fileName ?? '').trim();

    if (!title || !fileName) {
      res.status(400).json({ message: 'Document title and file name are required.' });
      return;
    }
    if (!ALLOWED_DOC_EXTENSIONS.test(fileName)) {
      res.status(400).json({ message: 'Unsupported file type.' });
      return;
    }

    const ins = db.run(
      `INSERT INTO team_documents (team_id, title, folder, doc_type, file_name, uploaded_by_name, version, shared_with_team, created_at)
       VALUES (?, ?, ?, ?, ?, ?, '1.0', 1, ?)`,
      [scope.teamIds[0], title, folder, docType, fileName, auth.fullName, nowIso()],
    );
    res.status(201).json({ document: db.queryOne('SELECT * FROM team_documents WHERE id = ?', [ins.lastInsertRowid]) });
  });

  router.get('/documents/:id/download', (req, res) => {
    const scope = getAuthorizedTeamScope(db, req.auth!.employeeId!);
    const docId = Number(req.params.id);
    const doc = db.queryOne<Record<string, any>>('SELECT * FROM team_documents WHERE id = ?', [docId]);
    if (!doc || !scope.teamIds.includes(Number(doc.team_id))) {
      res.status(403).json({ message: 'Forbidden: Document outside authorized team.' });
      return;
    }
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${String(doc.file_name).replace(/[^a-zA-Z0-9._-]/g, '_')}.txt"`);
    res.send(`BRIGHT GRID GLOBAL — TEAM DOCUMENT\nTitle: ${doc.title}\nFolder: ${doc.folder}\nVersion: ${doc.version}\nUploaded By: ${doc.uploaded_by_name}`);
  });

  // =========================================================
  // 8. ISSUES, RISKS, RESOURCES, ESCALATIONS & REPORTS
  // =========================================================

  router.get('/issues', (req, res) => {
    const scope = getAuthorizedTeamScope(db, req.auth!.employeeId!);
    const teamClause = inListClause(scope.teamIds);
    const issues = db.queryAll(
      `SELECT ti.*, e.full_name AS owner_name, p.name AS project_name
       FROM team_issues ti
       LEFT JOIN employees e ON e.id = ti.owner_employee_id
       LEFT JOIN projects p ON p.id = ti.project_id
       WHERE ti.team_id IN ${teamClause.sql}
       ORDER BY ti.created_at DESC`,
      teamClause.params,
    );
    const comments = db.queryAll(
      `SELECT tic.* FROM team_issue_comments tic
       JOIN team_issues ti ON ti.id = tic.issue_id
       WHERE ti.team_id IN ${teamClause.sql} ORDER BY tic.created_at DESC`,
      teamClause.params,
    );
    res.json({ issues, comments });
  });

  router.post('/issues', (req, res) => {
    const auth = req.auth!;
    const scope = getAuthorizedTeamScope(db, auth.employeeId!);
    const issueType = String(req.body?.issueType ?? 'Issue').trim();
    const title = String(req.body?.title ?? '').trim();
    const description = String(req.body?.description ?? '').trim();
    const priority = String(req.body?.priority ?? 'High').trim();
    const targetDate = String(req.body?.targetResolutionDate ?? '').trim();
    const ownerEmployeeId = req.body?.ownerEmployeeId ? Number(req.body.ownerEmployeeId) : null;
    const projectId = req.body?.projectId ? Number(req.body.projectId) : null;
    const evidenceName = String(req.body?.evidenceName ?? '').trim();

    if (!title || !description || !targetDate) {
      res.status(400).json({ message: 'Issue title, description, and target resolution date are required.' });
      return;
    }

    const ts = nowIso();
    const ins = db.run(
      `INSERT INTO team_issues (team_id, project_id, issue_type, title, description, owner_employee_id, priority, target_resolution_date, evidence_name, status, escalated_to_manager, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Open', 0, ?, ?)`,
      [scope.teamIds[0], projectId, issueType, title, description, ownerEmployeeId, priority, targetDate, evidenceName, ts, ts],
    );
    res.status(201).json({ issue: db.queryOne('SELECT * FROM team_issues WHERE id = ?', [ins.lastInsertRowid]) });
  });

  router.patch('/issues/:id', (req, res) => {
    const scope = getAuthorizedTeamScope(db, req.auth!.employeeId!);
    const issueId = Number(req.params.id);
    const issue = db.queryOne<{ id: number; team_id: number }>('SELECT id, team_id FROM team_issues WHERE id = ?', [issueId]);
    if (!issue || !scope.teamIds.includes(issue.team_id)) {
      res.status(403).json({ message: 'Forbidden: Issue outside authorized team.' });
      return;
    }

    const status = String(req.body?.status ?? 'In Progress');
    const escalate = req.body?.escalateToManager ? 1 : 0;
    db.run(
      'UPDATE team_issues SET status = ?, escalated_to_manager = MAX(escalated_to_manager, ?), updated_at = ? WHERE id = ?',
      [status, escalate, nowIso(), issueId],
    );
    res.json({ issue: db.queryOne('SELECT * FROM team_issues WHERE id = ?', [issueId]) });
  });

  router.get('/resources', (req, res) => {
    const scope = getAuthorizedTeamScope(db, req.auth!.employeeId!);
    const empClause = inListClause(scope.memberEmployeeIds);
    const teamClause = inListClause(scope.teamIds);

    const assignedAssets = db.queryAll(
      `SELECT ca.asset_code, ca.asset_type, ca.model_name, ca.condition_status, ca.issue_date, e.full_name AS employee_name
       FROM company_assets ca
       JOIN employees e ON e.id = ca.employee_id
       WHERE ca.employee_id IN ${empClause.sql}`,
      empClause.params,
    );
    const requests = db.queryAll(
      `SELECT * FROM team_resource_requests WHERE team_id IN ${teamClause.sql} ORDER BY created_at DESC`,
      teamClause.params,
    );
    res.json({ assignedAssets, requests });
  });

  router.put('/resources/assets/:id', (_req, res) => {
    res.status(403).json({ message: 'Forbidden: Official asset ownership records cannot be modified by Team Leaders.' });
  });

  router.post('/resources', (req, res) => {
    const auth = req.auth!;
    const scope = getAuthorizedTeamScope(db, auth.employeeId!);
    const resourceType = String(req.body?.resourceType ?? 'Software Access').trim();
    const itemName = String(req.body?.itemName ?? '').trim();
    const quantity = Math.max(1, Number(req.body?.quantity ?? 1));
    const justification = String(req.body?.justification ?? '').trim();
    const targetDepartment = String(req.body?.targetDepartment ?? 'IT & Operations').trim();

    if (!itemName || !justification) {
      res.status(400).json({ message: 'Resource item and justification are required.' });
      return;
    }

    const ins = db.run(
      `INSERT INTO team_resource_requests (team_id, requested_by_employee_id, resource_type, item_name, quantity, justification, target_department, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'Pending Department Approval', ?)`,
      [scope.teamIds[0], auth.employeeId!, resourceType, itemName, quantity, justification, targetDepartment, nowIso()],
    );
    res.status(201).json({ request: db.queryOne('SELECT * FROM team_resource_requests WHERE id = ?', [ins.lastInsertRowid]) });
  });

  router.get('/escalations', (req, res) => {
    const scope = getAuthorizedTeamScope(db, req.auth!.employeeId!);
    const teamClause = inListClause(scope.teamIds);
    const escalations = db.queryAll(
      `SELECT * FROM team_escalations WHERE team_id IN ${teamClause.sql} ORDER BY created_at DESC`,
      teamClause.params,
    );
    res.json({ escalations });
  });

  router.post('/escalations', (req, res) => {
    const auth = req.auth!;
    const scope = getAuthorizedTeamScope(db, auth.employeeId!);
    const category = String(req.body?.category ?? 'Project Blocker').trim();
    const subject = String(req.body?.subject ?? '').trim();
    const details = String(req.body?.details ?? '').trim();
    const priority = String(req.body?.priority ?? 'High').trim();

    if (!subject || !details) {
      res.status(400).json({ message: 'Escalation subject and details are required.' });
      return;
    }

    const emp = db.queryOne<{ reporting_manager_name: string }>(
      'SELECT reporting_manager_name FROM employees WHERE id = ?',
      [auth.employeeId!],
    );
    const ins = db.run(
      `INSERT INTO team_escalations (team_id, submitted_by_employee_id, category, subject, details, priority, manager_name, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'Submitted', ?)`,
      [scope.teamIds[0], auth.employeeId!, category, subject, details, priority, emp?.reporting_manager_name ?? 'Reporting Manager', nowIso()],
    );
    res.status(201).json({ escalation: db.queryOne('SELECT * FROM team_escalations WHERE id = ?', [ins.lastInsertRowid]) });
  });

  router.get('/reports', (req, res) => {
    const scope = getAuthorizedTeamScope(db, req.auth!.employeeId!);
    const teamClause = inListClause(scope.teamIds);
    const reports = db.queryAll(
      `SELECT * FROM team_reports WHERE team_id IN ${teamClause.sql} ORDER BY created_at DESC`,
      teamClause.params,
    );
    res.json({ reports });
  });

  router.post('/reports', (req, res) => {
    const auth = req.auth!;
    const scope = getAuthorizedTeamScope(db, auth.employeeId!);
    const reportType = String(req.body?.reportType ?? 'Weekly Team Report').trim();
    const periodStart = String(req.body?.periodStart ?? '').trim();
    const periodEnd = String(req.body?.periodEnd ?? '').trim();
    const summary = String(req.body?.summary ?? '').trim();
    const achievements = String(req.body?.achievements ?? '').trim();
    const challenges = String(req.body?.challenges ?? '').trim();
    const risks = String(req.body?.risks ?? '').trim();
    const resourceRequirements = String(req.body?.resourceRequirements ?? '').trim();

    if (!periodStart || !periodEnd || !summary) {
      res.status(400).json({ message: 'Period start, end dates, and summary are required.' });
      return;
    }

    const ins = db.run(
      `INSERT INTO team_reports (team_id, submitted_by_employee_id, report_type, period_start, period_end, summary, achievements, challenges, risks, resource_requirements, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [scope.teamIds[0], auth.employeeId!, reportType, periodStart, periodEnd, summary, achievements, challenges, risks, resourceRequirements, nowIso()],
    );
    res.status(201).json({ report: db.queryOne('SELECT * FROM team_reports WHERE id = ?', [ins.lastInsertRowid]) });
  });

  router.get('/reports/export', (req, res) => {
    const scope = getAuthorizedTeamScope(db, req.auth!.employeeId!);
    const empClause = inListClause(scope.memberEmployeeIds);
    const reportKind = String(req.query.kind ?? 'Task Completion Report');
    const format = String(req.query.format ?? 'csv');

    const tasks = db.queryAll<Record<string, any>>(
      `SELECT t.task_code, t.title, t.status, t.priority, t.due_date, t.progress_percent, e.full_name AS employee_name
       FROM tasks t JOIN employees e ON e.id = t.employee_id WHERE t.employee_id IN ${empClause.sql}`,
      empClause.params,
    );
    const attendance = db.queryAll<Record<string, any>>(
      `SELECT ar.attendance_date, e.full_name AS employee_name, ar.reported_login_time, ar.reported_logout_time, ar.total_work_minutes, ar.status
       FROM attendance_records ar JOIN employees e ON e.id = ar.employee_id WHERE ar.employee_id IN ${empClause.sql} ORDER BY ar.attendance_date DESC LIMIT 30`,
      empClause.params,
    );

    if (format === 'html') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="bgg-team-report.html"');
      res.send(`<!doctype html><html><head><meta charset="utf-8"><title>${reportKind}</title>
        <style>body{font-family:Arial,sans-serif;margin:32px;color:#14243A}h1{color:#1264D8}table{width:100%;border-collapse:collapse;margin-top:14px}th,td{border:1px solid #DCE3EC;padding:8px;text-align:left}th{background:#F1F4F8}</style></head>
        <body><h1>BRIGHT GRID GLOBAL — ${reportKind}</h1>
        <p>Generated by: ${req.auth!.fullName} | Team Scope: ${scope.teams.map((t) => t.name).join(', ')}</p>
        <h2>Tasks (${tasks.length})</h2>
        <table><tr><th>Code</th><th>Title</th><th>Assignee</th><th>Status</th><th>Due</th><th>Progress</th></tr>
        ${tasks.map((t) => `<tr><td>${t.task_code}</td><td>${t.title}</td><td>${t.employee_name}</td><td>${t.status}</td><td>${t.due_date}</td><td>${t.progress_percent}%</td></tr>`).join('')}
        </table></body></html>`);
      return;
    }

    const lines =
      reportKind.toLowerCase().includes('attendance')
        ? [
            'Date,Employee,ReportedLogin,ReportedLogout,WorkMinutes,Status',
            ...attendance.map((a) => `${a.attendance_date},"${a.employee_name}",${a.reported_login_time},${a.reported_logout_time ?? ''},${a.total_work_minutes},"${a.status}"`),
          ]
        : [
            'TaskCode,Title,Employee,Priority,Status,DueDate,ProgressPercent',
            ...tasks.map((t) => `${t.task_code},"${t.title}","${t.employee_name}",${t.priority},${t.status},${t.due_date},${t.progress_percent}`),
          ];

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="bgg-team-report.csv"');
    res.send(lines.join('\n'));
  });

  // =========================================================
  // 9. PROFILE, NOTIFICATIONS & SECURITY
  // =========================================================

  router.get('/profile', (req, res) => {
    const auth = req.auth!;
    const scope = getAuthorizedTeamScope(db, auth.employeeId!);
    const profile = db.queryOne(
      `SELECT e.*, d.name AS department_name FROM employees e JOIN departments d ON d.id = e.department_id WHERE e.id = ?`,
      [auth.employeeId!],
    );
    res.json({ profile, assignedTeams: scope.teams });
  });

  router.put('/profile', (req, res) => {
    const auth = req.auth!;
    for (const key of RESTRICTED_HR_FIELDS) {
      if (key in (req.body ?? {})) {
        res.status(403).json({ message: `Forbidden: Official field '${key}' is controlled by administration.` });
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
    res.json({ message: 'Permitted profile contact details updated.' });
  });

  router.get('/notifications', (req, res) => {
    const tlEmpId = req.auth!.employeeId!;
    const notifications = db.queryAll('SELECT * FROM notifications WHERE employee_id = ? ORDER BY created_at DESC', [tlEmpId]);
    const preferences = db.queryOne('SELECT * FROM notification_preferences WHERE employee_id = ?', [tlEmpId]);
    res.json({ notifications, preferences });
  });

  router.patch('/notifications/:id/read', (req, res) => {
    db.run('UPDATE notifications SET is_read = 1 WHERE id = ? AND employee_id = ?', [Number(req.params.id), req.auth!.employeeId!]);
    res.json({ ok: true });
  });

  router.post('/notifications/mark-all-read', (req, res) => {
    db.run('UPDATE notifications SET is_read = 1 WHERE employee_id = ?', [req.auth!.employeeId!]);
    res.json({ ok: true });
  });

  router.put('/notifications/preferences', (req, res) => {
    const tlEmpId = req.auth!.employeeId!;
    db.run(
      `INSERT INTO notification_preferences (employee_id, email_enabled, in_app_enabled, attendance_reminders, task_alerts, payroll_alerts)
       VALUES (?, ?, ?, ?, ?, 0)
       ON CONFLICT(employee_id) DO UPDATE SET
         email_enabled = excluded.email_enabled,
         in_app_enabled = excluded.in_app_enabled,
         attendance_reminders = excluded.attendance_reminders,
         task_alerts = excluded.task_alerts`,
      [
        tlEmpId,
        req.body?.emailEnabled ? 1 : 0,
        req.body?.inAppEnabled ? 1 : 0,
        req.body?.attendanceReminders ? 1 : 0,
        req.body?.taskAlerts ? 1 : 0,
      ],
    );
    res.json({ preferences: db.queryOne('SELECT * FROM notification_preferences WHERE employee_id = ?', [tlEmpId]) });
  });

  return router;
}
