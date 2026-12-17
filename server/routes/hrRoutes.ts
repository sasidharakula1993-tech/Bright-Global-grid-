import { Router } from 'express';
import type { AppDatabase } from '../db/database';
import { createAuthMiddleware, writeAuditLog } from '../middleware/auth';
import { nowIso } from '../utils/crypto';

const CANDIDATE_STATUSES = [
  'Applied',
  'Shortlisted',
  'Interview Scheduled',
  'Selected',
  'Rejected',
  'Offer Sent',
  'Offer Accepted',
];

export function createHrRoutes(db: AppDatabase): Router {
  const router = Router();
  const { requireHr } = createAuthMiddleware(db);

  router.use(requireHr);

  // HR cannot independently execute salary payments or alter Finance payroll calculations
  router.post('/payroll/execute-payment', (_req, res) => {
    res.status(403).json({
      message: 'Forbidden: Salary calculation and payment execution are controlled exclusively by Finance.',
    });
  });
  router.put('/payroll/:id', (_req, res) => {
    res.status(403).json({
      message: 'Forbidden: HR cannot directly alter Finance payroll calculation records. Submit a coordination request instead.',
    });
  });

  // =========================================================
  // 1. HR OVERVIEW & SEARCH
  // =========================================================

  router.get('/overview', (req, res) => {
    const auth = req.auth!;
    const today = new Date().toISOString().slice(0, 10);
    const ninetyDaysAgo = new Date(Date.now() - 90 * 86400_000).toISOString().slice(0, 10);

    const hrProfile = db.queryOne<Record<string, any>>(
      `SELECT e.*, d.name AS department_name FROM employees e
       JOIN departments d ON d.id = e.department_id WHERE e.id = ?`,
      [auth.employeeId!],
    );

    const employees = db.queryAll<Record<string, any>>(
      `SELECT e.*, d.name AS department_name FROM employees e JOIN departments d ON d.id = e.department_id`,
    );
    const activeEmployees = employees.filter((e) => e.employment_status === 'Active').length;
    const newJoiners = employees.filter((e) => String(e.joining_date) >= ninetyDaysAgo).length;

    const currentMonthDay = today.slice(5, 7);
    const upcomingBirthdays = employees.filter((e) => e.dob && String(e.dob).slice(5, 7) === currentMonthDay).length;

    const onLeave =
      db.queryOne<{ cnt: number }>(
        `SELECT COUNT(DISTINCT employee_id) AS cnt FROM leave_applications WHERE status = 'Approved' AND start_date <= ? AND end_date >= ?`,
        [today, today],
      )?.cnt ?? 0;
    const pendingLeaves =
      db.queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM leave_applications WHERE status = 'Pending'")?.cnt ?? 0;

    const openJobs =
      db.queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM job_openings WHERE status = 'Open'")?.cnt ?? 0;
    const totalApplicants = db.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM candidates')?.cnt ?? 0;
    const inInterview =
      db.queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM candidates WHERE status = 'Interview Scheduled'")?.cnt ?? 0;
    const underProbation =
      db.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM employee_probation_records WHERE is_under_probation = 1')
        ?.cnt ?? 0;
    const pendingOnboarding =
      db.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM onboarding_items WHERE is_completed = 0')?.cnt ?? 0;
    const pendingOffboarding =
      db.queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM offboarding_requests WHERE status != 'Completed'")?.cnt ?? 0;
    const upcomingEvents =
      db.queryOne<{ cnt: number }>(
        'SELECT COUNT(*) AS cnt FROM calendar_events WHERE start_datetime >= ?',
        [today],
      )?.cnt ?? 0;

    const deptHeadcount = db.queryAll<{ name: string; count: number }>(
      `SELECT d.name, COUNT(e.id) AS count
       FROM departments d LEFT JOIN employees e ON e.department_id = d.id
       GROUP BY d.id ORDER BY count DESC`,
    );

    const pipeline = CANDIDATE_STATUSES.map((st) => ({
      status: st,
      count: db.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM candidates WHERE status = ?', [st])?.cnt ?? 0,
    }));

    const notifications = db.queryAll(
      'SELECT * FROM notifications WHERE employee_id = ? ORDER BY created_at DESC LIMIT 8',
      [auth.employeeId!],
    );

    res.json({
      hrProfile: { ...hrProfile, currentDate: today },
      summaryCards: {
        totalEmployees: employees.length,
        activeEmployees,
        newJoiners,
        employeesOnLeave: Number(onLeave),
        pendingLeaveRequests: Number(pendingLeaves),
        openJobPositions: Number(openJobs),
        totalApplicants: Number(totalApplicants),
        candidatesInInterview: Number(inInterview),
        employeesUnderProbation: Number(underProbation),
        upcomingBirthdays,
        pendingHrTasks: Number(pendingOnboarding) + Number(pendingOffboarding),
        upcomingEvents: Number(upcomingEvents),
      },
      charts: { deptHeadcount, pipeline },
      notifications,
    });
  });

  router.get('/search', (req, res) => {
    const q = String(req.query.q ?? '').trim().toLowerCase();
    if (!q) {
      res.json({ results: [] });
      return;
    }
    const pattern = `%${q}%`;
    const results: Array<{ id: string; category: string; title: string; subtitle: string; module: string }> = [];

    for (const e of db.queryAll<any>(
      `SELECT id, full_name, designation, employee_code FROM employees WHERE lower(full_name) LIKE ? OR lower(employee_code) LIKE ? LIMIT 6`,
      [pattern, pattern],
    )) {
      results.push({ id: `emp-${e.id}`, category: 'Employee', title: `${e.full_name} (${e.employee_code})`, subtitle: e.designation, module: 'records' });
    }
    for (const j of db.queryAll<any>(
      `SELECT id, job_code, title, status FROM job_openings WHERE lower(title) LIKE ? OR lower(job_code) LIKE ? LIMIT 6`,
      [pattern, pattern],
    )) {
      results.push({ id: `job-${j.id}`, category: 'Job Opening', title: `${j.job_code}: ${j.title}`, subtitle: j.status, module: 'job-openings' });
    }
    for (const c of db.queryAll<any>(
      `SELECT id, full_name, status FROM candidates WHERE lower(full_name) LIKE ? LIMIT 6`,
      [pattern],
    )) {
      results.push({ id: `cand-${c.id}`, category: 'Candidate', title: c.full_name, subtitle: c.status, module: 'candidates' });
    }

    res.json({ results });
  });

  // =========================================================
  // 2. RECRUITMENT (JOB OPENINGS & CANDIDATES)
  // =========================================================

  router.get('/recruitment', (_req, res) => {
    const jobs = db.queryAll(
      `SELECT jo.*, d.name AS department_name,
              (SELECT COUNT(*) FROM candidates c WHERE c.job_id = jo.id) AS applicant_count
       FROM job_openings jo JOIN departments d ON d.id = jo.department_id
       ORDER BY jo.created_at DESC`,
    );
    const candidates = db.queryAll(
      `SELECT c.*, jo.title AS job_title, jo.job_code
       FROM candidates c JOIN job_openings jo ON jo.id = c.job_id
       ORDER BY c.updated_at DESC`,
    );
    const departments = db.queryAll('SELECT id, name, code FROM departments ORDER BY name ASC');
    res.json({ jobs, candidates, departments });
  });

  router.post('/recruitment/jobs', (req, res) => {
    const auth = req.auth!;
    const title = String(req.body?.title ?? '').trim();
    const departmentId = Number(req.body?.departmentId);
    const description = String(req.body?.description ?? '').trim();
    const requirements = String(req.body?.requirements ?? '').trim();
    const employmentType = String(req.body?.employmentType ?? 'Full-Time Permanent').trim();
    const location = String(req.body?.location ?? 'San Francisco HQ / Hybrid').trim();
    const openingsCount = Math.max(1, Number(req.body?.openingsCount ?? 1));

    if (!title || !departmentId || !description || !requirements) {
      res.status(400).json({ message: 'Job title, department, description, and requirements are required.' });
      return;
    }

    const jobCode = `JOB-${Math.floor(300 + Math.random() * 600)}`;
    const ins = db.run(
      `INSERT INTO job_openings (job_code, title, department_id, description, requirements, employment_type, location, openings_count, status, created_by_employee_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Open', ?, ?)`,
      [jobCode, title, departmentId, description, requirements, employmentType, location, openingsCount, auth.employeeId!, nowIso()],
    );
    writeAuditLog(db, {
      userId: auth.userId,
      employeeId: auth.employeeId,
      action: 'HR_JOB_OPENING_CREATED',
      entityType: 'job_opening',
      entityId: ins.lastInsertRowid,
      details: { jobCode, title },
      ipAddress: req.ip,
    });
    res.status(201).json({ job: db.queryOne('SELECT * FROM job_openings WHERE id = ?', [ins.lastInsertRowid]) });
  });

  router.post('/recruitment/candidates', (req, res) => {
    const jobId = Number(req.body?.jobId);
    const fullName = String(req.body?.fullName ?? '').trim();
    const email = String(req.body?.email ?? '').trim();
    const phone = String(req.body?.phone ?? '').trim();
    const resumeRef = String(req.body?.resumeRef ?? '').trim();
    const experienceYears = Math.max(0, Number(req.body?.experienceYears ?? 0));

    if (!jobId || !fullName || !email) {
      res.status(400).json({ message: 'Job opening, candidate full name, and email are required.' });
      return;
    }
    const ts = nowIso();
    const ins = db.run(
      `INSERT INTO candidates (job_id, full_name, email, phone, resume_ref, experience_years, status, updated_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'Applied', ?, ?)`,
      [jobId, fullName, email, phone, resumeRef, experienceYears, ts, ts],
    );
    res.status(201).json({ candidate: db.queryOne('SELECT * FROM candidates WHERE id = ?', [ins.lastInsertRowid]) });
  });

  router.patch('/recruitment/candidates/:id', (req, res) => {
    const auth = req.auth!;
    const id = Number(req.params.id);
    const status = String(req.body?.status ?? '').trim();
    const interviewDate = req.body?.interviewDate ? String(req.body.interviewDate) : null;
    const interviewFeedback = req.body?.interviewFeedback !== undefined ? String(req.body.interviewFeedback) : null;
    const generateOffer = Boolean(req.body?.generateOffer);

    if (status && !CANDIDATE_STATUSES.includes(status)) {
      res.status(400).json({ message: 'Invalid candidate workflow status.' });
      return;
    }

    const existing = db.queryOne<Record<string, any>>('SELECT * FROM candidates WHERE id = ?', [id]);
    if (!existing) {
      res.status(404).json({ message: 'Candidate not found.' });
      return;
    }

    const offerRef = generateOffer ? `BGG-OFFER-${id}-${new Date().getFullYear()}.pdf` : existing.offer_letter_ref;
    const nextStatus = generateOffer ? 'Offer Sent' : status || existing.status;

    db.run(
      `UPDATE candidates SET status = ?, interview_date = COALESCE(?, interview_date),
       interview_feedback = COALESCE(?, interview_feedback), offer_letter_ref = ?, updated_at = ? WHERE id = ?`,
      [nextStatus, interviewDate, interviewFeedback, offerRef, nowIso(), id],
    );

    writeAuditLog(db, {
      userId: auth.userId,
      employeeId: auth.employeeId,
      action: 'HR_CANDIDATE_UPDATED',
      entityType: 'candidate',
      entityId: id,
      details: { nextStatus, generateOffer },
      ipAddress: req.ip,
    });

    res.json({ candidate: db.queryOne('SELECT * FROM candidates WHERE id = ?', [id]) });
  });

  // =========================================================
  // 3. EMPLOYEE DIRECTORY & RECORDS (NO SALARY MUTATION)
  // =========================================================

  router.get('/employees', (req, res) => {
    const q = String(req.query.q ?? '').trim().toLowerCase();
    const dept = String(req.query.department ?? 'All');

    const employees = db.queryAll<Record<string, any>>(
      `SELECT e.id, e.employee_code, e.full_name, e.dob, e.phone, e.personal_email, e.work_email,
              e.address, e.emergency_contact_name, e.emergency_contact_phone, e.emergency_contact_relation,
              e.department_id, e.designation, e.employment_type, e.joining_date,
              e.reporting_manager_name, e.work_location, e.grade, e.employment_status, e.work_experience_years,
              d.name AS department_name, t.name AS team_name, tl.full_name AS team_leader_name,
              COALESCE(ep.is_under_probation, 0) AS is_under_probation, ep.probation_end_date
       FROM employees e
       JOIN departments d ON d.id = e.department_id
       LEFT JOIN team_members tm ON tm.employee_id = e.id
       LEFT JOIN teams t ON t.id = tm.team_id
       LEFT JOIN employees tl ON tl.id = t.leader_employee_id
       LEFT JOIN employee_probation_records ep ON ep.employee_id = e.id
       ORDER BY e.full_name ASC`,
    );

    const filtered = employees.filter((e) => {
      const matchDept = dept === 'All' || e.department_name === dept;
      const matchQ =
        !q ||
        String(e.full_name).toLowerCase().includes(q) ||
        String(e.employee_code).toLowerCase().includes(q) ||
        String(e.designation).toLowerCase().includes(q);
      return matchDept && matchQ;
    });

    const departments = db.queryAll('SELECT id, name, code FROM departments ORDER BY name ASC');
    res.json({ employees: filtered, departments });
  });

  router.get('/employees/:id', (req, res) => {
    const empId = Number(req.params.id);
    const employee = db.queryOne(
      `SELECT e.*, d.name AS department_name, COALESCE(ep.is_under_probation, 0) AS is_under_probation, ep.probation_end_date
       FROM employees e JOIN departments d ON d.id = e.department_id
       LEFT JOIN employee_probation_records ep ON ep.employee_id = e.id WHERE e.id = ?`,
      [empId],
    );
    if (!employee) {
      res.status(404).json({ message: 'Employee not found.' });
      return;
    }
    const documents = db.queryAll("SELECT * FROM documents WHERE employee_id = ? AND scope = 'Personal'", [empId]);
    const history = db.queryAll('SELECT * FROM designation_history WHERE employee_id = ? ORDER BY effective_date DESC', [
      empId,
    ]);
    res.json({ employee, documents, history });
  });

  router.put('/employees/:id', (req, res) => {
    const auth = req.auth!;
    const empId = Number(req.params.id);
    const existing = db.queryOne<Record<string, any>>('SELECT * FROM employees WHERE id = ?', [empId]);
    if (!existing) {
      res.status(404).json({ message: 'Employee not found.' });
      return;
    }

    const designation = String(req.body?.designation ?? existing.designation).trim();
    const grade = String(req.body?.grade ?? existing.grade).trim();
    const employmentStatus = String(req.body?.employmentStatus ?? existing.employment_status).trim();
    const departmentId = Number(req.body?.departmentId ?? existing.department_id);
    const workLocation = String(req.body?.workLocation ?? existing.work_location).trim();
    const ts = nowIso();

    db.transaction(() => {
      db.run(
        `UPDATE employees SET designation = ?, grade = ?, employment_status = ?, department_id = ?, work_location = ?, updated_at = ? WHERE id = ?`,
        [designation, grade, employmentStatus, departmentId, workLocation, ts, empId],
        false,
      );

      if (designation !== existing.designation || grade !== existing.grade) {
        db.run(
          `INSERT INTO designation_history (employee_id, previous_designation, new_designation, previous_grade, new_grade, effective_date, approved_by, notes, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'Updated by HR Administration', ?)`,
          [empId, existing.designation, designation, existing.grade, grade, ts.slice(0, 10), auth.fullName, ts],
          false,
        );
      }

      if (req.body?.isUnderProbation !== undefined) {
        db.run(
          `INSERT INTO employee_probation_records (employee_id, is_under_probation, probation_end_date, review_status)
           VALUES (?, ?, ?, 'Updated by HR')
           ON CONFLICT(employee_id) DO UPDATE SET is_under_probation = excluded.is_under_probation, probation_end_date = excluded.probation_end_date`,
          [empId, req.body.isUnderProbation ? 1 : 0, req.body?.probationEndDate ?? null],
          false,
        );
      }
    });

    writeAuditLog(db, {
      userId: auth.userId,
      employeeId: auth.employeeId,
      action: 'HR_EMPLOYEE_RECORD_UPDATED',
      entityType: 'employee',
      entityId: empId,
      details: { designation, grade, employmentStatus },
      ipAddress: req.ip,
    });

    res.json({ employee: db.queryOne('SELECT * FROM employees WHERE id = ?', [empId]) });
  });

  // =========================================================
  // 4. ONBOARDING & OFFBOARDING
  // =========================================================

  router.get('/lifecycle', (_req, res) => {
    const onboarding = db.queryAll(
      `SELECT oi.*, e.full_name AS employee_name, e.employee_code
       FROM onboarding_items oi JOIN employees e ON e.id = oi.employee_id ORDER BY oi.id DESC`,
    );
    const offboarding = db.queryAll(
      `SELECT off.*, e.full_name AS employee_name, e.employee_code
       FROM offboarding_requests off JOIN employees e ON e.id = off.employee_id ORDER BY off.created_at DESC`,
    );
    res.json({ onboarding, offboarding });
  });

  router.post('/lifecycle/onboarding', (req, res) => {
    const employeeId = Number(req.body?.employeeId);
    const title = String(req.body?.title ?? '').trim();
    const category = String(req.body?.category ?? 'Documents').trim();
    if (!employeeId || !title) {
      res.status(400).json({ message: 'Employee and onboarding task title are required.' });
      return;
    }
    const ins = db.run(
      `INSERT INTO onboarding_items (employee_id, title, category, is_completed) VALUES (?, ?, ?, 0)`,
      [employeeId, title, category],
    );
    res.status(201).json({ item: db.queryOne('SELECT * FROM onboarding_items WHERE id = ?', [ins.lastInsertRowid]) });
  });

  router.patch('/lifecycle/offboarding/:id', (req, res) => {
    const id = Number(req.params.id);
    const status = String(req.body?.status ?? 'In Progress').trim();
    const assetReturnStatus = String(req.body?.assetReturnStatus ?? 'Verified Returned').trim();
    const exitInterviewDate = req.body?.exitInterviewDate ? String(req.body.exitInterviewDate) : null;

    db.run(
      `UPDATE offboarding_requests SET status = ?, asset_return_status = ?, exit_interview_date = COALESCE(?, exit_interview_date) WHERE id = ?`,
      [status, assetReturnStatus, exitInterviewDate, id],
    );
    res.json({ offboarding: db.queryOne('SELECT * FROM offboarding_requests WHERE id = ?', [id]) });
  });

  // =========================================================
  // 5. ATTENDANCE ADMIN, LEAVE MANAGEMENT & PAYROLL COORDINATION
  // =========================================================

  router.get('/attendance', (_req, res) => {
    const records = db.queryAll(
      `SELECT ar.*, e.full_name AS employee_name, e.employee_code, d.name AS department_name
       FROM attendance_records ar
       JOIN employees e ON e.id = ar.employee_id
       JOIN departments d ON d.id = e.department_id
       ORDER BY ar.attendance_date DESC LIMIT 120`,
    );
    const corrections = db.queryAll(
      `SELECT ac.*, e.full_name AS employee_name, e.employee_code,
              ar.reported_login_time AS original_login_time, ar.reported_logout_time AS original_logout_time
       FROM attendance_corrections ac
       JOIN employees e ON e.id = ac.employee_id
       LEFT JOIN attendance_records ar ON ar.id = ac.attendance_id
       ORDER BY ac.created_at DESC`,
    );
    const auditLogs = db.queryAll(
      `SELECT aal.*, e.full_name AS employee_name FROM attendance_audit_logs aal
       JOIN employees e ON e.id = aal.employee_id ORDER BY aal.created_at DESC LIMIT 30`,
    );
    res.json({ records, corrections, auditLogs });
  });

  router.post('/attendance/corrections/:id/review', (req, res) => {
    const auth = req.auth!;
    const corrId = Number(req.params.id);
    const decision = String(req.body?.decision ?? '').trim();
    const remarks = String(req.body?.remarks ?? '').trim();

    if (!['Approved', 'Rejected'].includes(decision)) {
      res.status(400).json({ message: 'Decision must be Approved or Rejected.' });
      return;
    }

    const corr = db.queryOne<Record<string, any>>('SELECT * FROM attendance_corrections WHERE id = ?', [corrId]);
    if (!corr) {
      res.status(404).json({ message: 'Correction request not found.' });
      return;
    }
    if (corr.employee_id === auth.employeeId) {
      res.status(403).json({ message: 'Forbidden: HR cannot approve their own attendance corrections.' });
      return;
    }

    const ts = nowIso();
    db.transaction(() => {
      db.run('UPDATE attendance_corrections SET status = ?, approver_name = ?, reviewed_at = ? WHERE id = ?', [
        decision,
        `${auth.fullName} (HR: ${remarks || decision})`,
        ts,
        corrId,
      ], false);

      db.run(
        `INSERT INTO attendance_audit_logs (attendance_id, employee_id, action, previous_data_json, new_data_json, actor_user_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          corr.attendance_id,
          corr.employee_id,
          `HR_CORRECTION_${decision.toUpperCase()}`,
          JSON.stringify({ originalPreserved: true }),
          JSON.stringify({ decision, remarks }),
          auth.userId,
          ts,
        ],
        false,
      );
    });

    res.json({ correction: db.queryOne('SELECT * FROM attendance_corrections WHERE id = ?', [corrId]) });
  });

  router.get('/leaves', (_req, res) => {
    const requests = db.queryAll(
      `SELECT la.*, e.full_name AS employee_name, e.employee_code, d.name AS department_name
       FROM leave_applications la
       JOIN employees e ON e.id = la.employee_id
       JOIN departments d ON d.id = e.department_id
       ORDER BY la.created_at DESC`,
    );
    const policies = db.queryAll('SELECT * FROM leave_policies ORDER BY id ASC');
    res.json({ requests, policies });
  });

  router.post('/leaves/policies', (req, res) => {
    const category = String(req.body?.category ?? '').trim();
    const annualQuota = Number(req.body?.annualQuota);
    const description = String(req.body?.description ?? '').trim();
    if (!category || !Number.isFinite(annualQuota) || annualQuota <= 0) {
      res.status(400).json({ message: 'Category and positive annual quota are required.' });
      return;
    }

    db.run(
      `INSERT INTO leave_policies (category, annual_quota, description, carry_forward_limit, requires_document)
       VALUES (?, ?, ?, 0, 0)
       ON CONFLICT(category) DO UPDATE SET annual_quota = excluded.annual_quota, description = excluded.description`,
      [category, annualQuota, description],
    );
    res.json({ policies: db.queryAll('SELECT * FROM leave_policies ORDER BY id ASC') });
  });

  router.post('/leaves/:id/review', (req, res) => {
    const auth = req.auth!;
    const leaveId = Number(req.params.id);
    const decision = String(req.body?.decision ?? '').trim();
    const comments = String(req.body?.comments ?? '').trim();

    const leave = db.queryOne<Record<string, any>>('SELECT * FROM leave_applications WHERE id = ?', [leaveId]);
    if (!leave) {
      res.status(404).json({ message: 'Leave application not found.' });
      return;
    }
    if (leave.employee_id === auth.employeeId) {
      res.status(403).json({ message: 'Forbidden: HR cannot approve their own leave requests.' });
      return;
    }
    if (!['Approved', 'Rejected', 'Forward to Manager'].includes(decision)) {
      res.status(400).json({ message: 'Invalid leave review decision.' });
      return;
    }

    const ts = nowIso();
    const year = new Date().getFullYear();

    db.transaction(() => {
      if (decision === 'Forward to Manager') {
        db.run(
          "UPDATE leave_applications SET approver_role = 'Reporting Manager Review', decision_notes = ?, updated_at = ? WHERE id = ?",
          [`Forwarded to Manager by HR (${auth.fullName}): ${comments}`, ts, leaveId],
          false,
        );
      } else {
        db.run(
          "UPDATE leave_applications SET status = ?, approver_name = ?, approver_role = 'HR Administration', decision_notes = ?, updated_at = ? WHERE id = ?",
          [decision, auth.fullName, comments || decision, ts, leaveId],
          false,
        );
        if (leave.status === 'Pending') {
          if (decision === 'Approved') {
            db.run(
              'UPDATE leave_balances SET pending_days = MAX(0, pending_days - ?), used_days = used_days + ? WHERE employee_id = ? AND year = ? AND category = ?',
              [leave.total_days, leave.total_days, leave.employee_id, year, leave.category],
              false,
            );
          } else {
            db.run(
              'UPDATE leave_balances SET pending_days = MAX(0, pending_days - ?) WHERE employee_id = ? AND year = ? AND category = ?',
              [leave.total_days, leave.employee_id, year, leave.category],
              false,
            );
          }
        }
      }
    });

    res.json({ application: db.queryOne('SELECT * FROM leave_applications WHERE id = ?', [leaveId]) });
  });

  router.get('/payroll-coordination', (_req, res) => {
    const coordinationRequests = db.queryAll(
      `SELECT scr.*, e.full_name AS employee_name, e.employee_code
       FROM salary_coordination_requests scr JOIN employees e ON e.id = scr.employee_id ORDER BY scr.created_at DESC`,
    );
    const payslipStatus = db.queryAll(
      `SELECT pr.id, pr.payslip_number, pr.pay_month, pr.pay_year, pr.payment_status, pr.payment_date, e.full_name AS employee_name, e.employee_code
       FROM payroll_records pr JOIN employees e ON e.id = pr.employee_id ORDER BY pr.pay_year DESC, pr.pay_month DESC`,
    );
    const payrollQueries = db.queryAll(
      `SELECT pq.*, e.full_name AS employee_name FROM payroll_queries pq JOIN employees e ON e.id = pq.employee_id ORDER BY pq.created_at DESC`,
    );
    res.json({ coordinationRequests, payslipStatus, payrollQueries });
  });

  router.post('/payroll-coordination', (req, res) => {
    const auth = req.auth!;
    const employeeId = Number(req.body?.employeeId);
    const changeType = String(req.body?.changeType ?? 'Annual Appraisal Revision').trim();
    const proposedAmount = Number(req.body?.proposedAmount);
    const effectiveDate = String(req.body?.effectiveDate ?? '').trim();
    const justification = String(req.body?.justification ?? '').trim();

    if (!employeeId || !Number.isFinite(proposedAmount) || proposedAmount <= 0 || !effectiveDate || !justification) {
      res.status(400).json({ message: 'Employee, positive proposed amount, effective date, and justification are required.' });
      return;
    }

    const ins = db.run(
      `INSERT INTO salary_coordination_requests (employee_id, requested_by_employee_id, change_type, proposed_amount, effective_date, justification, finance_status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'Pending Finance Processing', ?)`,
      [employeeId, auth.employeeId!, changeType, proposedAmount, effectiveDate, justification, nowIso()],
    );
    res.status(201).json({ request: db.queryOne('SELECT * FROM salary_coordination_requests WHERE id = ?', [ins.lastInsertRowid]) });
  });

  // =========================================================
  // 6. PERFORMANCE, TRAINING, DOCUMENTS, ENGAGEMENT & REPORTS
  // =========================================================

  router.get('/performance', (_req, res) => {
    const cycles = db.queryAll('SELECT * FROM appraisal_cycles ORDER BY start_date DESC');
    const reviews = db.queryAll(
      `SELECT pr.*, e.full_name AS employee_name FROM performance_reviews pr JOIN employees e ON e.id = pr.employee_id ORDER BY pr.created_at DESC`,
    );
    const history = db.queryAll(
      `SELECT dh.*, e.full_name AS employee_name FROM designation_history dh JOIN employees e ON e.id = dh.employee_id ORDER BY dh.effective_date DESC`,
    );
    res.json({ cycles, reviews, history });
  });

  router.post('/performance/cycles', (req, res) => {
    const title = String(req.body?.title ?? '').trim();
    const cyclePeriod = String(req.body?.cyclePeriod ?? '').trim();
    const startDate = String(req.body?.startDate ?? '').trim();
    const endDate = String(req.body?.endDate ?? '').trim();
    if (!title || !cyclePeriod || !startDate || !endDate) {
      res.status(400).json({ message: 'Title, cycle period, start date, and end date are required.' });
      return;
    }
    const ins = db.run(
      `INSERT INTO appraisal_cycles (title, cycle_period, start_date, end_date, status, created_at) VALUES (?, ?, ?, ?, 'Active', ?)`,
      [title, cyclePeriod, startDate, endDate, nowIso()],
    );
    res.status(201).json({ cycle: db.queryOne('SELECT * FROM appraisal_cycles WHERE id = ?', [ins.lastInsertRowid]) });
  });

  router.get('/training', (_req, res) => {
    const courses = db.queryAll('SELECT * FROM courses ORDER BY id ASC');
    const enrollments = db.queryAll(
      `SELECT el.*, e.full_name AS employee_name, c.title AS course_title FROM employee_learning el
       JOIN employees e ON e.id = el.employee_id JOIN courses c ON c.id = el.course_id`,
    );
    const skills = db.queryAll(
      `SELECT es.*, e.full_name AS employee_name FROM employee_skills es JOIN employees e ON e.id = es.employee_id`,
    );
    res.json({ courses, enrollments, skills });
  });

  router.post('/training/courses', (req, res) => {
    const title = String(req.body?.title ?? '').trim();
    const category = String(req.body?.category ?? 'Compliance').trim();
    const trainingType = String(req.body?.trainingType ?? 'Technical Training').trim();
    const durationHours = Math.max(0.5, Number(req.body?.durationHours ?? 2));
    const provider = String(req.body?.provider ?? 'BGG Academy').trim();
    if (!title) {
      res.status(400).json({ message: 'Course title is required.' });
      return;
    }
    const ins = db.run(
      `INSERT INTO courses (title, category, training_type, duration_hours, provider, is_assigned) VALUES (?, ?, ?, ?, ?, 1)`,
      [title, category, trainingType, durationHours, provider],
    );
    res.status(201).json({ course: db.queryOne('SELECT * FROM courses WHERE id = ?', [ins.lastInsertRowid]) });
  });

  router.get('/documents', (_req, res) => {
    const documents = db.queryAll(
      `SELECT d.*, e.full_name AS employee_name FROM documents d LEFT JOIN employees e ON e.id = d.employee_id ORDER BY d.uploaded_at DESC`,
    );
    res.json({ documents });
  });

  router.post('/documents', (req, res) => {
    const title = String(req.body?.title ?? '').trim();
    const category = String(req.body?.category ?? 'HR Policies').trim();
    const scope = req.body?.scope === 'Personal' ? 'Personal' : 'Company';
    const employeeId = scope === 'Personal' && req.body?.employeeId ? Number(req.body.employeeId) : null;
    const fileName = String(req.body?.fileName ?? '').trim();
    const requiresAck = Boolean(req.body?.requiresAck);

    if (!title || !fileName) {
      res.status(400).json({ message: 'Document title and filename are required.' });
      return;
    }
    const ins = db.run(
      `INSERT INTO documents (employee_id, title, category, scope, file_name, version, requires_ack, uploaded_at)
       VALUES (?, ?, ?, ?, ?, '1.0', ?, ?)`,
      [employeeId, title, category, scope, fileName, requiresAck ? 1 : 0, nowIso()],
    );
    res.status(201).json({ document: db.queryOne('SELECT * FROM documents WHERE id = ?', [ins.lastInsertRowid]) });
  });

  router.get('/engagement', (_req, res) => {
    const surveys = db.queryAll('SELECT * FROM surveys ORDER BY id DESC');
    const announcements = db.queryAll('SELECT * FROM announcements ORDER BY published_at DESC LIMIT 20');
    const events = db.queryAll('SELECT * FROM calendar_events WHERE is_company_wide = 1 ORDER BY start_datetime DESC');
    const recognitions = db.queryAll(
      `SELECT r.*, e.full_name AS employee_name FROM recognitions r JOIN employees e ON e.id = r.employee_id ORDER BY r.awarded_date DESC`,
    );
    res.json({ surveys, announcements, events, recognitions });
  });

  router.post('/engagement/announcements', (req, res) => {
    const auth = req.auth!;
    const title = String(req.body?.title ?? '').trim();
    const body = String(req.body?.body ?? '').trim();
    if (!title || !body) {
      res.status(400).json({ message: 'Announcement title and body are required.' });
      return;
    }
    const ins = db.run(
      `INSERT INTO announcements (title, body, scope, department_id, author_name, is_pinned, published_at)
       VALUES (?, ?, 'Company', NULL, ?, 1, ?)`,
      [title, body, `${auth.fullName} (HR)`, nowIso()],
    );
    res.status(201).json({ announcement: db.queryOne('SELECT * FROM announcements WHERE id = ?', [ins.lastInsertRowid]) });
  });

  router.post('/engagement/surveys', (req, res) => {
    const title = String(req.body?.title ?? '').trim();
    const category = String(req.body?.category ?? 'Employee Satisfaction').trim();
    const description = String(req.body?.description ?? '').trim();
    const isAnonymous = req.body?.isAnonymous !== undefined ? Boolean(req.body.isAnonymous) : true;
    if (!title || !description) {
      res.status(400).json({ message: 'Survey title and description are required.' });
      return;
    }
    const ins = db.run(
      `INSERT INTO surveys (title, category, description, is_anonymous, is_active) VALUES (?, ?, ?, ?, 1)`,
      [title, category, description, isAnonymous ? 1 : 0],
    );
    res.status(201).json({ survey: db.queryOne('SELECT * FROM surveys WHERE id = ?', [ins.lastInsertRowid]) });
  });

  router.get('/reports/export', (req, res) => {
    const kind = String(req.query.kind ?? 'Employee Headcount Report');
    const format = String(req.query.format ?? 'csv');
    const rows = db.queryAll<Record<string, any>>(
      `SELECT e.employee_code, e.full_name, e.designation, d.name AS department_name, e.joining_date, e.employment_status
       FROM employees e JOIN departments d ON d.id = e.department_id ORDER BY d.name ASC, e.full_name ASC`,
    );

    if (format === 'html') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="bgg-hr-report.html"');
      res.send(`<!doctype html><html><head><meta charset="utf-8"><title>${kind}</title>
        <style>body{font-family:Arial,sans-serif;margin:32px;color:#14243A}h1{color:#1264D8}table{width:100%;border-collapse:collapse;margin-top:14px}th,td{border:1px solid #DCE3EC;padding:8px;text-align:left}th{background:#F1F4F8}</style></head>
        <body><h1>BRIGHT GRID GLOBAL — ${kind}</h1>
        <p>Generated by HR: ${req.auth!.fullName} | Total Records: ${rows.length}</p>
        <table><tr><th>Code</th><th>Name</th><th>Department</th><th>Designation</th><th>Joined</th><th>Status</th></tr>
        ${rows.map((r) => `<tr><td>${r.employee_code}</td><td>${r.full_name}</td><td>${r.department_name}</td><td>${r.designation}</td><td>${r.joining_date}</td><td>${r.employment_status}</td></tr>`).join('')}
        </table></body></html>`);
      return;
    }

    const lines = [
      'EmployeeCode,FullName,Department,Designation,JoiningDate,Status',
      ...rows.map((r) => `${r.employee_code},"${r.full_name}","${r.department_name}","${r.designation}",${r.joining_date},${r.employment_status}`),
    ];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="bgg-hr-report.csv"');
    res.send(lines.join('\n'));
  });

  router.get('/notifications', (req, res) => {
    const notifications = db.queryAll('SELECT * FROM notifications WHERE employee_id = ? ORDER BY created_at DESC', [
      req.auth!.employeeId!,
    ]);
    res.json({ notifications });
  });

  router.patch('/notifications/:id/read', (req, res) => {
    db.run('UPDATE notifications SET is_read = 1 WHERE id = ? AND employee_id = ?', [
      Number(req.params.id),
      req.auth!.employeeId!,
    ]);
    res.json({ ok: true });
  });

  router.get('/profile', (req, res) => {
    const profile = db.queryOne(
      `SELECT e.*, d.name AS department_name FROM employees e JOIN departments d ON d.id = e.department_id WHERE e.id = ?`,
      [req.auth!.employeeId!],
    );
    res.json({ profile });
  });

  return router;
}
