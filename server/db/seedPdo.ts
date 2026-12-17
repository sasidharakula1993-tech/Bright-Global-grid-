import type { AppDatabase } from './database';
import { hashPassword, nowIso } from '../utils/crypto';

function offsetDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Non-destructive incremental seed for the PDO (Project Development Officer) Dashboard.
 */
export function seedPdoDataIfMissing(db: AppDatabase): void {
  const existingPdo = db.queryOne<{ id: number }>("SELECT id FROM users WHERE role = 'pdo' LIMIT 1");
  if (existingPdo) {
    return;
  }

  const ts = nowIso();

  db.transaction(() => {
    const pdoDept =
      db.queryOne<{ id: number }>("SELECT id FROM departments WHERE code = 'PDO'") ??
      db.queryOne<{ id: number }>('SELECT id FROM departments ORDER BY id ASC LIMIT 1');
    if (!pdoDept) return;

    const pass = hashPassword('Pdo@2026');
    db.run(
      `INSERT INTO users (email, password_hash, password_salt, role, is_active, mfa_enabled, created_at)
       VALUES ('pdo@brightgridglobal.com', ?, ?, 'pdo', 1, 1, ?)`,
      [pass.hash, pass.salt, ts],
      false,
    );
    const pdoUser = db.queryOne<{ id: number }>("SELECT id FROM users WHERE email = 'pdo@brightgridglobal.com'")!;

    db.run(
      `INSERT INTO employees (
        user_id, employee_code, full_name, work_email, department_id, designation,
        employment_type, joining_date, reporting_manager_name, work_location, grade,
        employment_status, work_experience_years, created_at, updated_at
      ) VALUES (?, 'BGG-PDO-0101', 'Nathaniel Cole', 'pdo@brightgridglobal.com',
        ?, 'Principal Project Development Officer', 'Full-Time Permanent', '2021-05-10',
        'Claire Bennett (CEO)', 'Hybrid — Austin Tech Hub', 'L7', 'Active', 9.5, ?, ?)`,
      [pdoUser.id, pdoDept.id, ts, ts],
      false,
    );
    const pdoEmp = db.queryOne<{ id: number }>("SELECT id FROM employees WHERE employee_code = 'BGG-PDO-0101'")!;

    // Assign primary active engineering/platform projects to Nathaniel Cole
    const assignableProjects = db.queryAll<{ id: number }>(
      "SELECT id FROM projects WHERE status != 'Cancelled' ORDER BY id ASC LIMIT 2",
    );
    for (const p of assignableProjects) {
      db.run(
        `INSERT OR IGNORE INTO pdo_project_assignments (project_id, pdo_employee_id, assigned_by, assigned_at)
         VALUES (?, ?, 'Claire Bennett (CEO)', ?)`,
        [p.id, pdoEmp.id, ts],
        false,
      );
    }

    // Create an additional unassigned internal project to verify project-scope isolation!
    db.run(
      `INSERT OR IGNORE INTO projects (code, name, description, department_id, manager_name, start_date, end_date, status, progress_percent)
       VALUES ('PRJ-SEC-99', 'Confidential M&A Integration Sandbox', 'Isolated executive due-diligence workspace.', ?, 'Claire Bennett', ?, ?, 'Planning', 15)`,
      [pdoDept.id, offsetDate(-10), offsetDate(90)],
      false,
    );

    const firstProj = assignableProjects[0];
    if (firstProj) {
      db.run(
        `INSERT INTO project_proposals (
          proposal_code, title, department_id, submitted_by_employee_id, objectives, scope,
          deliverables_summary, dependencies_note, estimated_budget_usd, start_date, target_end_date,
          status, created_at, updated_at
        ) VALUES ('PROP-2026-01', 'Zero-Latency Telemetry Mesh v2', ?, ?,
          'Reduce telemetry ingestion latency below 40ms across regional clusters.',
          'Collector SDK, streaming broker, and observability APIs.',
          'SRS, Architecture Blueprint, Production Telemetry Cluster',
          'Requires CloudCore VPC Peering approval', 48000, ?, ?, 'Submitted for Approval', ?, ?)`,
        [pdoDept.id, pdoEmp.id, offsetDate(10), offsetDate(100), ts, ts],
        false,
      );

      db.run(
        `INSERT INTO pdo_tech_docs (project_id, doc_type, title, version, summary, author_name, updated_at)
         VALUES (?, 'Architecture', 'AI Workforce Platform Microservices Spec', 'v2.4',
           'Defines event-driven telemetry pipelines, RBAC boundary enforcement, and SLA targets.', 'Nathaniel Cole', ?)`,
        [firstProj.id, ts],
        false,
      );

      db.run(
        `INSERT INTO pdo_qa_reviews (project_id, deliverable_title, stage, qa_status, checklist_summary, reviewer_name, created_at)
         VALUES (?, 'Sprint 4 Role Isolation Middleware', 'Integration QA', 'Pending QA', 'Verify cross-role API denial and regression suite.', 'Nathaniel Cole', ?)`,
        [firstProj.id, ts],
        false,
      );

      db.run(
        `INSERT INTO pdo_defects (project_id, defect_code, title, severity, status, assigned_to_name, reported_by_name, created_at, updated_at)
         VALUES (?, 'BUG-412', 'Concurrent WebSocket reconnect race on stale cookie', 'High', 'Open', 'Alex Morgan', 'Nathaniel Cole', ?, ?)`,
        [firstProj.id, ts, ts],
        false,
      );

      db.run(
        `INSERT INTO pdo_budget_requests (project_id, pdo_employee_id, request_type, title, amount_usd, justification, status, created_at)
         VALUES (?, ?, 'Resource Request', 'Dedicated QA Load-Gen Nodes (4x)', 6400,
           'Needed for 5,000-user concurrent benchmark validation.', 'Pending Approval', ?)`,
        [firstProj.id, pdoEmp.id, ts],
        false,
      );
    }

    db.run(
      `INSERT INTO notifications (employee_id, type, title, message, link_module, is_read, created_at)
       VALUES (?, 'QA Review', 'Deliverable Ready for PDO Quality Gate', 'Sprint 4 Role Isolation Middleware requires QA sign-off.', 'qa-testing', 0, ?)`,
      [pdoEmp.id, ts],
      false,
    );
    db.run(
      `INSERT OR IGNORE INTO notification_preferences (employee_id, email_enabled, in_app_enabled, attendance_reminders, task_alerts, payroll_alerts)
       VALUES (?, 1, 1, 0, 1, 0)`,
      [pdoEmp.id],
      false,
    );
  });
}
