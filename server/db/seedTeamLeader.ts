import type { AppDatabase } from './database';
import { hashPassword, nowIso } from '../utils/crypto';

function offsetDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Non-destructive incremental seed for the Team Leader module.
 * Safe to execute against an existing brightgrid.sqlite without resetting or deleting records.
 */
export function seedTeamLeaderDataIfMissing(db: AppDatabase): void {
  const existingTl = db.queryOne<{ id: number }>(
    "SELECT id FROM users WHERE role = 'team_leader' LIMIT 1",
  );
  if (existingTl) {
    return;
  }

  const ts = nowIso();

  db.transaction(() => {
    const engDept =
      db.queryOne<{ id: number }>("SELECT id FROM departments WHERE code = 'ENG'") ??
      db.queryOne<{ id: number }>('SELECT id FROM departments ORDER BY id ASC LIMIT 1');
    const pdoDept =
      db.queryOne<{ id: number }>("SELECT id FROM departments WHERE code = 'PDO'") ?? engDept;

    if (!engDept || !pdoDept) {
      return;
    }

    // 1. Create Sarah Jenkins (Team Leader) + a second unauthorized Team Leader (for isolation tests)
    const tlPass = hashPassword('TeamLeader@2026');
    db.run(
      `INSERT INTO users (email, password_hash, password_salt, role, is_active, mfa_enabled, created_at)
       VALUES (?, ?, ?, 'team_leader', 1, 1, ?)`,
      ['sarah.jenkins@brightgridglobal.com', tlPass.hash, tlPass.salt, ts],
      false,
    );
    db.run(
      `INSERT INTO users (email, password_hash, password_salt, role, is_active, mfa_enabled, created_at)
       VALUES (?, ?, ?, 'team_leader', 1, 0, ?)`,
      ['elena.rostova@brightgridglobal.com', tlPass.hash, tlPass.salt, ts],
      false,
    );

    const sarahUser = db.queryOne<{ id: number }>(
      "SELECT id FROM users WHERE email = 'sarah.jenkins@brightgridglobal.com'",
    )!;
    const elenaUser = db.queryOne<{ id: number }>(
      "SELECT id FROM users WHERE email = 'elena.rostova@brightgridglobal.com'",
    )!;

    db.run(
      `INSERT INTO employees (
        user_id, employee_code, full_name, avatar_url, dob, phone, personal_email, work_email,
        address, emergency_contact_name, emergency_contact_phone, emergency_contact_relation,
        department_id, designation, employment_type, joining_date, reporting_manager_id,
        reporting_manager_name, work_location, grade, employment_status, work_experience_years,
        privacy_show_phone, privacy_show_email, created_at, updated_at
      ) VALUES (?, 'BGG-TL-0301', 'Sarah Jenkins', '', '1990-11-04', '+1 (415) 890-3301',
        'sarah.personal@example.com', 'sarah.jenkins@brightgridglobal.com',
        '500 Howard St, San Francisco, CA 94105', 'Daniel Jenkins', '+1 (415) 890-7788', 'Spouse',
        ?, 'Engineering Team Leader', 'Full-Time Permanent', '2021-06-01', NULL,
        'Claire Bennett', 'Hybrid — San Francisco HQ', 'L6 (Lead)', 'Active', 9.5,
        1, 1, ?, ?)`,
      [sarahUser.id, engDept.id, ts, ts],
      false,
    );

    db.run(
      `INSERT INTO employees (
        user_id, employee_code, full_name, work_email, department_id, designation,
        employment_type, joining_date, reporting_manager_name, work_location, grade,
        employment_status, work_experience_years, created_at, updated_at
      ) VALUES (?, 'BGG-TL-0399', 'Elena Rostova', 'elena.rostova@brightgridglobal.com',
        ?, 'PDO Team Leader', 'Full-Time Permanent', '2021-09-10', 'Claire Bennett',
        'Office — San Francisco HQ', 'L6 (Lead)', 'Active', 8.5, ?, ?)`,
      [elenaUser.id, pdoDept.id, ts, ts],
      false,
    );

    const sarahEmp = db.queryOne<{ id: number }>(
      "SELECT id FROM employees WHERE employee_code = 'BGG-TL-0301'",
    )!;
    const elenaEmp = db.queryOne<{ id: number }>(
      "SELECT id FROM employees WHERE employee_code = 'BGG-TL-0399'",
    )!;

    // 2. Create Authorized Team (Core AI & Security Squad) + Isolated Team (PDO Operations Squad)
    db.run(
      `INSERT INTO teams (
        team_code, name, department_id, leader_employee_id, description,
        can_approve_attendance_corrections, can_approve_leaves, created_at
      ) VALUES ('TEAM-ENG-ALPHA', 'Core AI & Security Squad', ?, ?,
        'Cross-functional squad delivering AI Workforce Analytics and Zero-Trust Identity services.',
        0, 0, ?)`,
      [engDept.id, sarahEmp.id, '2024-01-15'],
      false,
    );
    db.run(
      `INSERT INTO teams (
        team_code, name, department_id, leader_employee_id, description,
        can_approve_attendance_corrections, can_approve_leaves, created_at
      ) VALUES ('TEAM-PDO-BETA', 'PDO Operations Squad', ?, ?,
        'Product and delivery operations squad (outside Sarah Jenkins scope).',
        0, 0, ?)`,
      [pdoDept.id, elenaEmp.id, '2024-02-01'],
      false,
    );

    const alphaTeam = db.queryOne<{ id: number }>(
      "SELECT id FROM teams WHERE team_code = 'TEAM-ENG-ALPHA'",
    )!;
    const betaTeam = db.queryOne<{ id: number }>(
      "SELECT id FROM teams WHERE team_code = 'TEAM-PDO-BETA'",
    )!;

    // Add Alex Morgan to Sarah's team & Priya Nair to Elena's team
    const alexEmp = db.queryOne<{ id: number }>(
      "SELECT id FROM employees WHERE employee_code = 'BGG-EMP-1042'",
    );
    const priyaEmp = db.queryOne<{ id: number }>(
      "SELECT id FROM employees WHERE employee_code = 'BGG-EMP-1088'",
    );

    if (alexEmp) {
      db.run(
        `INSERT INTO team_members (team_id, employee_id, role_in_team, weekly_capacity_hours, responsibilities, joined_at)
         VALUES (?, ?, 'Senior Frontend & Security Engineer', 40, 'Telemetry dashboards, RBAC enforcement, attendance analytics', '2024-01-15')`,
        [alphaTeam.id, alexEmp.id],
        false,
      );
    }

    if (priyaEmp) {
      db.run(
        `INSERT INTO team_members (team_id, employee_id, role_in_team, weekly_capacity_hours, responsibilities, joined_at)
         VALUES (?, ?, 'Delivery Analyst', 40, 'PDO operational audits', '2024-02-01')`,
        [betaTeam.id, priyaEmp.id],
        false,
      );
    }

    // 3. Link existing projects to Sarah's team & add Submitted task for review workflow
    const prj1 = db.queryOne<{ id: number }>("SELECT id FROM projects WHERE code = 'BGG-PRJ-204'");
    const prj2 = db.queryOne<{ id: number }>("SELECT id FROM projects WHERE code = 'BGG-PRJ-219'");
    const prj3 = db.queryOne<{ id: number }>("SELECT id FROM projects WHERE code = 'BGG-PRJ-999'");

    if (prj1) {
      db.run(
        `INSERT OR IGNORE INTO team_projects (project_id, team_id, objectives, priority, created_by_employee_id, is_delayed)
         VALUES (?, ?, 'Deliver sub-50ms workforce telemetry and enterprise dashboard views.', 'High', ?, 0)`,
        [prj1.id, alphaTeam.id, sarahEmp.id],
        false,
      );
    }
    if (prj2) {
      db.run(
        `INSERT OR IGNORE INTO team_projects (project_id, team_id, objectives, priority, created_by_employee_id, is_delayed)
         VALUES (?, ?, 'Harden session authentication and strict role isolation across portals.', 'Critical', ?, 0)`,
        [prj2.id, alphaTeam.id, sarahEmp.id],
        false,
      );
    }
    if (prj3) {
      db.run(
        `INSERT OR IGNORE INTO team_projects (project_id, team_id, objectives, priority, created_by_employee_id, is_delayed)
         VALUES (?, ?, 'Restricted PDO project.', 'Medium', ?, 0)`,
        [prj3.id, betaTeam.id, elenaEmp.id],
        false,
      );
    }

    if (alexEmp) {
      const existingTasks = db.queryAll<{ id: number }>(
        'SELECT id FROM tasks WHERE employee_id = ?',
        [alexEmp.id],
      );
      for (const t of existingTasks) {
        db.run(
          `INSERT OR IGNORE INTO task_tl_details (task_id, team_id, expected_duration_hours, time_spent_hours, instructions, tl_status)
           VALUES (?, ?, 10, 4, 'Follow Bright Grid Global security checklist and unit test standards.', 'Assigned')`,
          [t.id, alphaTeam.id],
          false,
        );
      }

      // Add a Submitted task ready for Team Leader Review
      const submittedExists = db.queryOne<{ id: number }>(
        "SELECT id FROM tasks WHERE task_code = 'TASK-409'",
      );
      if (!submittedExists) {
        const ins = db.run(
          `INSERT INTO tasks (
            task_code, employee_id, project_id, department_id, title, description,
            assigned_by, assigned_date, start_date, due_date, priority, status,
            progress_percent, expected_deliverables, manager_feedback, updated_at
          ) VALUES ('TASK-409', ?, ?, ?, 'Zero-Trust Telemetry Rate Limiter Benchmark',
            'Benchmark sliding-window rate limiter under concurrent login attempts.',
            'Sarah Jenkins', ?, ?, ?, 'High', 'Submitted', 100,
            'Benchmark report + load test script', '', ?)`,
          [alexEmp.id, prj2?.id ?? null, engDept.id, offsetDate(-4), offsetDate(-3), offsetDate(1), ts],
          false,
        );
        db.run(
          `INSERT INTO task_tl_details (task_id, team_id, expected_duration_hours, time_spent_hours, instructions, attachment_name, tl_status)
           VALUES (?, ?, 8, 7.5, 'Include p95 and p99 latency measurements.', 'rate_limiter_benchmark_v1.pdf', 'Submitted')`,
          [ins.lastInsertRowid, alphaTeam.id],
          false,
        );
      }

      // Add a pending attendance correction from Alex so TL can view it in Team Attendance Corrections
      const corrExists = db.queryOne<{ id: number }>(
        'SELECT id FROM attendance_corrections WHERE employee_id = ?',
        [alexEmp.id],
      );
      if (!corrExists) {
        db.run(
          `INSERT INTO attendance_corrections (
            attendance_id, employee_id, attendance_date, requested_login_time,
            requested_logout_time, reason, status, approver_name, created_at
          ) VALUES (NULL, ?, ?, '08:55', '18:10', 'VPN disconnect delayed initial portal submission.', 'Pending', 'Reporting Manager / HR', ?)`,
          [alexEmp.id, offsetDate(-4), ts],
          false,
        );
      }
    }

    // 4. Team Goals & OKRs
    db.run(
      `INSERT INTO team_goals (
        team_id, owner_employee_id, cycle, objective, key_results_json, target_value,
        current_progress, deadline, status, created_at, updated_at
      ) VALUES (?, ?, 'Quarterly', 'Achieve 99.9% Auth & RBAC Compliance Across Enterprise Portals',
        ?, '100% automated RBAC test coverage', 82, ?, 'On Track', ?, ?)`,
      [
        alphaTeam.id,
        alexEmp?.id ?? sarahEmp.id,
        JSON.stringify([
          'Zero cross-role data leakage in API endpoints',
          '100% audit trail coverage on attendance & task reviews',
        ]),
        offsetDate(30),
        ts,
        ts,
      ],
      false,
    );

    // 5. Team Issues & Risks, Escalations, Reports, Resource Requests, Shared Docs
    db.run(
      `INSERT INTO team_issues (
        team_id, project_id, issue_type, title, description, owner_employee_id,
        priority, target_resolution_date, status, escalated_to_manager, created_at, updated_at
      ) VALUES (?, ?, 'Delivery Risk', 'Staging Load-Test Environment Quota Limit',
        'Concurrent SSO load tests hit staging connection cap during peak QA windows.', ?, 'High', ?, 'Investigating', 0, ?, ?)`,
      [alphaTeam.id, prj2?.id ?? null, alexEmp?.id ?? sarahEmp.id, offsetDate(5), ts, ts],
      false,
    );

    db.run(
      `INSERT INTO team_escalations (
        team_id, submitted_by_employee_id, category, subject, details, priority, manager_name, status, manager_response, created_at
      ) VALUES (?, ?, 'Resource Problem', 'Request Additional QA Automation Slot for Q2 Release',
        'Current sprint velocity requires dedicated automated regression capacity ahead of compliance audit.', 'High',
        'Claire Bennett', 'Under Manager Review', 'Reviewing Q2 engineering allocation this week.', ?)`,
      [alphaTeam.id, sarahEmp.id, ts],
      false,
    );

    db.run(
      `INSERT INTO team_reports (
        team_id, submitted_by_employee_id, report_type, period_start, period_end,
        summary, achievements, challenges, risks, resource_requirements, manager_feedback, created_at
      ) VALUES (?, ?, 'Weekly', ?, ?, 'Core AI & Security Squad delivered Employee Portal telemetry and RBAC hardening.',
        'Completed KPI architecture & rate-limiter benchmark.', 'Staging quota contention during peak tests.',
        'Minor delay on external SMTP sandbox testing.', '1 staging DB replica.', 'Great progress — keep security tests green.', ?)`,
      [alphaTeam.id, sarahEmp.id, offsetDate(-7), offsetDate(0), ts],
      false,
    );

    db.run(
      `INSERT INTO team_resource_requests (
        team_id, requested_by_employee_id, resource_type, item_name, quantity, justification, target_department, status, created_at
      ) VALUES (?, ?, 'Software Access', 'Staging APM Telemetry Seats', 2,
        'Needed for distributed trace inspection on AI Workforce Analytics endpoints.', 'IT & Operations', 'Pending Department Approval', ?)`,
      [alphaTeam.id, sarahEmp.id, ts],
      false,
    );

    db.run(
      `INSERT INTO team_documents (
        team_id, project_id, title, folder, doc_type, file_name, uploaded_by_name, version, shared_with_team, created_at
      ) VALUES (?, ?, 'Core AI Squad Coding & RBAC SOP', 'Team Guidelines', 'Standard Operating Procedure',
        'BGG_AI_Squad_RBAC_SOP_v2.pdf', 'Sarah Jenkins', '2.0', 1, ?)`,
      [alphaTeam.id, prj2?.id ?? null, ts],
      false,
    );

    const mtg1 = db.queryOne<{ id: number }>("SELECT id FROM meetings WHERE title LIKE 'Engineering Sprint%'");
    if (mtg1) {
      db.run(
        `INSERT INTO meeting_participants (meeting_id, employee_id, participant_name, rsvp_status)
         VALUES (?, ?, 'Sarah Jenkins', 'Accepted')`,
        [mtg1.id, sarahEmp.id],
        false,
      );
      db.run(
        `INSERT INTO meeting_action_items (meeting_id, team_id, title, owner_name, due_date, status, decisions_summary, created_at)
         VALUES (?, ?, 'Finalize Sprint 14 RBAC Sign-off Checklist', 'Alex Morgan', ?, 'Open',
           'Team agreed to enforce strict server-side verification for all portal routes.', ?)`,
        [mtg1.id, alphaTeam.id, offsetDate(3), ts],
        false,
      );
    }

    // Team Leader Notifications
    db.run(
      `INSERT INTO notifications (employee_id, type, title, message, link_module, is_read, created_at)
       VALUES (?, 'Task Review Required', 'TASK-409 Submitted for Review',
         'Alex Morgan submitted Zero-Trust Telemetry Rate Limiter Benchmark for your review.', 'task-reviews', 0, ?)`,
      [sarahEmp.id, ts],
      false,
    );
    db.run(
      `INSERT INTO notifications (employee_id, type, title, message, link_module, is_read, created_at)
       VALUES (?, 'Attendance Exception', 'Pending Attendance Correction Logged',
         'Alex Morgan submitted an attendance correction request awaiting authorized review.', 'attendance-corrections', 0, ?)`,
      [sarahEmp.id, ts],
      false,
    );

    db.run(
      `INSERT INTO notification_preferences (employee_id, email_enabled, in_app_enabled, attendance_reminders, task_alerts, payroll_alerts)
       VALUES (?, 1, 1, 1, 1, 0)`,
      [sarahEmp.id],
      false,
    );
  });
}
