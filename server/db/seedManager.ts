import type { AppDatabase } from './database';
import { hashPassword, nowIso } from '../utils/crypto';

function offsetDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Non-destructive incremental seed for the Manager Dashboard module.
 * Safe to execute against an existing brightgrid.sqlite without deleting or resetting data.
 */
export function seedManagerDataIfMissing(db: AppDatabase): void {
  const existingMgr = db.queryOne<{ id: number }>(
    "SELECT id FROM users WHERE role = 'manager' LIMIT 1",
  );
  if (existingMgr) {
    return;
  }

  const ts = nowIso();

  db.transaction(() => {
    const engDept =
      db.queryOne<{ id: number }>("SELECT id FROM departments WHERE code = 'ENG'") ??
      db.queryOne<{ id: number }>('SELECT id FROM departments ORDER BY id ASC LIMIT 1');
    const finDept =
      db.queryOne<{ id: number }>("SELECT id FROM departments WHERE code = 'FIN'") ?? engDept;

    if (!engDept || !finDept) {
      return;
    }

    const mgrPass = hashPassword('Manager@2026');

    // Primary Manager for ENG Department (Robert Miller) + Isolated FIN Manager (David Chen)
    db.run(
      `INSERT INTO users (email, password_hash, password_salt, role, is_active, mfa_enabled, created_at)
       VALUES ('robert.miller@brightgridglobal.com', ?, ?, 'manager', 1, 1, ?)`,
      [mgrPass.hash, mgrPass.salt, ts],
      false,
    );
    db.run(
      `INSERT INTO users (email, password_hash, password_salt, role, is_active, mfa_enabled, created_at)
       VALUES ('david.chen@brightgridglobal.com', ?, ?, 'manager', 1, 1, ?)`,
      [mgrPass.hash, mgrPass.salt, ts],
      false,
    );

    const robertUser = db.queryOne<{ id: number }>(
      "SELECT id FROM users WHERE email = 'robert.miller@brightgridglobal.com'",
    )!;
    const davidUser = db.queryOne<{ id: number }>(
      "SELECT id FROM users WHERE email = 'david.chen@brightgridglobal.com'",
    )!;

    db.run(
      `INSERT INTO employees (
        user_id, employee_code, full_name, avatar_url, dob, phone, personal_email, work_email,
        address, emergency_contact_name, emergency_contact_phone, emergency_contact_relation,
        department_id, designation, employment_type, joining_date, reporting_manager_id,
        reporting_manager_name, work_location, grade, employment_status, work_experience_years,
        privacy_show_phone, privacy_show_email, created_at, updated_at
      ) VALUES (?, 'BGG-MGR-0201', 'Robert Miller', '', '1986-08-14', '+1 (415) 890-2201',
        'robert.personal@example.com', 'robert.miller@brightgridglobal.com',
        '100 Spear St, San Francisco, CA 94105', 'Laura Miller', '+1 (415) 890-2209', 'Spouse',
        ?, 'Department Manager — Engineering & AI Platform', 'Full-Time Permanent', '2020-04-01', NULL,
        'Claire Bennett (CEO)', 'Hybrid — San Francisco HQ', 'M2 (Director)', 'Active', 13.0,
        1, 1, ?, ?)`,
      [robertUser.id, engDept.id, ts, ts],
      false,
    );

    db.run(
      `INSERT INTO employees (
        user_id, employee_code, full_name, work_email, department_id, designation,
        employment_type, joining_date, reporting_manager_name, work_location, grade,
        employment_status, work_experience_years, created_at, updated_at
      ) VALUES (?, 'BGG-MGR-0205', 'David Chen', 'david.chen@brightgridglobal.com',
        ?, 'Department Manager — Finance & Governance', 'Full-Time Permanent', '2020-06-15',
        'Claire Bennett (CEO)', 'Office — San Francisco HQ', 'M2 (Director)', 'Active', 12.0, ?, ?)`,
      [davidUser.id, finDept.id, ts, ts],
      false,
    );

    const robertEmp = db.queryOne<{ id: number }>(
      "SELECT id FROM employees WHERE employee_code = 'BGG-MGR-0201'",
    )!;
    const davidEmp = db.queryOne<{ id: number }>(
      "SELECT id FROM employees WHERE employee_code = 'BGG-MGR-0205'",
    )!;

    // Assign Robert Miller ONLY to ENG Department, and David Chen ONLY to FIN Department
    db.run(
      `INSERT OR IGNORE INTO manager_departments (
        manager_employee_id, department_id, can_create_projects, can_approve_leaves,
        can_approve_attendance_corrections, can_view_project_budgets, assigned_at
      ) VALUES (?, ?, 1, 1, 1, 1, ?)`,
      [robertEmp.id, engDept.id, ts],
      false,
    );
    db.run(
      `INSERT OR IGNORE INTO manager_departments (
        manager_employee_id, department_id, can_create_projects, can_approve_leaves,
        can_approve_attendance_corrections, can_view_project_budgets, assigned_at
      ) VALUES (?, ?, 1, 1, 1, 1, ?)`,
      [davidEmp.id, finDept.id, ts],
      false,
    );

    // Department Metadata & Budget Visibility
    db.run(
      `INSERT OR IGNORE INTO department_details (department_id, mission, targets_json, status, annual_budget_usd, utilized_budget_usd, updated_at)
       VALUES (?, 'Architect, deliver, and safeguard Bright Grid Global AI & enterprise software systems.', ?, 'Active', 480000, 312400, ?)`,
      [
        engDept.id,
        JSON.stringify([
          'Achieve 95% on-time sprint milestone delivery across Q2',
          'Maintain zero critical security vulnerabilities across portals',
          'Keep department task completion velocity above 85%',
        ]),
        ts,
      ],
      false,
    );

    db.run(
      `INSERT OR IGNORE INTO department_details (department_id, mission, targets_json, status, annual_budget_usd, utilized_budget_usd, updated_at)
       VALUES (?, 'Govern corporate finance, compliance, and audit controls.', '[]', 'Active', 260000, 140000, ?)`,
      [finDept.id, ts],
      false,
    );

    // Department Goals
    db.run(
      `INSERT INTO department_goals (department_id, manager_employee_id, title, metric_label, target_value, current_value, deadline, status, created_at)
       VALUES (?, ?, 'Enterprise Portal Zero-Trust Rollout', 'Completion %', 100, 78, ?, 'On Track', ?)`,
      [engDept.id, robertEmp.id, offsetDate(40), ts],
      false,
    );
    db.run(
      `INSERT INTO department_goals (department_id, manager_employee_id, title, metric_label, target_value, current_value, deadline, status, created_at)
       VALUES (?, ?, 'SLA Deadline Compliance >= 92%', 'Compliance %', 92, 88, ?, 'On Track', ?)`,
      [engDept.id, robertEmp.id, offsetDate(25), ts],
      false,
    );

    // Team Leader Feedback / Responsibility for Sarah Jenkins
    const sarahEmp = db.queryOne<{ id: number }>(
      "SELECT id FROM employees WHERE employee_code = 'BGG-TL-0301'",
    );
    if (sarahEmp) {
      db.run(
        `INSERT INTO team_leader_feedback (department_id, team_leader_employee_id, manager_employee_id, feedback_type, title, content, created_at)
         VALUES (?, ?, ?, 'Target', 'Q2 Zero-Trust Audit Readiness Target', 'Ensure all Core AI & Security Squad endpoints pass RBAC regression checks.', ?)`,
        [engDept.id, sarahEmp.id, robertEmp.id, ts],
        false,
      );
    }

    // Department Budget Request
    db.run(
      `INSERT INTO department_budget_requests (department_id, manager_employee_id, request_type, title, amount_usd, justification, status, created_at)
       VALUES (?, ?, 'Resource Purchase', 'Staging Load-Testing Cluster Expansion', 14500,
         'Eliminate staging concurrency bottlenecks before Q2 release.', 'Pending Finance Approval', ?)`,
      [engDept.id, robertEmp.id, ts],
      false,
    );

    // Populate initial task activity history for existing ENG tasks
    const engTasks = db.queryAll<{ id: number; task_code: string; assigned_by: string; assigned_date: string }>(
      'SELECT id, task_code, assigned_by, assigned_date FROM tasks WHERE department_id = ?',
      [engDept.id],
    );
    for (const t of engTasks) {
      const existingAct = db.queryOne<{ id: number }>(
        'SELECT id FROM task_activity_logs WHERE task_id = ? LIMIT 1',
        [t.id],
      );
      if (!existingAct) {
        db.run(
          `INSERT INTO task_activity_logs (task_id, actor_employee_id, actor_name, action, details, created_at)
           VALUES (?, ?, ?, 'TASK_CREATED', ?, ?)`,
          [t.id, robertEmp.id, t.assigned_by, `Assigned ${t.task_code} on ${t.assigned_date}`, ts],
          false,
        );
      }
    }

    // Manager Notifications & Preferences
    db.run(
      `INSERT INTO notifications (employee_id, type, title, message, link_module, is_read, created_at)
       VALUES (?, 'Pending Approval', 'Department Leave & Attendance Requests Pending',
         'You have pending department leave and attendance correction items awaiting review.', 'attendance', 0, ?)`,
      [robertEmp.id, ts],
      false,
    );
    db.run(
      `INSERT INTO notifications (employee_id, type, title, message, link_module, is_read, created_at)
       VALUES (?, 'Team Leader Update', 'Weekly Report Submitted by Sarah Jenkins',
         'Core AI & Security Squad weekly progress report is ready for manager review.', 'team-leaders', 0, ?)`,
      [robertEmp.id, ts],
      false,
    );

    db.run(
      `INSERT OR IGNORE INTO notification_preferences (employee_id, email_enabled, in_app_enabled, attendance_reminders, task_alerts, payroll_alerts)
       VALUES (?, 1, 1, 1, 1, 0)`,
      [robertEmp.id],
      false,
    );
    db.run(
      `INSERT OR IGNORE INTO manager_preferences (employee_id, theme_mode, updated_at)
       VALUES (?, 'light', ?)`,
      [robertEmp.id, ts],
      false,
    );
  });
}
