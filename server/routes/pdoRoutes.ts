import { Router } from 'express';
import type { AppDatabase } from '../db/database';
import { createAuthMiddleware, writeAuditLog } from '../middleware/auth';
import { nowIso } from '../utils/crypto';

function isProjectAssigned(db: AppDatabase, pdoEmployeeId: number, projectId: number): boolean {
  const row = db.queryOne<{ id: number }>(
    'SELECT id FROM pdo_project_assignments WHERE project_id = ? AND pdo_employee_id = ?',
    [projectId, pdoEmployeeId],
  );
  return Boolean(row);
}

export function createPdoRoutes(db: AppDatabase): Router {
  const router = Router();
  const { requirePdo } = createAuthMiddleware(db);

  router.use(requirePdo);

  router.get('/overview', (req, res) => {
    const auth = req.auth!;
    const today = new Date().toISOString().slice(0, 10);

    const profile = db.queryOne<Record<string, any>>(
      `SELECT e.*, d.name AS department_name FROM employees e JOIN departments d ON d.id = e.department_id WHERE e.id = ?`,
      [auth.employeeId!],
    );

    const projects = db.queryAll<Record<string, any>>(
      `SELECT p.*, d.name AS department_name
       FROM projects p
       JOIN pdo_project_assignments ppa ON ppa.project_id = p.id
       JOIN departments d ON d.id = p.department_id
       WHERE ppa.pdo_employee_id = ?
       ORDER BY p.end_date ASC`,
      [auth.employeeId!],
    );

    const assignedIds = projects.map((p) => p.id);
    const idPlaceholders = assignedIds.length > 0 ? assignedIds.map(() => '?').join(',') : '-1';

    const upcomingMilestones =
      assignedIds.length > 0
        ? db.queryAll<Record<string, any>>(
            `SELECT pm.*, p.name AS project_name FROM project_milestones pm JOIN projects p ON p.id = pm.project_id
             WHERE pm.project_id IN (${idPlaceholders}) AND pm.status != 'Completed' ORDER BY pm.due_date ASC`,
            assignedIds,
          )
        : [];

    const pendingDeliverables =
      assignedIds.length > 0
        ? db.queryOne<{ cnt: number }>(
            `SELECT COUNT(*) AS cnt FROM tasks WHERE project_id IN (${idPlaceholders}) AND status IN ('New', 'Accepted', 'In Progress', 'Submitted', 'Under Review', 'Rework Required')`,
            assignedIds,
          )?.cnt ?? 0
        : 0;

    const openDefects =
      assignedIds.length > 0
        ? db.queryOne<{ cnt: number }>(
            `SELECT COUNT(*) AS cnt FROM pdo_defects WHERE project_id IN (${idPlaceholders}) AND status NOT IN ('Verified', 'Closed')`,
            assignedIds,
          )?.cnt ?? 0
        : 0;

    const pendingQa =
      assignedIds.length > 0
        ? db.queryOne<{ cnt: number }>(
            `SELECT COUNT(*) AS cnt FROM pdo_qa_reviews WHERE project_id IN (${idPlaceholders}) AND qa_status != 'QA Approved'`,
            assignedIds,
          )?.cnt ?? 0
        : 0;

    const qaApprovedCount =
      assignedIds.length > 0
        ? db.queryOne<{ cnt: number }>(
            `SELECT COUNT(*) AS cnt FROM pdo_qa_reviews WHERE project_id IN (${idPlaceholders}) AND qa_status = 'QA Approved'`,
            assignedIds,
          )?.cnt ?? 0
        : 0;

    const resourceRequests =
      db.queryOne<{ cnt: number }>(
        "SELECT COUNT(*) AS cnt FROM pdo_budget_requests WHERE pdo_employee_id = ? AND status = 'Pending Approval'",
        [auth.employeeId!],
      )?.cnt ?? 0;

    const notifications = db.queryAll(
      'SELECT * FROM notifications WHERE employee_id = ? ORDER BY created_at DESC LIMIT 8',
      [auth.employeeId!],
    );

    res.json({
      profile: { ...profile, currentDate: today },
      summaryCards: {
        totalAssignedProjects: projects.length,
        activeProjects: projects.filter((p) => p.status === 'Active' || p.status === 'In Progress').length,
        inPlanning: projects.filter((p) => p.status === 'Planning').length,
        underDevelopment: projects.filter((p) => p.status === 'Active' || p.status === 'In Progress').length,
        completedProjects: projects.filter((p) => p.status === 'Completed').length,
        delayedProjects: projects.filter((p) => p.status !== 'Completed' && p.end_date < today).length,
        upcomingMilestones: upcomingMilestones.length,
        pendingDeliverables: Number(pendingDeliverables),
        openTechnicalIssues: Number(openDefects),
        projectReviewRequests: Number(pendingQa),
        resourceRequests: Number(resourceRequests),
        qaApprovedCount: Number(qaApprovedCount),
      },
      projects,
      upcomingMilestones,
      notifications,
    });
  });

  // Explicit security block: PDO cannot self-approve proposals/budgets or manage salaries/roles
  router.post('/proposals/:id/approve', (_req, res) => {
    res.status(403).json({ message: 'Forbidden: Project proposal approval requires CEO or authorized Executive sign-off.' });
  });
  router.post('/budget-requests/:id/approve', (_req, res) => {
    res.status(403).json({ message: 'Forbidden: Budget approvals belong to Finance / CEO authority.' });
  });
  router.post('/roles/assign', (_req, res) => {
    res.status(403).json({ message: 'Forbidden: PDO cannot change user roles or HR employment records.' });
  });

  router.get('/proposals', (req, res) => {
    const proposals = db.queryAll(
      `SELECT pp.*, d.name AS department_name FROM project_proposals pp JOIN departments d ON d.id = pp.department_id
       WHERE pp.submitted_by_employee_id = ? ORDER BY pp.created_at DESC`,
      [req.auth!.employeeId!],
    );
    const departments = db.queryAll('SELECT id, name, code FROM departments ORDER BY name ASC');
    res.json({ proposals, departments });
  });

  router.post('/proposals', (req, res) => {
    const auth = req.auth!;
    const title = String(req.body?.title ?? '').trim();
    const departmentId = Number(req.body?.departmentId);
    const objectives = String(req.body?.objectives ?? '').trim();
    const scope = String(req.body?.scope ?? '').trim();
    const deliverablesSummary = String(req.body?.deliverablesSummary ?? '').trim();
    const dependenciesNote = String(req.body?.dependenciesNote ?? '').trim();
    const estimatedBudgetUsd = Math.max(0, Number(req.body?.estimatedBudgetUsd ?? 0));
    const startDate = String(req.body?.startDate ?? '').trim();
    const targetEndDate = String(req.body?.targetEndDate ?? '').trim();
    const submitNow = Boolean(req.body?.submitNow);

    if (!title || !departmentId || !objectives || !scope || !startDate || !targetEndDate) {
      res.status(400).json({ message: 'Title, department, objectives, scope, start date, and target end date are required.' });
      return;
    }

    const ts = nowIso();
    const code = `PROP-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`;
    const status = submitNow ? 'Submitted for Approval' : 'Draft';
    const ins = db.run(
      `INSERT INTO project_proposals (
        proposal_code, title, department_id, submitted_by_employee_id, objectives, scope,
        deliverables_summary, dependencies_note, estimated_budget_usd, start_date, target_end_date,
        status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [code, title, departmentId, auth.employeeId!, objectives, scope, deliverablesSummary, dependenciesNote, estimatedBudgetUsd, startDate, targetEndDate, status, ts, ts],
    );
    writeAuditLog(db, {
      userId: auth.userId,
      employeeId: auth.employeeId,
      action: 'PDO_PROPOSAL_CREATED',
      entityType: 'project_proposal',
      entityId: ins.lastInsertRowid,
      details: { code, status },
      ipAddress: req.ip,
    });
    res.status(201).json({ proposal: db.queryOne('SELECT * FROM project_proposals WHERE id = ?', [ins.lastInsertRowid]) });
  });

  router.patch('/proposals/:id/submit', (req, res) => {
    const auth = req.auth!;
    const id = Number(req.params.id);
    const prop = db.queryOne<Record<string, any>>(
      'SELECT * FROM project_proposals WHERE id = ? AND submitted_by_employee_id = ?',
      [id, auth.employeeId!],
    );
    if (!prop) {
      res.status(404).json({ message: 'Proposal not found or not owned by authenticated PDO.' });
      return;
    }
    db.run("UPDATE project_proposals SET status = 'Submitted for Approval', updated_at = ? WHERE id = ?", [nowIso(), id]);
    res.json({ proposal: db.queryOne('SELECT * FROM project_proposals WHERE id = ?', [id]) });
  });

  router.get('/projects', (req, res) => {
    const empId = req.auth!.employeeId!;
    const projects = db.queryAll<Record<string, any>>(
      `SELECT p.*, d.name AS department_name
       FROM projects p JOIN pdo_project_assignments ppa ON ppa.project_id = p.id JOIN departments d ON d.id = p.department_id
       WHERE ppa.pdo_employee_id = ? ORDER BY p.id ASC`,
      [empId],
    );
    const ids = projects.map((p) => p.id);
    const ph = ids.length > 0 ? ids.map(() => '?').join(',') : '-1';

    const milestones = ids.length > 0 ? db.queryAll(`SELECT pm.*, p.name AS project_name FROM project_milestones pm JOIN projects p ON p.id = pm.project_id WHERE pm.project_id IN (${ph}) ORDER BY pm.due_date ASC`, ids) : [];
    const members = ids.length > 0 ? db.queryAll(`SELECT pm.*, e.full_name, e.employee_code, e.designation, p.name AS project_name FROM project_members pm JOIN employees e ON e.id = pm.employee_id JOIN projects p ON p.id = pm.project_id WHERE pm.project_id IN (${ph}) ORDER BY p.name ASC`, ids) : [];
    const tasks = ids.length > 0 ? db.queryAll(`SELECT t.*, e.full_name AS employee_name, p.name AS project_name FROM tasks t JOIN employees e ON e.id = t.employee_id JOIN projects p ON p.id = t.project_id WHERE t.project_id IN (${ph}) ORDER BY t.due_date ASC`, ids) : [];
    const discussions = ids.length > 0 ? db.queryAll(`SELECT pd.*, p.name AS project_name FROM project_discussions pd JOIN projects p ON p.id = pd.project_id WHERE pd.project_id IN (${ph}) ORDER BY pd.created_at DESC`, ids) : [];

    res.json({ projects, milestones, members, tasks, discussions });
  });

  router.patch('/projects/:id', (req, res) => {
    const auth = req.auth!;
    const projectId = Number(req.params.id);
    if (!isProjectAssigned(db, auth.employeeId!, projectId)) {
      res.status(403).json({ message: 'Forbidden: PDO access restricted to assigned projects only.' });
      return;
    }

    const existing = db.queryOne<Record<string, any>>('SELECT * FROM projects WHERE id = ?', [projectId]);
    if (!existing) {
      res.status(404).json({ message: 'Project not found.' });
      return;
    }

    const progressPercent = req.body?.progressPercent !== undefined ? Math.min(100, Math.max(0, Number(req.body.progressPercent))) : existing.progress_percent;
    const status = String(req.body?.status ?? existing.status);
    const description = String(req.body?.description ?? existing.description);

    db.run('UPDATE projects SET progress_percent = ?, status = ?, description = ? WHERE id = ?', [progressPercent, status, description, projectId]);
    res.json({ project: db.queryOne('SELECT * FROM projects WHERE id = ?', [projectId]) });
  });

  router.post('/milestones', (req, res) => {
    const auth = req.auth!;
    const projectId = Number(req.body?.projectId);
    const title = String(req.body?.title ?? '').trim();
    const dueDate = String(req.body?.dueDate ?? '').trim();
    const deliverables = String(req.body?.deliverables ?? '').trim();

    if (!isProjectAssigned(db, auth.employeeId!, projectId)) {
      res.status(403).json({ message: 'Forbidden: Cannot create milestone on an unassigned project.' });
      return;
    }
    if (!title || !dueDate || !deliverables) {
      res.status(400).json({ message: 'Milestone title, due date, and deliverables are required.' });
      return;
    }

    const ins = db.run(
      `INSERT INTO project_milestones (project_id, title, due_date, status, deliverables) VALUES (?, ?, ?, 'Pending', ?)`,
      [projectId, title, dueDate, deliverables],
    );
    res.status(201).json({ milestone: db.queryOne('SELECT * FROM project_milestones WHERE id = ?', [ins.lastInsertRowid]) });
  });

  router.patch('/milestones/:id', (req, res) => {
    const auth = req.auth!;
    const id = Number(req.params.id);
    const ms = db.queryOne<Record<string, any>>('SELECT * FROM project_milestones WHERE id = ?', [id]);
    if (!ms || !isProjectAssigned(db, auth.employeeId!, ms.project_id)) {
      res.status(403).json({ message: 'Forbidden or milestone not in assigned projects.' });
      return;
    }
    const status = String(req.body?.status ?? ms.status);
    db.run('UPDATE project_milestones SET status = ? WHERE id = ?', [status, id]);
    res.json({ milestone: db.queryOne('SELECT * FROM project_milestones WHERE id = ?', [id]) });
  });

  router.post('/tasks', (req, res) => {
    const auth = req.auth!;
    const projectId = Number(req.body?.projectId);
    const employeeId = Number(req.body?.employeeId);
    const title = String(req.body?.title ?? '').trim();
    const description = String(req.body?.description ?? '').trim();
    const dueDate = String(req.body?.dueDate ?? '').trim();
    const priority = ['Low', 'Medium', 'High', 'Critical'].includes(req.body?.priority) ? req.body.priority : 'Medium';

    if (!isProjectAssigned(db, auth.employeeId!, projectId)) {
      res.status(403).json({ message: 'Forbidden: Cannot assign tasks to an unassigned project.' });
      return;
    }
    const proj = db.queryOne<{ department_id: number }>('SELECT department_id FROM projects WHERE id = ?', [projectId]);
    if (!proj || !employeeId || !title || !dueDate) {
      res.status(400).json({ message: 'Project, assignee, title, and due date are required.' });
      return;
    }

    const ts = nowIso();
    const code = `PDO-TSK-${Math.floor(1000 + Math.random() * 9000)}`;
    const ins = db.run(
      `INSERT INTO tasks (task_code, employee_id, project_id, department_id, title, description, assigned_by, assigned_date, start_date, due_date, priority, status, progress_percent, expected_deliverables, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'New', 0, ?, ?)`,
      [code, employeeId, projectId, proj.department_id, title, description || title, `${auth.fullName} (PDO)`, ts.slice(0, 10), ts.slice(0, 10), dueDate, priority, description || 'Technical Deliverable', ts],
    );
    res.status(201).json({ task: db.queryOne('SELECT * FROM tasks WHERE id = ?', [ins.lastInsertRowid]) });
  });

  router.patch('/tasks/:id/review', (req, res) => {
    const auth = req.auth!;
    const id = Number(req.params.id);
    const task = db.queryOne<Record<string, any>>('SELECT * FROM tasks WHERE id = ?', [id]);
    if (!task || !task.project_id || !isProjectAssigned(db, auth.employeeId!, task.project_id)) {
      res.status(403).json({ message: 'Forbidden: Task is not part of an assigned PDO project.' });
      return;
    }
    const decision = req.body?.decision === 'Completed' ? 'Completed' : 'Rework Required';
    const feedback = String(req.body?.feedback ?? '').trim();
    db.run('UPDATE tasks SET status = ?, manager_feedback = ?, progress_percent = CASE WHEN ? = "Completed" THEN 100 ELSE progress_percent END, updated_at = ? WHERE id = ?', [decision, feedback, decision, nowIso(), id]);
    res.json({ task: db.queryOne('SELECT * FROM tasks WHERE id = ?', [id]) });
  });

  router.get('/quality', (req, res) => {
    const empId = req.auth!.employeeId!;
    const assigned = db.queryAll<{ id: number; name: string }>(
      'SELECT p.id, p.name FROM projects p JOIN pdo_project_assignments ppa ON ppa.project_id = p.id WHERE ppa.pdo_employee_id = ?',
      [empId],
    );
    const ids = assigned.map((p) => p.id);
    const ph = ids.length > 0 ? ids.map(() => '?').join(',') : '-1';

    const qaReviews = ids.length > 0 ? db.queryAll(`SELECT q.*, p.name AS project_name FROM pdo_qa_reviews q JOIN projects p ON p.id = q.project_id WHERE q.project_id IN (${ph}) ORDER BY q.created_at DESC`, ids) : [];
    const techDocs = ids.length > 0 ? db.queryAll(`SELECT d.*, p.name AS project_name FROM pdo_tech_docs d JOIN projects p ON p.id = d.project_id WHERE d.project_id IN (${ph}) ORDER BY d.updated_at DESC`, ids) : [];
    const defects = ids.length > 0 ? db.queryAll(`SELECT b.*, p.name AS project_name FROM pdo_defects b JOIN projects p ON p.id = b.project_id WHERE b.project_id IN (${ph}) ORDER BY b.created_at DESC`, ids) : [];
    const risks = ids.length > 0 ? db.queryAll(`SELECT ti.*, p.name AS project_name FROM team_issues ti LEFT JOIN projects p ON p.id = ti.project_id WHERE ti.project_id IN (${ph}) ORDER BY ti.created_at DESC`, ids) : [];

    res.json({ projects: assigned, qaReviews, techDocs, defects, risks });
  });

  router.post('/qa-reviews', (req, res) => {
    const auth = req.auth!;
    const projectId = Number(req.body?.projectId);
    const deliverableTitle = String(req.body?.deliverableTitle ?? '').trim();
    const stage = String(req.body?.stage ?? 'Integration QA').trim();
    const checklistSummary = String(req.body?.checklistSummary ?? '').trim();

    if (!isProjectAssigned(db, auth.employeeId!, projectId)) {
      res.status(403).json({ message: 'Forbidden: Unassigned project.' });
      return;
    }
    if (!deliverableTitle || !checklistSummary) {
      res.status(400).json({ message: 'Deliverable title and QA checklist summary are required.' });
      return;
    }
    const ins = db.run(
      `INSERT INTO pdo_qa_reviews (project_id, deliverable_title, stage, qa_status, checklist_summary, reviewer_name, created_at)
       VALUES (?, ?, ?, 'Pending QA', ?, ?, ?)`,
      [projectId, deliverableTitle, stage, checklistSummary, auth.fullName, nowIso()],
    );
    res.status(201).json({ qaReview: db.queryOne('SELECT * FROM pdo_qa_reviews WHERE id = ?', [ins.lastInsertRowid]) });
  });

  router.patch('/qa-reviews/:id', (req, res) => {
    const auth = req.auth!;
    const id = Number(req.params.id);
    const review = db.queryOne<Record<string, any>>('SELECT * FROM pdo_qa_reviews WHERE id = ?', [id]);
    if (!review || !isProjectAssigned(db, auth.employeeId!, review.project_id)) {
      res.status(403).json({ message: 'Forbidden or QA review not found.' });
      return;
    }
    const qaStatus = req.body?.qaStatus === 'QA Approved' ? 'QA Approved' : 'Changes Required';
    const checklistSummary = String(req.body?.checklistSummary ?? review.checklist_summary).trim();
    if (qaStatus === 'QA Approved' && !checklistSummary) {
      res.status(400).json({ message: 'Completed QA checklist summary is required before QA Approval.' });
      return;
    }
    db.run('UPDATE pdo_qa_reviews SET qa_status = ?, checklist_summary = ?, reviewer_name = ?, reviewed_at = ? WHERE id = ?', [qaStatus, checklistSummary, auth.fullName, nowIso(), id]);
    res.json({ qaReview: db.queryOne('SELECT * FROM pdo_qa_reviews WHERE id = ?', [id]) });
  });

  router.post('/tech-docs', (req, res) => {
    const auth = req.auth!;
    const projectId = Number(req.body?.projectId);
    const docType = ['Architecture', 'SRS', 'API Spec', 'Design Doc', 'Release Notes'].includes(req.body?.docType) ? req.body.docType : 'Architecture';
    const title = String(req.body?.title ?? '').trim();
    const version = String(req.body?.version ?? 'v1.0').trim();
    const summary = String(req.body?.summary ?? '').trim();
    if (!isProjectAssigned(db, auth.employeeId!, projectId)) {
      res.status(403).json({ message: 'Forbidden: Unassigned project.' });
      return;
    }
    if (!title || !summary) {
      res.status(400).json({ message: 'Title and technical summary are required.' });
      return;
    }
    const ins = db.run(
      `INSERT INTO pdo_tech_docs (project_id, doc_type, title, version, summary, author_name, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [projectId, docType, title, version, summary, auth.fullName, nowIso()],
    );
    res.status(201).json({ doc: db.queryOne('SELECT * FROM pdo_tech_docs WHERE id = ?', [ins.lastInsertRowid]) });
  });

  router.post('/defects', (req, res) => {
    const auth = req.auth!;
    const projectId = Number(req.body?.projectId);
    const title = String(req.body?.title ?? '').trim();
    const severity = ['Low', 'Medium', 'High', 'Critical'].includes(req.body?.severity) ? req.body.severity : 'Medium';
    const assignedToName = String(req.body?.assignedToName ?? 'Engineering Team').trim();
    if (!isProjectAssigned(db, auth.employeeId!, projectId)) {
      res.status(403).json({ message: 'Forbidden: Unassigned project.' });
      return;
    }
    if (!title) {
      res.status(400).json({ message: 'Defect title is required.' });
      return;
    }
    const ts = nowIso();
    const code = `BUG-${Math.floor(500 + Math.random() * 500)}`;
    const ins = db.run(
      `INSERT INTO pdo_defects (project_id, defect_code, title, severity, status, assigned_to_name, reported_by_name, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'Open', ?, ?, ?, ?)`,
      [projectId, code, title, severity, assignedToName, auth.fullName, ts, ts],
    );
    res.status(201).json({ defect: db.queryOne('SELECT * FROM pdo_defects WHERE id = ?', [ins.lastInsertRowid]) });
  });

  router.patch('/defects/:id', (req, res) => {
    const auth = req.auth!;
    const id = Number(req.params.id);
    const defect = db.queryOne<Record<string, any>>('SELECT * FROM pdo_defects WHERE id = ?', [id]);
    if (!defect || !isProjectAssigned(db, auth.employeeId!, defect.project_id)) {
      res.status(403).json({ message: 'Forbidden or defect not found.' });
      return;
    }
    const status = ['Open', 'In Progress', 'Fixed', 'Verified', 'Closed'].includes(req.body?.status) ? req.body.status : defect.status;
    db.run('UPDATE pdo_defects SET status = ?, updated_at = ? WHERE id = ?', [status, nowIso(), id]);
    res.json({ defect: db.queryOne('SELECT * FROM pdo_defects WHERE id = ?', [id]) });
  });

  router.get('/resources', (req, res) => {
    const requests = db.queryAll(
      `SELECT pbr.*, p.name AS project_name FROM pdo_budget_requests pbr JOIN projects p ON p.id = pbr.project_id
       WHERE pbr.pdo_employee_id = ? ORDER BY pbr.created_at DESC`,
      [req.auth!.employeeId!],
    );
    res.json({ requests });
  });

  router.post('/budget-requests', (req, res) => {
    const auth = req.auth!;
    const projectId = Number(req.body?.projectId);
    const requestType = req.body?.requestType === 'Budget Adjustment' ? 'Budget Adjustment' : 'Resource Request';
    const title = String(req.body?.title ?? '').trim();
    const amountUsd = Math.max(0, Number(req.body?.amountUsd ?? 0));
    const justification = String(req.body?.justification ?? '').trim();
    if (!isProjectAssigned(db, auth.employeeId!, projectId)) {
      res.status(403).json({ message: 'Forbidden: Unassigned project.' });
      return;
    }
    if (!title || !justification) {
      res.status(400).json({ message: 'Request title and justification are required.' });
      return;
    }
    const ins = db.run(
      `INSERT INTO pdo_budget_requests (project_id, pdo_employee_id, request_type, title, amount_usd, justification, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'Pending Approval', ?)`,
      [projectId, auth.employeeId!, requestType, title, amountUsd, justification, nowIso()],
    );
    res.status(201).json({ request: db.queryOne('SELECT * FROM pdo_budget_requests WHERE id = ?', [ins.lastInsertRowid]) });
  });

  router.post('/discussions', (req, res) => {
    const auth = req.auth!;
    const projectId = Number(req.body?.projectId);
    const message = String(req.body?.message ?? '').trim();
    if (!isProjectAssigned(db, auth.employeeId!, projectId)) {
      res.status(403).json({ message: 'Forbidden: Cannot post in unassigned project.' });
      return;
    }
    if (!message) {
      res.status(400).json({ message: 'Message cannot be empty.' });
      return;
    }
    const ins = db.run(
      `INSERT INTO project_discussions (project_id, author_employee_id, author_name, message, created_at) VALUES (?, ?, ?, ?, ?)`,
      [projectId, auth.employeeId!, `${auth.fullName} (PDO)`, message, nowIso()],
    );
    res.status(201).json({ discussion: db.queryOne('SELECT * FROM project_discussions WHERE id = ?', [ins.lastInsertRowid]) });
  });

  router.get('/reports/export', (req, res) => {
    const auth = req.auth!;
    const kind = String(req.query.kind ?? 'Project Delivery Report');
    const format = String(req.query.format ?? 'csv');
    const projects = db.queryAll<Record<string, any>>(
      `SELECT p.*, d.name AS department_name FROM projects p JOIN pdo_project_assignments ppa ON ppa.project_id = p.id JOIN departments d ON d.id = p.department_id WHERE ppa.pdo_employee_id = ?`,
      [auth.employeeId!],
    );

    if (format === 'html') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="bgg-pdo-report.html"');
      res.send(`<!doctype html><html><head><meta charset="utf-8"><title>${kind}</title>
        <style>body{font-family:Arial,sans-serif;margin:32px;color:#14243A}h1{color:#1264D8}table{width:100%;border-collapse:collapse;margin-top:14px}th,td{border:1px solid #DCE3EC;padding:8px;text-align:left}th{background:#F1F4F8}</style></head>
        <body><h1>BRIGHT GRID GLOBAL — ${kind}</h1>
        <p>Prepared by PDO: ${auth.fullName}</p>
        <table><tr><th>Code</th><th>Project</th><th>Department</th><th>Status</th><th>Progress</th><th>Target End</th></tr>
        ${projects.map((p) => `<tr><td>${p.code}</td><td>${p.name}</td><td>${p.department_name}</td><td>${p.status}</td><td>${p.progress_percent}%</td><td>${p.end_date}</td></tr>`).join('')}
        </table></body></html>`);
      return;
    }

    const lines = [
      'Code,Project,Department,Status,Progress,TargetEnd',
      ...projects.map((p) => `${p.code},"${p.name}","${p.department_name}",${p.status},${p.progress_percent}%,${p.end_date}`),
    ];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="bgg-pdo-report.csv"');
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
    res.json({
      profile: db.queryOne(
        'SELECT e.*, d.name AS department_name FROM employees e JOIN departments d ON d.id = e.department_id WHERE e.id = ?',
        [req.auth!.employeeId!],
      ),
    });
  });

  return router;
}
