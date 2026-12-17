import type { AppDatabase } from './database';
import { nowIso } from '../utils/crypto';

function offsetDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Non-destructive incremental seed for the HR Dashboard module.
 */
export function seedHrDataIfMissing(db: AppDatabase): void {
  const existingJobs = db.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM job_openings');
  if (existingJobs && Number(existingJobs.cnt) > 0) {
    return;
  }

  const ts = nowIso();
  db.transaction(() => {
    const hrEmp = db.queryOne<{ id: number }>("SELECT id FROM employees WHERE work_email = 'hr@brightgridglobal.com'");
    const engDept = db.queryOne<{ id: number }>("SELECT id FROM departments WHERE code = 'ENG'");
    const pdoDept = db.queryOne<{ id: number }>("SELECT id FROM departments WHERE code = 'PDO'");
    const priyaEmp = db.queryOne<{ id: number }>("SELECT id FROM employees WHERE employee_code = 'BGG-EMP-1088'");
    const alexEmp = db.queryOne<{ id: number }>("SELECT id FROM employees WHERE employee_code = 'BGG-EMP-1042'");

    if (!hrEmp || !engDept || !pdoDept) {
      return;
    }

    // 1. Job Openings & Candidates
    db.run(
      `INSERT INTO job_openings (job_code, title, department_id, description, requirements, employment_type, location, openings_count, status, created_by_employee_id, created_at)
       VALUES ('JOB-ENG-201', 'Senior Distributed Systems Engineer', ?, 'Design scalable enterprise APIs and zero-trust telemetry services.', '5+ yrs Node.js/TypeScript, SQL, security architecture', 'Full-Time Permanent', 'Hybrid — San Francisco HQ', 2, 'Open', ?, ?)`,
      [engDept.id, hrEmp.id, ts],
      false,
    );
    db.run(
      `INSERT INTO job_openings (job_code, title, department_id, description, requirements, employment_type, location, openings_count, status, created_by_employee_id, created_at)
       VALUES ('JOB-PDO-104', 'Technical Delivery Coordinator', ?, 'Coordinate project milestones, QA tracking, and cross-team delivery.', '3+ yrs project governance and agile delivery', 'Full-Time Permanent', 'Office — San Francisco HQ', 1, 'Open', ?, ?)`,
      [pdoDept.id, hrEmp.id, ts],
      false,
    );

    const job1 = db.queryOne<{ id: number }>("SELECT id FROM job_openings WHERE job_code = 'JOB-ENG-201'")!;
    const job2 = db.queryOne<{ id: number }>("SELECT id FROM job_openings WHERE job_code = 'JOB-PDO-104'")!;

    db.run(
      `INSERT INTO candidates (job_id, full_name, email, phone, resume_ref, experience_years, status, interview_date, interview_feedback, updated_at, created_at)
       VALUES (?, 'Maya Lin', 'maya.lin@example.com', '+1 (415) 555-0181', 'Maya_Lin_Resume.pdf', 6.5, 'Interview Scheduled', ?, 'Strong system design screen; scheduled for panel interview.', ?, ?)`,
      [job1.id, offsetDate(2), ts, ts],
      false,
    );
    db.run(
      `INSERT INTO candidates (job_id, full_name, email, phone, resume_ref, experience_years, status, interview_date, interview_feedback, updated_at, created_at)
       VALUES (?, 'Liam OConnor', 'liam.oconnor@example.com', '+1 (415) 555-0194', 'Liam_OConnor_CV.pdf', 4.5, 'Shortlisted', NULL, 'Passed initial technical screen.', ?, ?)`,
      [job2.id, ts, ts],
      false,
    );

    // 2. Appraisal Cycles, Probation & Designation History
    db.run(
      `INSERT INTO appraisal_cycles (title, cycle_period, start_date, end_date, status, created_at)
       VALUES ('Mid-Year Enterprise Performance Appraisal', 'H1 2026', ?, ?, 'Active', ?)`,
      [offsetDate(-15), offsetDate(30), ts],
      false,
    );

    if (priyaEmp) {
      db.run(
        `INSERT OR IGNORE INTO employee_probation_records (employee_id, is_under_probation, probation_end_date, review_status)
         VALUES (?, 1, ?, 'Mid-Probation Check Scheduled')`,
        [priyaEmp.id, offsetDate(35)],
        false,
      );
    }
    if (alexEmp) {
      db.run(
        `INSERT INTO designation_history (employee_id, previous_designation, new_designation, previous_grade, new_grade, effective_date, approved_by, notes, created_at)
         VALUES (?, 'Software Engineer II', 'Senior Software Engineer', 'L4', 'L5 (Senior)', '2025-01-01', 'Marcus Vance & Sarah Jenkins', 'Annual promotion cycle.', ?)`,
        [alexEmp.id, ts],
        false,
      );
    }

    // 3. HR Notifications
    db.run(
      `INSERT INTO notifications (employee_id, type, title, message, link_module, is_read, created_at)
       VALUES (?, 'Recruitment', 'Candidate Panel Scheduled', 'Maya Lin is scheduled for Senior Distributed Systems Engineer interview.', 'candidates', 0, ?)`,
      [hrEmp.id, ts],
      false,
    );
    db.run(
      `INSERT OR IGNORE INTO notification_preferences (employee_id, email_enabled, in_app_enabled, attendance_reminders, task_alerts, payroll_alerts)
       VALUES (?, 1, 1, 1, 1, 1)`,
      [hrEmp.id],
      false,
    );
  });
}
