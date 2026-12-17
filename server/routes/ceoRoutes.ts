import { Router } from 'express';
import type { AppDatabase } from '../db/database';
import { createAuthMiddleware, writeAuditLog } from '../middleware/auth';
import { nowIso } from '../utils/crypto';

function getDateCutoff(range: string): string | null {
  const now = new Date();
  if (range === 'today') return now.toISOString().slice(0, 10);
  if (range === 'week') {
    now.setDate(now.getDate() - 7);
    return now.toISOString().slice(0, 10);
  }
  if (range === 'month') {
    now.setMonth(now.getMonth() - 1);
    return now.toISOString().slice(0, 10);
  }
  if (range === 'quarter') {
    now.setMonth(now.getMonth() - 3);
    return now.toISOString().slice(0, 10);
  }
  return null;
}

export function createCeoRoutes(db: AppDatabase): Router {
  const router = Router();
  const { requireCeo } = createAuthMiddleware(db);

  router.use(requireCeo);

  router.get('/overview', (req, res) => {
    const auth = req.auth!;
    const today = new Date().toISOString().slice(0, 10);
    const range = String(req.query.range ?? 'all');
    const cutoff = getDateCutoff(range);

    const profile = db.queryOne<Record<string, any>>(
      `SELECT e.*, d.name AS department_name FROM employees e JOIN departments d ON d.id = e.department_id WHERE e.id = ?`,
      [auth.employeeId!],
    );

    const totalEmployees = db.queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM employees WHERE employment_status = 'Active'")?.cnt ?? 0;
    const activeDepartments = db.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM departments')?.cnt ?? 0;
    const activeProjects = db.queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM projects WHERE status IN ('Active', 'In Progress', 'Planning')")?.cnt ?? 0;
    const completedProjects = db.queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM projects WHERE status = 'Completed'")?.cnt ?? 0;

    const presentToday = db.queryOne<{ cnt: number }>('SELECT COUNT(DISTINCT employee_id) AS cnt FROM attendance_records WHERE attendance_date = ?', [today])?.cnt ?? 0;
    const overallAttendancePct = totalEmployees > 0 ? Math.round((Number(presentToday) / Number(totalEmployees)) * 100) : 0;

    const revEntries = cutoff
      ? db.queryOne<{ total: number }>('SELECT COALESCE(SUM(amount_usd), 0) AS total FROM finance_revenue_entries WHERE recorded_date >= ?', [cutoff])?.total ?? 0
      : db.queryOne<{ total: number }>('SELECT COALESCE(SUM(amount_usd), 0) AS total FROM finance_revenue_entries')?.total ?? 0;
    const paidCustInv = cutoff
      ? db.queryOne<{ total: number }>("SELECT COALESCE(SUM(total_usd), 0) AS total FROM finance_invoices WHERE invoice_type = 'Customer' AND status = 'Paid' AND issue_date >= ?", [cutoff])?.total ?? 0
      : db.queryOne<{ total: number }>("SELECT COALESCE(SUM(total_usd), 0) AS total FROM finance_invoices WHERE invoice_type = 'Customer' AND status = 'Paid'")?.total ?? 0;
    const companyRevenue = Number(revEntries) + Number(paidCustInv);

    const empExpTotal = cutoff
      ? db.queryOne<{ total: number }>("SELECT COALESCE(SUM(amount), 0) AS total FROM expenses WHERE status IN ('Approved', 'Paid') AND expense_date >= ?", [cutoff])?.total ?? 0
      : db.queryOne<{ total: number }>("SELECT COALESCE(SUM(amount), 0) AS total FROM expenses WHERE status IN ('Approved', 'Paid')")?.total ?? 0;
    const paidVendorInv = cutoff
      ? db.queryOne<{ total: number }>("SELECT COALESCE(SUM(total_usd), 0) AS total FROM finance_invoices WHERE invoice_type = 'Vendor' AND status = 'Paid' AND issue_date >= ?", [cutoff])?.total ?? 0
      : db.queryOne<{ total: number }>("SELECT COALESCE(SUM(total_usd), 0) AS total FROM finance_invoices WHERE invoice_type = 'Vendor' AND status = 'Paid'")?.total ?? 0;
    const companyExpenses = Number(empExpTotal) + Number(paidVendorInv);

    const budgets = db.queryOne<{ annual: number; utilized: number }>(
      'SELECT COALESCE(SUM(annual_budget_usd), 0) AS annual, COALESCE(SUM(utilized_budget_usd), 0) AS utilized FROM department_details',
    );
    const availableBudget = Math.max(0, Number(budgets?.annual ?? 0) - Number(budgets?.utilized ?? 0));

    const pendingProposals = db.queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM project_proposals WHERE status = 'Submitted for Approval'")?.cnt ?? 0;
    const pendingPdoReqs = db.queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM pdo_budget_requests WHERE status = 'Pending Approval'")?.cnt ?? 0;
    const pendingDeptBudgets = db.queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM department_budget_requests WHERE status LIKE 'Pending%'")?.cnt ?? 0;
    const pendingEsc = db.queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM manager_escalations WHERE status != 'Resolved' AND status != 'Closed'")?.cnt ?? 0;

    const strategicGoalsOnTrack = db.queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM ceo_strategic_goals WHERE status = 'On Track'")?.cnt ?? 0;
    const criticalIssuesOpen = db.queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM team_issues WHERE status NOT IN ('Resolved', 'Closed')")?.cnt ?? 0;

    const totalTasks = db.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM tasks')?.cnt ?? 0;
    const completedTasks = db.queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM tasks WHERE status = 'Completed'")?.cnt ?? 0;
    const inProgressTasks = db.queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM tasks WHERE status IN ('In Progress', 'Accepted', 'Submitted', 'Under Review')")?.cnt ?? 0;
    const overdueTasks = db.queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM tasks WHERE status = 'Overdue'")?.cnt ?? 0;
    const taskCompletionRate = totalTasks > 0 ? Math.round((Number(completedTasks) / Number(totalTasks)) * 100) : 0;

    const deptAnalytics = db.queryAll(
      `SELECT d.id, d.code, d.name,
         (SELECT COUNT(*) FROM employees e WHERE e.department_id = d.id AND e.employment_status = 'Active') AS headcount,
         (SELECT COUNT(*) FROM projects p WHERE p.department_id = d.id) AS project_count,
         (SELECT COUNT(*) FROM tasks t WHERE t.department_id = d.id AND t.status = 'Completed') AS tasks_completed,
         (SELECT COUNT(*) FROM tasks t WHERE t.department_id = d.id) AS total_tasks,
         COALESCE(dd.annual_budget_usd, 0) AS annual_budget_usd,
         COALESCE(dd.utilized_budget_usd, 0) AS utilized_budget_usd
       FROM departments d
       LEFT JOIN department_details dd ON dd.department_id = d.id
       ORDER BY d.name ASC`,
    );

    const projectStatusBreakdown = db.queryAll<{ status: string; count: number }>(
      'SELECT status, COUNT(*) AS count FROM projects GROUP BY status',
    );
    const recentAudit = db.queryAll(
      'SELECT action, entity_type, entity_id, created_at FROM audit_logs ORDER BY created_at DESC LIMIT 6',
    );
    const recentDecisions = db.queryAll(
      'SELECT entity_type, entity_id, decision, decided_by_name, created_at FROM ceo_executive_decisions ORDER BY created_at DESC LIMIT 5',
    );

    const notifications = db.queryAll('SELECT * FROM notifications WHERE employee_id = ? ORDER BY created_at DESC LIMIT 10', [
      auth.employeeId!,
    ]);

    res.json({
      range,
      profile: { ...profile, currentDate: today },
      summaryCards: {
        totalEmployees: Number(totalEmployees),
        activeDepartments: Number(activeDepartments),
        activeProjects: Number(activeProjects),
        completedProjects: Number(completedProjects),
        overallAttendancePct,
        companyRevenue,
        companyExpenses,
        availableBudget,
        annualBudgetTotal: Number(budgets?.annual ?? 0),
        utilizedBudgetTotal: Number(budgets?.utilized ?? 0),
        pendingExecutiveApprovals: Number(pendingProposals) + Number(pendingPdoReqs) + Number(pendingDeptBudgets) + Number(pendingEsc),
        strategicGoalsOnTrack: Number(strategicGoalsOnTrack),
        criticalIssuesOpen: Number(criticalIssuesOpen),
        taskCompletionRate,
      },
      charts: {
        projectStatusBreakdown,
        taskBreakdown: {
          completed: Number(completedTasks),
          inProgress: Number(inProgressTasks),
          overdue: Number(overdueTasks),
          total: Number(totalTasks),
        },
      },
      deptAnalytics,
      recentAudit,
      recentDecisions,
      notifications,
    });
  });

  // Global Executive Search across Employees, Departments, Projects, Goals, Risks
  router.get('/search', (req, res) => {
    const q = String(req.query.q ?? '').trim();
    if (!q) {
      res.json({ results: [] });
      return;
    }
    const like = `%${q}%`;
    const employees = db.queryAll<{ id: number; full_name: string; designation: string }>(
      'SELECT id, full_name, designation FROM employees WHERE full_name LIKE ? OR employee_code LIKE ? OR designation LIKE ? LIMIT 5',
      [like, like, like],
    );
    const departments = db.queryAll<{ id: number; name: string; code: string }>(
      'SELECT id, name, code FROM departments WHERE name LIKE ? OR code LIKE ? LIMIT 4',
      [like, like],
    );
    const projects = db.queryAll<{ id: number; name: string; code: string }>(
      'SELECT id, name, code FROM projects WHERE name LIKE ? OR code LIKE ? LIMIT 5',
      [like, like],
    );
    const goals = db.queryAll<{ id: number; title: string; goal_code: string }>(
      'SELECT id, title, goal_code FROM ceo_strategic_goals WHERE title LIKE ? OR pillar LIKE ? LIMIT 4',
      [like, like],
    );

    const results = [
      ...employees.map((e) => ({ kind: 'Workforce', title: e.full_name, subtitle: e.designation, module: 'workforce' })),
      ...departments.map((d) => ({ kind: 'Department', title: d.name, subtitle: d.code, module: 'departments' })),
      ...projects.map((p) => ({ kind: 'Project', title: p.name, subtitle: p.code, module: 'projects' })),
      ...goals.map((g) => ({ kind: 'Strategic Goal', title: g.title, subtitle: g.goal_code, module: 'goals' })),
    ];
    res.json({ results });
  });

  // Separation of duties: CEO cannot directly execute Finance payroll payments
  router.post('/finance/execute-payment', (_req, res) => {
    res.status(403).json({ message: 'Forbidden: Payment execution is exclusively controlled by the Finance Portal workflow.' });
  });

  router.get('/departments', (_req, res) => {
    const departments = db.queryAll(
      `SELECT d.*, dd.mission, COALESCE(dd.status, 'Active') AS status,
         COALESCE(dd.annual_budget_usd, 0) AS annual_budget_usd,
         COALESCE(dd.utilized_budget_usd, 0) AS utilized_budget_usd,
         (SELECT COUNT(*) FROM employees e WHERE e.department_id = d.id) AS headcount,
         (SELECT COUNT(*) FROM projects p WHERE p.department_id = d.id) AS project_count
       FROM departments d LEFT JOIN department_details dd ON dd.department_id = d.id ORDER BY d.name ASC`,
    );
    const leadership = db.queryAll(
      `SELECT e.id, e.employee_code, e.full_name, e.designation, d.name AS department_name, u.role
       FROM employees e
       JOIN users u ON u.id = e.user_id
       JOIN departments d ON d.id = e.department_id
       WHERE u.role IN ('manager', 'team_leader', 'hr', 'finance', 'pdo')
       ORDER BY u.role ASC, e.full_name ASC`,
    );
    res.json({ departments, leadership });
  });

  router.post('/departments', (req, res) => {
    const auth = req.auth!;
    const code = String(req.body?.code ?? '').trim().toUpperCase();
    const name = String(req.body?.name ?? '').trim();
    const headName = String(req.body?.headName ?? auth.fullName).trim();
    const mission = String(req.body?.mission ?? 'Strategic enterprise division.').trim();
    const annualBudgetUsd = Math.max(0, Number(req.body?.annualBudgetUsd ?? 100000));
    if (!code || !name) {
      res.status(400).json({ message: 'Department code and name are required.' });
      return;
    }
    if (db.queryOne('SELECT id FROM departments WHERE code = ? OR name = ?', [code, name])) {
      res.status(409).json({ message: `Department ${code} / ${name} already exists.` });
      return;
    }
    const ts = nowIso();
    let newId = 0;
    db.transaction(() => {
      const ins = db.run(
        'INSERT INTO departments (code, name, head_name, created_at) VALUES (?, ?, ?, ?)',
        [code, name, headName, ts],
        false,
      );
      newId = ins.lastInsertRowid;
      db.run(
        `INSERT INTO department_details (department_id, mission, targets_json, status, annual_budget_usd, utilized_budget_usd, updated_at)
         VALUES (?, ?, '[]', 'Active', ?, 0, ?)`,
        [newId, mission, annualBudgetUsd, ts],
        false,
      );
    });
    writeAuditLog(db, {
      userId: auth.userId,
      employeeId: auth.employeeId,
      action: 'CEO_DEPARTMENT_CREATED',
      entityType: 'department',
      entityId: newId,
      details: { code, name },
      ipAddress: req.ip,
    });
    res.status(201).json({ department: db.queryOne('SELECT * FROM departments WHERE id = ?', [newId]) });
  });

  router.patch('/departments/:id', (req, res) => {
    const auth = req.auth!;
    const deptId = Number(req.params.id);
    const dept = db.queryOne('SELECT id FROM departments WHERE id = ?', [deptId]);
    if (!dept) {
      res.status(404).json({ message: 'Department not found.' });
      return;
    }
    const mission = String(req.body?.mission ?? '').trim();
    const status = String(req.body?.status ?? 'Active').trim();
    db.run(
      `INSERT INTO department_details (department_id, mission, targets_json, status, annual_budget_usd, utilized_budget_usd, updated_at)
       VALUES (?, ?, '[]', ?, 100000, 0, ?)
       ON CONFLICT(department_id) DO UPDATE SET
         mission = COALESCE(NULLIF(excluded.mission, ''), department_details.mission),
         status = excluded.status, updated_at = excluded.updated_at`,
      [deptId, mission, status, nowIso()],
    );
    writeAuditLog(db, {
      userId: auth.userId,
      employeeId: auth.employeeId,
      action: 'CEO_DEPARTMENT_UPDATED',
      entityType: 'department',
      entityId: deptId,
      details: { mission, status },
      ipAddress: req.ip,
    });
    res.json({ ok: true });
  });

  router.get('/workforce', (_req, res) => {
    const today = new Date().toISOString().slice(0, 10);
    // Excludes sensitive personal banking, private phone, address, or individual salary numbers
    const employees = db.queryAll(
      `SELECT e.id, e.employee_code, e.full_name, e.designation, e.employment_type, e.joining_date,
         e.reporting_manager_name, e.work_location, e.employment_status, d.name AS department_name, u.role
       FROM employees e
       JOIN departments d ON d.id = e.department_id
       JOIN users u ON u.id = e.user_id
       ORDER BY d.name ASC, e.full_name ASC`,
    );
    const presentToday = db.queryOne<{ cnt: number }>('SELECT COUNT(DISTINCT employee_id) AS cnt FROM attendance_records WHERE attendance_date = ?', [today])?.cnt ?? 0;
    const onLeaveToday = db.queryOne<{ cnt: number }>("SELECT COUNT(DISTINCT employee_id) AS cnt FROM leave_applications WHERE status = 'Approved' AND ? BETWEEN start_date AND end_date", [today])?.cnt ?? 0;
    res.json({ employees, stats: { total: employees.length, presentToday: Number(presentToday), onLeaveToday: Number(onLeaveToday) } });
  });

  router.patch('/workforce/:employeeId/reporting', (req, res) => {
    const auth = req.auth!;
    const employeeId = Number(req.params.employeeId);
    const reportingManagerName = String(req.body?.reportingManagerName ?? '').trim();
    if (!reportingManagerName) {
      res.status(400).json({ message: 'Reporting manager name is required.' });
      return;
    }
    db.run('UPDATE employees SET reporting_manager_name = ?, updated_at = ? WHERE id = ?', [reportingManagerName, nowIso(), employeeId]);
    writeAuditLog(db, {
      userId: auth.userId,
      employeeId: auth.employeeId,
      action: 'CEO_REPORTING_LINE_UPDATED',
      entityType: 'employee',
      entityId: employeeId,
      details: { reportingManagerName },
      ipAddress: req.ip,
    });
    res.json({ ok: true });
  });

  router.get('/projects', (_req, res) => {
    const projects = db.queryAll(
      `SELECT p.*, d.name AS department_name FROM projects p JOIN departments d ON d.id = p.department_id ORDER BY p.end_date ASC`,
    );
    const proposals = db.queryAll(
      `SELECT pp.*, d.name AS department_name, e.full_name AS submitted_by_name
       FROM project_proposals pp JOIN departments d ON d.id = pp.department_id JOIN employees e ON e.id = pp.submitted_by_employee_id
       ORDER BY pp.created_at DESC`,
    );
    const departments = db.queryAll('SELECT id, name FROM departments ORDER BY name ASC');
    res.json({ projects, proposals, departments });
  });

  router.post('/projects', (req, res) => {
    const auth = req.auth!;
    const name = String(req.body?.name ?? '').trim();
    const description = String(req.body?.description ?? '').trim();
    const departmentId = Number(req.body?.departmentId);
    const managerName = String(req.body?.managerName ?? auth.fullName).trim();
    const startDate = String(req.body?.startDate ?? '').trim();
    const endDate = String(req.body?.endDate ?? '').trim();
    if (!name || !departmentId || !startDate || !endDate) {
      res.status(400).json({ message: 'Project name, department, start date, and end date are required.' });
      return;
    }
    const code = `PRJ-EXEC-${Math.floor(100 + Math.random() * 900)}`;
    const ins = db.run(
      `INSERT INTO projects (code, name, description, department_id, manager_name, start_date, end_date, status, progress_percent)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'Active', 0)`,
      [code, name, description || name, departmentId, managerName, startDate, endDate],
    );
    writeAuditLog(db, {
      userId: auth.userId,
      employeeId: auth.employeeId,
      action: 'CEO_STRATEGIC_PROJECT_LAUNCHED',
      entityType: 'project',
      entityId: ins.lastInsertRowid,
      details: { code, name },
      ipAddress: req.ip,
    });
    res.status(201).json({ project: db.queryOne('SELECT * FROM projects WHERE id = ?', [ins.lastInsertRowid]) });
  });

  router.patch('/projects/:id', (req, res) => {
    const auth = req.auth!;
    const id = Number(req.params.id);
    const proj = db.queryOne<Record<string, any>>('SELECT * FROM projects WHERE id = ?', [id]);
    if (!proj) {
      res.status(404).json({ message: 'Project not found.' });
      return;
    }
    const status = String(req.body?.status ?? proj.status);
    const progressPercent = req.body?.progressPercent !== undefined ? Math.min(100, Math.max(0, Number(req.body.progressPercent))) : proj.progress_percent;
    db.run('UPDATE projects SET status = ?, progress_percent = ? WHERE id = ?', [status, progressPercent, id]);
    writeAuditLog(db, {
      userId: auth.userId,
      employeeId: auth.employeeId,
      action: 'CEO_PROJECT_STATUS_UPDATED',
      entityType: 'project',
      entityId: id,
      details: { status, progressPercent },
      ipAddress: req.ip,
    });
    res.json({ project: db.queryOne('SELECT * FROM projects WHERE id = ?', [id]) });
  });

  router.get('/financial-oversight', (_req, res) => {
    const deptBudgets = db.queryAll(
      `SELECT d.id, d.name, COALESCE(dd.annual_budget_usd, 0) AS annual_budget_usd, COALESCE(dd.utilized_budget_usd, 0) AS utilized_budget_usd
       FROM departments d LEFT JOIN department_details dd ON dd.department_id = d.id ORDER BY d.name ASC`,
    );
    const payrollSummary = db.queryAll('SELECT cycle_code, pay_month, pay_year, status, total_gross_usd, total_net_usd FROM finance_payroll_cycles ORDER BY pay_year DESC, pay_month DESC');
    const recentInvoices = db.queryAll('SELECT invoice_number, invoice_type, party_name, total_usd, status, due_date FROM finance_invoices ORDER BY issue_date DESC LIMIT 10');
    const revenueEntries = db.queryAll('SELECT source_name, category, amount_usd, recorded_date, reference_code FROM finance_revenue_entries ORDER BY recorded_date DESC');
    res.json({ deptBudgets, payrollSummary, recentInvoices, revenueEntries });
  });

  router.get('/goals', (_req, res) => {
    res.json({ goals: db.queryAll('SELECT * FROM ceo_strategic_goals ORDER BY created_at DESC') });
  });

  router.post('/goals', (req, res) => {
    const auth = req.auth!;
    const title = String(req.body?.title ?? '').trim();
    const pillar = String(req.body?.pillar ?? 'Growth & Strategy').trim();
    const ownerName = String(req.body?.ownerName ?? 'Executive Team').trim();
    const targetValue = Math.max(1, Number(req.body?.targetValue ?? 100));
    const currentValue = Math.max(0, Number(req.body?.currentValue ?? 0));
    const unit = String(req.body?.unit ?? '%').trim();
    const targetQuarter = String(req.body?.targetQuarter ?? 'Q1 2027').trim();

    if (!title) {
      res.status(400).json({ message: 'Strategic goal title is required.' });
      return;
    }
    const ts = nowIso();
    const code = `OBJ-${new Date().getFullYear()}-${Math.floor(10 + Math.random() * 90)}`;
    const ins = db.run(
      `INSERT INTO ceo_strategic_goals (goal_code, title, pillar, owner_name, target_value, current_value, unit, target_quarter, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'On Track', ?, ?)`,
      [code, title, pillar, ownerName, targetValue, currentValue, unit, targetQuarter, ts, ts],
    );
    writeAuditLog(db, {
      userId: auth.userId,
      employeeId: auth.employeeId,
      action: 'CEO_STRATEGIC_GOAL_CREATED',
      entityType: 'ceo_strategic_goal',
      entityId: ins.lastInsertRowid,
      details: { code, title },
      ipAddress: req.ip,
    });
    res.status(201).json({ goal: db.queryOne('SELECT * FROM ceo_strategic_goals WHERE id = ?', [ins.lastInsertRowid]) });
  });

  router.patch('/goals/:id', (req, res) => {
    const id = Number(req.params.id);
    const goal = db.queryOne<Record<string, any>>('SELECT * FROM ceo_strategic_goals WHERE id = ?', [id]);
    if (!goal) {
      res.status(404).json({ message: 'Strategic goal not found.' });
      return;
    }
    const currentValue = req.body?.currentValue !== undefined ? Math.max(0, Number(req.body.currentValue)) : goal.current_value;
    const status = String(req.body?.status ?? goal.status);
    db.run('UPDATE ceo_strategic_goals SET current_value = ?, status = ?, updated_at = ? WHERE id = ?', [currentValue, status, nowIso(), id]);
    res.json({ goal: db.queryOne('SELECT * FROM ceo_strategic_goals WHERE id = ?', [id]) });
  });

  router.delete('/goals/:id', (req, res) => {
    const id = Number(req.params.id);
    db.run('DELETE FROM ceo_strategic_goals WHERE id = ?', [id]);
    res.json({ ok: true });
  });

  router.get('/approvals', (_req, res) => {
    const proposals = db.queryAll(
      `SELECT pp.*, d.name AS department_name, e.full_name AS submitted_by_name
       FROM project_proposals pp JOIN departments d ON d.id = pp.department_id JOIN employees e ON e.id = pp.submitted_by_employee_id
       ORDER BY pp.created_at DESC`,
    );
    const pdoRequests = db.queryAll(
      `SELECT pbr.*, p.name AS project_name, e.full_name AS requester_name
       FROM pdo_budget_requests pbr JOIN projects p ON p.id = pbr.project_id JOIN employees e ON e.id = pbr.pdo_employee_id
       ORDER BY pbr.created_at DESC`,
    );
    const deptBudgetRequests = db.queryAll(
      `SELECT dbr.*, d.name AS department_name, e.full_name AS manager_name
       FROM department_budget_requests dbr JOIN departments d ON d.id = dbr.department_id JOIN employees e ON e.id = dbr.manager_employee_id
       ORDER BY dbr.created_at DESC`,
    );
    const escalations = db.queryAll(
      `SELECT me.*, d.name AS department_name, e.full_name AS manager_name
       FROM manager_escalations me JOIN departments d ON d.id = me.department_id JOIN employees e ON e.id = me.manager_employee_id
       ORDER BY me.created_at DESC`,
    );
    const decisions = db.queryAll('SELECT * FROM ceo_executive_decisions ORDER BY created_at DESC LIMIT 20');
    res.json({ proposals, pdoRequests, deptBudgetRequests, escalations, decisions });
  });

  router.post('/approvals/:kind/:id', (req, res) => {
    const auth = req.auth!;
    const kind = String(req.params.kind);
    const id = Number(req.params.id);
    const decision = req.body?.decision === 'Rejected' ? 'Rejected' : 'Approved';
    const rationale = String(req.body?.rationale ?? '').trim();
    const ts = nowIso();

    if (kind === 'proposal') {
      const prop = db.queryOne<Record<string, any>>('SELECT * FROM project_proposals WHERE id = ?', [id]);
      if (!prop) {
        res.status(404).json({ message: 'Proposal not found.' });
        return;
      }
      db.transaction(() => {
        db.run(
          'UPDATE project_proposals SET status = ?, approved_by = ?, decision_notes = ?, updated_at = ? WHERE id = ?',
          [decision, auth.fullName, rationale, ts, id],
          false,
        );
        if (decision === 'Approved') {
          const code = `PRJ-${new Date().getFullYear()}-${id}`;
          const pIns = db.run(
            `INSERT OR IGNORE INTO projects (code, name, description, department_id, manager_name, start_date, end_date, status, progress_percent)
             VALUES (?, ?, ?, ?, ?, ?, ?, 'Planning', 0)`,
            [code, prop.title, prop.objectives, prop.department_id, auth.fullName, prop.start_date, prop.target_end_date],
            false,
          );
          if (pIns.lastInsertRowid) {
            db.run(
              `INSERT OR IGNORE INTO pdo_project_assignments (project_id, pdo_employee_id, assigned_by, assigned_at)
               VALUES (?, ?, ?, ?)`,
              [pIns.lastInsertRowid, prop.submitted_by_employee_id, auth.fullName, ts],
              false,
            );
          }
        }
        db.run(
          `INSERT INTO ceo_executive_decisions (entity_type, entity_id, decision, rationale, decided_by_employee_id, decided_by_name, created_at)
           VALUES ('project_proposal', ?, ?, ?, ?, ?, ?)`,
          [id, decision, rationale, auth.employeeId!, auth.fullName, ts],
          false,
        );
      });
    } else if (kind === 'pdo-request') {
      const reqRow = db.queryOne('SELECT id FROM pdo_budget_requests WHERE id = ?', [id]);
      if (!reqRow) {
        res.status(404).json({ message: 'PDO request not found.' });
        return;
      }
      db.transaction(() => {
        db.run('UPDATE pdo_budget_requests SET status = ?, reviewed_by = ? WHERE id = ?', [decision, auth.fullName, id], false);
        db.run(
          `INSERT INTO ceo_executive_decisions (entity_type, entity_id, decision, rationale, decided_by_employee_id, decided_by_name, created_at)
           VALUES ('pdo_budget_request', ?, ?, ?, ?, ?, ?)`,
          [id, decision, rationale, auth.employeeId!, auth.fullName, ts],
          false,
        );
      });
    } else if (kind === 'dept-budget') {
      const reqRow = db.queryOne<Record<string, any>>('SELECT * FROM department_budget_requests WHERE id = ?', [id]);
      if (!reqRow) {
        res.status(404).json({ message: 'Department budget request not found.' });
        return;
      }
      db.transaction(() => {
        db.run('UPDATE department_budget_requests SET status = ? WHERE id = ?', [decision, id], false);
        if (decision === 'Approved') {
          db.run(
            'UPDATE department_details SET annual_budget_usd = annual_budget_usd + ?, updated_at = ? WHERE department_id = ?',
            [reqRow.amount_usd, ts, reqRow.department_id],
            false,
          );
        }
        db.run(
          `INSERT INTO ceo_executive_decisions (entity_type, entity_id, decision, rationale, decided_by_employee_id, decided_by_name, created_at)
           VALUES ('department_budget_request', ?, ?, ?, ?, ?, ?)`,
          [id, decision, rationale, auth.employeeId!, auth.fullName, ts],
          false,
        );
      });
    } else if (kind === 'escalation') {
      const esc = db.queryOne('SELECT id FROM manager_escalations WHERE id = ?', [id]);
      if (!esc) {
        res.status(404).json({ message: 'Escalation not found.' });
        return;
      }
      const nextStatus = decision === 'Approved' ? 'Resolved' : 'Closed';
      db.transaction(() => {
        db.run('UPDATE manager_escalations SET status = ? WHERE id = ?', [nextStatus, id], false);
        db.run(
          `INSERT INTO ceo_executive_decisions (entity_type, entity_id, decision, rationale, decided_by_employee_id, decided_by_name, created_at)
           VALUES ('manager_escalation', ?, ?, ?, ?, ?, ?)`,
          [id, nextStatus, rationale, auth.employeeId!, auth.fullName, ts],
          false,
        );
      });
    } else {
      res.status(400).json({ message: 'Unsupported executive approval entity kind.' });
      return;
    }

    writeAuditLog(db, {
      userId: auth.userId,
      employeeId: auth.employeeId,
      action: `CEO_DECISION_${kind.toUpperCase()}`,
      entityType: kind,
      entityId: id,
      details: { decision, rationale },
      ipAddress: req.ip,
    });
    res.json({ ok: true, decision });
  });

  router.get('/risks', (_req, res) => {
    const issues = db.queryAll(
      `SELECT ti.*, d.name AS department_name FROM team_issues ti JOIN teams t ON t.id = ti.team_id JOIN departments d ON d.id = t.department_id ORDER BY ti.created_at DESC`,
    );
    const escalations = db.queryAll(
      `SELECT me.*, d.name AS department_name, e.full_name AS manager_name FROM manager_escalations me JOIN departments d ON d.id = me.department_id JOIN employees e ON e.id = me.manager_employee_id ORDER BY me.created_at DESC`,
    );
    res.json({ issues, escalations });
  });

  router.patch('/risks/issue/:id', (req, res) => {
    const auth = req.auth!;
    const id = Number(req.params.id);
    const status = ['Open', 'Investigating', 'In Progress', 'Blocked', 'Resolved', 'Closed'].includes(req.body?.status) ? req.body.status : 'Resolved';
    db.run('UPDATE team_issues SET status = ?, updated_at = ? WHERE id = ?', [status, nowIso(), id]);
    writeAuditLog(db, {
      userId: auth.userId,
      employeeId: auth.employeeId,
      action: 'CEO_RISK_STATUS_UPDATED',
      entityType: 'team_issue',
      entityId: id,
      details: { status },
      ipAddress: req.ip,
    });
    res.json({ ok: true });
  });

  router.get('/communication', (_req, res) => {
    const announcements = db.queryAll("SELECT * FROM announcements WHERE scope IN ('Company', 'News', 'Notice') OR department_id IS NULL ORDER BY published_at DESC LIMIT 20");
    const meetings = db.queryAll('SELECT * FROM meetings ORDER BY start_datetime DESC LIMIT 15');
    res.json({ announcements, meetings });
  });

  router.post('/announcements', (req, res) => {
    const auth = req.auth!;
    const title = String(req.body?.title ?? '').trim();
    const content = String(req.body?.content ?? req.body?.body ?? '').trim();
    const isPinned = req.body?.priority === 'High' || req.body?.isPinned ? 1 : 0;
    const rawScope = String(req.body?.scope ?? 'Company');
    const scope = ['Company', 'Department', 'Team', 'News', 'Notice'].includes(rawScope) ? rawScope : 'Notice';
    if (!title || !content) {
      res.status(400).json({ message: 'Announcement title and message body are required.' });
      return;
    }
    const ins = db.run(
      `INSERT INTO announcements (title, body, scope, author_name, is_pinned, published_at) VALUES (?, ?, ?, ?, ?, ?)`,
      [title, content, scope, `${auth.fullName} (CEO)`, isPinned, nowIso()],
    );
    res.status(201).json({ announcement: db.queryOne('SELECT * FROM announcements WHERE id = ?', [ins.lastInsertRowid]) });
  });

  router.post('/meetings', (req, res) => {
    const auth = req.auth!;
    const title = String(req.body?.title ?? '').trim();
    const meetingDate = String(req.body?.meetingDate ?? '').trim();
    const startTime = String(req.body?.startTime ?? '10:00').trim();
    const endTime = String(req.body?.endTime ?? '11:00').trim();
    const location = String(req.body?.location ?? 'Executive Boardroom / Video').trim();
    const meetingLink = String(req.body?.meetingLink ?? '').trim();
    const agenda = String(req.body?.agenda ?? '').trim();
    if (!title || !meetingDate) {
      res.status(400).json({ message: 'Meeting title and date are required.' });
      return;
    }
    const startDatetime = `${meetingDate}T${startTime}`;
    const endDatetime = `${meetingDate}T${endTime}`;
    const ins = db.run(
      `INSERT INTO meetings (title, agenda, organizer_name, organizer_email, start_datetime, end_datetime, location, meeting_link, notes, attachments_json, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, '', '[]', 'Scheduled')`,
      [title, agenda || 'Executive strategic sync', `${auth.fullName} (CEO)`, auth.email, startDatetime, endDatetime, location, meetingLink],
    );
    res.status(201).json({ meeting: db.queryOne('SELECT * FROM meetings WHERE id = ?', [ins.lastInsertRowid]) });
  });

  router.get('/reports/export', (req, res) => {
    const kind = String(req.query.kind ?? 'Executive Board Summary');
    const format = String(req.query.format ?? 'csv');
    const depts = db.queryAll<Record<string, any>>(
      `SELECT d.code, d.name,
         (SELECT COUNT(*) FROM employees e WHERE e.department_id = d.id) AS headcount,
         (SELECT COUNT(*) FROM projects p WHERE p.department_id = d.id) AS projects,
         (SELECT COUNT(*) FROM tasks t WHERE t.department_id = d.id AND t.status = 'Completed') AS completed_tasks,
         COALESCE(dd.annual_budget_usd, 0) AS annual_budget,
         COALESCE(dd.utilized_budget_usd, 0) AS utilized_budget
       FROM departments d LEFT JOIN department_details dd ON dd.department_id = d.id ORDER BY d.name ASC`,
    );

    if (format === 'html') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="bgg-executive-report.html"');
      res.send(`<!doctype html><html><head><meta charset="utf-8"><title>${kind}</title>
        <style>body{font-family:Arial,sans-serif;margin:32px;color:#14243A}h1{color:#1264D8}table{width:100%;border-collapse:collapse;margin-top:14px}th,td{border:1px solid #DCE3EC;padding:8px;text-align:left}th{background:#F1F4F8}</style></head>
        <body><h1>BRIGHT GRID GLOBAL — ${kind}</h1>
        <p>Issued by Office of the CEO: ${req.auth!.fullName}</p>
        <table><tr><th>Code</th><th>Department</th><th>Headcount</th><th>Projects</th><th>Completed Tasks</th><th>Annual Budget</th><th>Utilized</th></tr>
        ${depts.map((d) => `<tr><td>${d.code}</td><td>${d.name}</td><td>${d.headcount}</td><td>${d.projects}</td><td>${d.completed_tasks}</td><td>$${Number(d.annual_budget).toLocaleString()}</td><td>$${Number(d.utilized_budget).toLocaleString()}</td></tr>`).join('')}
        </table></body></html>`);
      return;
    }

    const lines = [
      'Code,Department,Headcount,Projects,CompletedTasks,AnnualBudgetUSD,UtilizedBudgetUSD',
      ...depts.map((d) => `${d.code},"${d.name}",${d.headcount},${d.projects},${d.completed_tasks},${d.annual_budget},${d.utilized_budget}`),
    ];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="bgg-executive-report.csv"');
    res.send(lines.join('\n'));
  });

  router.get('/notifications', (req, res) => {
    res.json({
      notifications: db.queryAll('SELECT * FROM notifications WHERE employee_id = ? ORDER BY created_at DESC', [
        req.auth!.employeeId!,
      ]),
    });
  });

  router.patch('/notifications/:id/read', (req, res) => {
    const id = req.params.id;
    if (id === 'all') {
      db.run('UPDATE notifications SET is_read = 1 WHERE employee_id = ?', [req.auth!.employeeId!]);
    } else {
      db.run('UPDATE notifications SET is_read = 1 WHERE id = ? AND employee_id = ?', [Number(id), req.auth!.employeeId!]);
    }
    res.json({ ok: true });
  });

  router.get('/profile', (req, res) => {
    const profile = db.queryOne(
      'SELECT e.*, d.name AS department_name FROM employees e JOIN departments d ON d.id = e.department_id WHERE e.id = ?',
      [req.auth!.employeeId!],
    );
    const loginHistory = db.queryAll(
      'SELECT email, status, ip_address, user_agent, created_at FROM login_history WHERE user_id = ? ORDER BY created_at DESC LIMIT 8',
      [req.auth!.userId],
    );
    const auditTrail = db.queryAll(
      'SELECT action, entity_type, entity_id, created_at FROM audit_logs WHERE employee_id = ? ORDER BY created_at DESC LIMIT 10',
      [req.auth!.employeeId!],
    );
    res.json({ profile, loginHistory, auditTrail });
  });

  router.patch('/profile', (req, res) => {
    const workLocation = String(req.body?.workLocation ?? '').trim();
    const phone = String(req.body?.phone ?? '').trim();
    if (workLocation || phone) {
      db.run(
        `UPDATE employees SET work_location = COALESCE(NULLIF(?, ''), work_location), phone = COALESCE(NULLIF(?, ''), phone), updated_at = ? WHERE id = ?`,
        [workLocation, phone, nowIso(), req.auth!.employeeId!],
      );
    }
    res.json({
      profile: db.queryOne(
        'SELECT e.*, d.name AS department_name FROM employees e JOIN departments d ON d.id = e.department_id WHERE e.id = ?',
        [req.auth!.employeeId!],
      ),
    });
  });

  return router;
}
