import type { AppDatabase } from './database';
import { hashPassword, nowIso } from '../utils/crypto';

function formatDateOffset(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

function formatDateTimeOffset(offsetDays: number, hour: number, minute = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

export function seedDatabaseIfEmpty(db: AppDatabase): void {
  const existingUsers = db.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM users');
  if (existingUsers && Number(existingUsers.cnt) > 0) {
    return;
  }

  const ts = nowIso();
  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth() + 1;

  db.transaction(() => {
    // 1. Departments
    db.run(
      `INSERT INTO departments (name, code, head_name, created_at) VALUES (?, ?, ?, ?)`,
      ['Engineering & AI Platform', 'ENG', 'Sarah Jenkins', ts],
      false,
    );
    db.run(
      `INSERT INTO departments (name, code, head_name, created_at) VALUES (?, ?, ?, ?)`,
      ['Human Resources', 'HR', 'Marcus Vance', ts],
      false,
    );
    db.run(
      `INSERT INTO departments (name, code, head_name, created_at) VALUES (?, ?, ?, ?)`,
      ['Product & Delivery Operations', 'PDO', 'Elena Rostova', ts],
      false,
    );
    db.run(
      `INSERT INTO departments (name, code, head_name, created_at) VALUES (?, ?, ?, ?)`,
      ['Finance & Corporate Governance', 'FIN', 'David Chen', ts],
      false,
    );

    const engDept = db.queryOne<{ id: number }>(`SELECT id FROM departments WHERE code = 'ENG'`)!;
    const hrDept = db.queryOne<{ id: number }>(`SELECT id FROM departments WHERE code = 'HR'`)!;
    const pdoDept = db.queryOne<{ id: number }>(`SELECT id FROM departments WHERE code = 'PDO'`)!;

    // 2. Users (Employee + Isolated Second Employee + Non-Employee roles for RBAC verification)
    const empPass = hashPassword('Employee@2026');
    const hrPass = hashPassword('Manager@2026');
    const ceoPass = hashPassword('Executive@2026');

    db.run(
      `INSERT INTO users (email, password_hash, password_salt, role, is_active, mfa_enabled, created_at)
       VALUES (?, ?, ?, 'employee', 1, 1, ?)`,
      ['alex.morgan@brightgridglobal.com', empPass.hash, empPass.salt, ts],
      false,
    );
    db.run(
      `INSERT INTO users (email, password_hash, password_salt, role, is_active, mfa_enabled, created_at)
       VALUES (?, ?, ?, 'employee', 1, 0, ?)`,
      ['priya.nair@brightgridglobal.com', empPass.hash, empPass.salt, ts],
      false,
    );
    db.run(
      `INSERT INTO users (email, password_hash, password_salt, role, is_active, mfa_enabled, created_at)
       VALUES (?, ?, ?, 'hr', 1, 1, ?)`,
      ['hr@brightgridglobal.com', hrPass.hash, hrPass.salt, ts],
      false,
    );
    db.run(
      `INSERT INTO users (email, password_hash, password_salt, role, is_active, mfa_enabled, created_at)
       VALUES (?, ?, ?, 'ceo', 1, 1, ?)`,
      ['ceo@brightgridglobal.com', ceoPass.hash, ceoPass.salt, ts],
      false,
    );

    const alexUser = db.queryOne<{ id: number }>(`SELECT id FROM users WHERE email = 'alex.morgan@brightgridglobal.com'`)!;
    const priyaUser = db.queryOne<{ id: number }>(`SELECT id FROM users WHERE email = 'priya.nair@brightgridglobal.com'`)!;
    const hrUser = db.queryOne<{ id: number }>(`SELECT id FROM users WHERE email = 'hr@brightgridglobal.com'`)!;
    const ceoUser = db.queryOne<{ id: number }>(`SELECT id FROM users WHERE email = 'ceo@brightgridglobal.com'`)!;

    // 3. Employees
    db.run(
      `INSERT INTO employees (
        user_id, employee_code, full_name, avatar_url, dob, phone, personal_email, work_email,
        address, emergency_contact_name, emergency_contact_phone, emergency_contact_relation,
        department_id, designation, employment_type, joining_date, reporting_manager_id,
        reporting_manager_name, work_location, grade, employment_status, work_experience_years,
        privacy_show_phone, privacy_show_email, created_at, updated_at
      ) VALUES (?, ?, ?, '', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, 0, 1, ?, ?)`,
      [
        alexUser.id,
        'BGG-EMP-1042',
        'Alex Morgan',
        '1994-05-18',
        '+1 (415) 890-4412',
        'alex.morgan.personal@example.com',
        'alex.morgan@brightgridglobal.com',
        '742 Evergreen Terrace, Suite 4B, San Francisco, CA 94107',
        'Jordan Morgan',
        '+1 (415) 890-9910',
        'Spouse',
        engDept.id,
        'Senior Software Engineer',
        'Full-Time Permanent',
        '2023-03-15',
        'Sarah Jenkins',
        'Hybrid — San Francisco HQ',
        'L5 (Senior)',
        'Active',
        6.5,
        ts,
        ts,
      ],
      false,
    );

    db.run(
      `INSERT INTO employees (
        user_id, employee_code, full_name, avatar_url, dob, phone, personal_email, work_email,
        address, emergency_contact_name, emergency_contact_phone, emergency_contact_relation,
        department_id, designation, employment_type, joining_date, reporting_manager_id,
        reporting_manager_name, work_location, grade, employment_status, work_experience_years,
        privacy_show_phone, privacy_show_email, created_at, updated_at
      ) VALUES (?, ?, ?, '', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, 0, 1, ?, ?)`,
      [
        priyaUser.id,
        'BGG-EMP-1088',
        'Priya Nair',
        '1996-09-22',
        '+1 (415) 777-2301',
        'priya.nair.personal@example.com',
        'priya.nair@brightgridglobal.com',
        '215 Market St, San Francisco, CA 94105',
        'Rohan Nair',
        '+1 (415) 777-8812',
        'Sibling',
        pdoDept.id,
        'Delivery Analyst',
        'Full-Time Permanent',
        '2024-01-10',
        'Elena Rostova',
        'Office — San Francisco HQ',
        'L4',
        'Active',
        4.0,
        ts,
        ts,
      ],
      false,
    );

    // Directory entries for HR & CEO
    db.run(
      `INSERT INTO employees (
        user_id, employee_code, full_name, work_email, department_id, designation,
        employment_type, joining_date, reporting_manager_name, work_location, grade,
        employment_status, work_experience_years, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        hrUser.id,
        'BGG-HR-0014',
        'Marcus Vance',
        'hr@brightgridglobal.com',
        hrDept.id,
        'Director of People Operations',
        'Full-Time Permanent',
        '2021-02-01',
        'Claire Bennett',
        'Office — San Francisco HQ',
        'E1',
        'Active',
        11.0,
        ts,
        ts,
      ],
      false,
    );
    db.run(
      `INSERT INTO employees (
        user_id, employee_code, full_name, work_email, department_id, designation,
        employment_type, joining_date, reporting_manager_name, work_location, grade,
        employment_status, work_experience_years, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        ceoUser.id,
        'BGG-EXEC-0001',
        'Claire Bennett',
        'ceo@brightgridglobal.com',
        engDept.id,
        'Chief Executive Officer',
        'Executive',
        '2019-01-15',
        'Board of Directors',
        'Office — San Francisco HQ',
        'C-Suite',
        'Active',
        18.0,
        ts,
        ts,
      ],
      false,
    );

    const alexEmp = db.queryOne<{ id: number }>(`SELECT id FROM employees WHERE employee_code = 'BGG-EMP-1042'`)!;
    const priyaEmp = db.queryOne<{ id: number }>(`SELECT id FROM employees WHERE employee_code = 'BGG-EMP-1088'`)!;

    // 4. Shifts
    db.run(
      `INSERT INTO shifts (name, start_time, end_time, is_night_shift, grace_minutes) VALUES (?, ?, ?, 0, 15)`,
      ['Standard Day Shift (UTC-8)', '09:00', '18:00'],
      false,
    );
    db.run(
      `INSERT INTO shifts (name, start_time, end_time, is_night_shift, grace_minutes) VALUES (?, ?, ?, 0, 15)`,
      ['Early Core Shift', '07:30', '16:30'],
      false,
    );
    db.run(
      `INSERT INTO shifts (name, start_time, end_time, is_night_shift, grace_minutes) VALUES (?, ?, ?, 1, 15)`,
      ['Global Night Support Shift', '21:00', '06:00'],
      false,
    );

    const dayShift = db.queryOne<{ id: number }>(`SELECT id FROM shifts WHERE start_time = '09:00'`)!;
    db.run(
      `INSERT INTO employee_shifts (employee_id, shift_id, effective_from, is_active) VALUES (?, ?, '2024-01-01', 1)`,
      [alexEmp.id, dayShift.id],
      false,
    );
    db.run(
      `INSERT INTO employee_shifts (employee_id, shift_id, effective_from, is_active) VALUES (?, ?, '2024-01-10', 1)`,
      [priyaEmp.id, dayShift.id],
      false,
    );

    // 5. Historical Attendance Records for Alex Morgan (past 6 working days)
    const pastAttendance = [
      { offset: -6, login: '08:55', logout: '18:05', loc: 'Office', mins: 505, brk: 45, late: 0, early: 0, ot: 5 },
      { offset: -5, login: '09:04', logout: '18:15', loc: 'Remote', mins: 511, brk: 40, late: 0, early: 0, ot: 15 },
      { offset: -4, login: '09:22', logout: '18:30', loc: 'Hybrid', mins: 503, brk: 45, late: 1, early: 0, ot: 0 },
      { offset: -3, login: '08:58', logout: '17:45', loc: 'Office', mins: 482, brk: 45, late: 0, early: 1, ot: 0 },
      { offset: -2, login: '09:00', logout: '18:45', loc: 'Remote', mins: 540, brk: 45, late: 0, early: 0, ot: 45 },
      { offset: -1, login: '08:52', logout: '18:00', loc: 'Office', mins: 508, brk: 40, late: 0, early: 0, ot: 0 },
    ];

    for (const row of pastAttendance) {
      const dateStr = formatDateOffset(row.offset);
      db.run(
        `INSERT INTO attendance_records (
          employee_id, attendance_date, reported_login_time, login_location, login_remarks,
          login_server_submitted_at, reported_logout_time, eod_work_summary, logout_remarks,
          logout_server_submitted_at, total_work_minutes, total_break_minutes, status,
          is_late, is_early_departure, is_half_day, overtime_minutes, is_holiday_work,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, 'Regular check-in', ?, ?, 'Completed sprint deliverables & code reviews', '', ?, ?, ?, 'Present', ?, ?, 0, ?, 0, ?, ?)`,
        [
          alexEmp.id,
          dateStr,
          row.login,
          row.loc,
          `${dateStr}T${row.login}:04.000Z`,
          row.logout,
          `${dateStr}T${row.logout}:12.000Z`,
          row.mins,
          row.brk,
          row.late,
          row.early,
          row.ot,
          ts,
          ts,
        ],
        false,
      );
    }

    // Isolated attendance record for Priya Nair
    db.run(
      `INSERT INTO attendance_records (
        employee_id, attendance_date, reported_login_time, login_location, login_remarks,
        login_server_submitted_at, reported_logout_time, eod_work_summary, logout_server_submitted_at,
        total_work_minutes, total_break_minutes, status, created_at, updated_at
      ) VALUES (?, ?, '09:00', 'Office', 'Priya private record', ?, '18:00', 'Delivery review', ?, 495, 45, 'Present', ?, ?)`,
      [priyaEmp.id, formatDateOffset(-1), ts, ts, ts, ts],
      false,
    );

    // 6. Projects & Project Membership
    db.run(
      `INSERT INTO projects (code, name, description, department_id, manager_name, start_date, end_date, status, progress_percent)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        'BGG-PRJ-204',
        'AI Workforce Analytics Platform',
        'Core enterprise telemetry and workforce intelligence portal powering executive and operational KPIs.',
        engDept.id,
        'Sarah Jenkins',
        formatDateOffset(-45),
        formatDateOffset(60),
        'Active',
        72,
      ],
      false,
    );
    db.run(
      `INSERT INTO projects (code, name, description, department_id, manager_name, start_date, end_date, status, progress_percent)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        'BGG-PRJ-219',
        'Zero-Trust Identity Gateway',
        'Enterprise SSO, session hardening, and role-based access enforcement across Bright Grid Global services.',
        engDept.id,
        'Sarah Jenkins',
        formatDateOffset(-25),
        formatDateOffset(45),
        'Active',
        58,
      ],
      false,
    );
    db.run(
      `INSERT INTO projects (code, name, description, department_id, manager_name, start_date, end_date, status, progress_percent)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        'BGG-PRJ-999',
        'Confidential PDO Audit Migration',
        'Restricted internal project not assigned to Alex Morgan.',
        pdoDept.id,
        'Elena Rostova',
        formatDateOffset(-10),
        formatDateOffset(90),
        'Active',
        20,
      ],
      false,
    );

    const prj1 = db.queryOne<{ id: number }>(`SELECT id FROM projects WHERE code = 'BGG-PRJ-204'`)!;
    const prj2 = db.queryOne<{ id: number }>(`SELECT id FROM projects WHERE code = 'BGG-PRJ-219'`)!;
    const prj3 = db.queryOne<{ id: number }>(`SELECT id FROM projects WHERE code = 'BGG-PRJ-999'`)!;

    db.run(
      `INSERT INTO project_members (project_id, employee_id, role_in_project, responsibilities, joined_at)
       VALUES (?, ?, 'Lead Frontend Architect', 'UI architecture, telemetry charts, API integration', ?)`,
      [prj1.id, alexEmp.id, ts],
      false,
    );
    db.run(
      `INSERT INTO project_members (project_id, employee_id, role_in_project, responsibilities, joined_at)
       VALUES (?, ?, 'Security Contributor', 'RBAC policy guards and audit log instrumentation', ?)`,
      [prj2.id, alexEmp.id, ts],
      false,
    );
    db.run(
      `INSERT INTO project_members (project_id, employee_id, role_in_project, responsibilities, joined_at)
       VALUES (?, ?, 'Delivery Lead', 'Confidential PDO audit scope', ?)`,
      [prj3.id, priyaEmp.id, ts],
      false,
    );

    db.run(
      `INSERT INTO project_milestones (project_id, title, due_date, status, deliverables)
       VALUES (?, 'Phase 1: Core Telemetry Ingestion', ?, 'Completed', 'Event stream schema & aggregation jobs')`,
      [prj1.id, formatDateOffset(-10)],
      false,
    );
    db.run(
      `INSERT INTO project_milestones (project_id, title, due_date, status, deliverables)
       VALUES (?, 'Phase 2: Role-Scoped KPI Dashboards', ?, 'In Progress', 'Executive & Employee dashboard APIs')`,
      [prj1.id, formatDateOffset(14)],
      false,
    );
    db.run(
      `INSERT INTO project_milestones (project_id, title, due_date, status, deliverables)
       VALUES (?, 'RBAC Middleware Hardening', ?, 'In Progress', 'Zero-trust endpoint policies & audit verification')`,
      [prj2.id, formatDateOffset(9)],
      false,
    );
    db.run(
      `INSERT INTO project_discussions (project_id, author_employee_id, author_name, message, created_at)
       VALUES (?, ?, 'Alex Morgan', 'Completed latency profiling on the attendance metrics endpoint; p95 is under 45ms.', ?)`,
      [prj1.id, alexEmp.id, ts],
      false,
    );

    // 7. Tasks
    const seedTasks = [
      {
        code: 'TASK-401',
        prjId: prj1.id,
        title: 'Implement Attendance Telemetry Export API',
        desc: 'Build CSV export endpoint with employee-level isolation and audit log capture.',
        by: 'Sarah Jenkins',
        assigned: formatDateOffset(-5),
        start: formatDateOffset(-4),
        due: formatDateOffset(2),
        priority: 'High',
        status: 'In Progress',
        progress: 65,
        deliv: 'Export API + unit tests',
        feedback: 'Ensure server submission timestamps stay separated from employee-reported times.',
      },
      {
        code: 'TASK-402',
        prjId: prj2.id,
        title: 'Audit Session Revocation & Cookie Flags',
        desc: 'Verify HttpOnly, SameSite=Lax, and revocation enforcement across auth endpoints.',
        by: 'Sarah Jenkins',
        assigned: formatDateOffset(-2),
        start: formatDateOffset(-1),
        due: formatDateOffset(5),
        priority: 'Critical',
        status: 'New',
        progress: 0,
        deliv: 'Security checklist & integration tests',
        feedback: '',
      },
      {
        code: 'TASK-398',
        prjId: prj1.id,
        title: 'Build Executive KPI Card Component Library',
        desc: 'Standardize accessible card layouts and responsive grid rules for internal portals.',
        by: 'Sarah Jenkins',
        assigned: formatDateOffset(-12),
        start: formatDateOffset(-11),
        due: formatDateOffset(-2),
        priority: 'Medium',
        status: 'Completed',
        progress: 100,
        deliv: 'Reusable KPI card components',
        feedback: 'Approved — clean responsive layout and accessibility labels.',
      },
      {
        code: 'TASK-405',
        prjId: prj2.id,
        title: 'Document Employee Onboarding Security Policy',
        desc: 'Prepare security checklist acknowledgment template for incoming engineering hires.',
        by: 'Marcus Vance',
        assigned: formatDateOffset(-7),
        start: formatDateOffset(-6),
        due: formatDateOffset(1),
        priority: 'Medium',
        status: 'Pending',
        progress: 30,
        deliv: 'Policy summary document',
        feedback: '',
      },
    ];

    for (const t of seedTasks) {
      const normalizedStatus = t.status === 'Pending' ? 'Accepted' : t.status;
      db.run(
        `INSERT INTO tasks (
          task_code, employee_id, project_id, department_id, title, description,
          assigned_by, assigned_date, start_date, due_date, priority, status,
          progress_percent, expected_deliverables, manager_feedback, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          t.code,
          alexEmp.id,
          t.prjId,
          engDept.id,
          t.title,
          t.desc,
          t.by,
          t.assigned,
          t.start,
          t.due,
          t.priority,
          normalizedStatus,
          t.progress,
          t.deliv,
          t.feedback,
          ts,
        ],
        false,
      );
    }

    // 8. Leave Policies, Balances, Applications
    const policies = [
      ['Casual Leave', 12, 'Short-notice personal leave for errands or family commitments.', 2, 0],
      ['Sick Leave', 10, 'Medical recovery leave; medical certificate required for 3+ consecutive days.', 0, 1],
      ['Earned Leave', 18, 'Accrued annual paid vacation leave.', 10, 0],
      ['Emergency Leave', 4, 'Urgent unforeseen personal or family emergencies.', 0, 0],
      ['Unpaid Leave', 30, 'Leave without pay subject to manager and HR approval.', 0, 0],
      ['Maternity / Paternity Leave', 90, 'Parental care leave per statutory company policy.', 0, 1],
      ['Compensatory Off', 6, 'Earned off for approved holiday or overtime work.', 2, 0],
      ['Special Leave', 5, 'Bereavement, jury duty, or company-approved special events.', 0, 1],
    ] as const;

    for (const [cat, quota, desc, carry, reqDoc] of policies) {
      db.run(
        `INSERT INTO leave_policies (category, annual_quota, description, carry_forward_limit, requires_document)
         VALUES (?, ?, ?, ?, ?)`,
        [cat, quota, desc, carry, reqDoc],
        false,
      );
      db.run(
        `INSERT INTO leave_balances (employee_id, year, category, allocated_days, used_days, pending_days)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [alexEmp.id, currentYear, cat, quota, cat === 'Casual Leave' ? 2 : cat === 'Earned Leave' ? 4 : 0, cat === 'Earned Leave' ? 1 : 0],
        false,
      );
      db.run(
        `INSERT INTO leave_balances (employee_id, year, category, allocated_days, used_days, pending_days)
         VALUES (?, ?, ?, ?, 0, 0)`,
        [priyaEmp.id, currentYear, cat, quota],
        false,
      );
    }

    db.run(
      `INSERT INTO leave_applications (
        employee_id, category, start_date, end_date, is_half_day, total_days, reason,
        remarks, status, approver_name, approver_role, decision_notes, created_at, updated_at
      ) VALUES (?, 'Casual Leave', ?, ?, 0, 2, 'Family relocation logistics', 'Handover completed', 'Approved', 'Sarah Jenkins', 'Engineering Manager', 'Approved — enjoy the weekend.', ?, ?)`,
      [alexEmp.id, formatDateOffset(-20), formatDateOffset(-19), ts, ts],
      false,
    );
    db.run(
      `INSERT INTO leave_applications (
        employee_id, category, start_date, end_date, is_half_day, total_days, reason,
        remarks, status, approver_name, approver_role, decision_notes, created_at, updated_at
      ) VALUES (?, 'Earned Leave', ?, ?, 0, 1, 'Personal appointment', 'Tasks covered by team', 'Pending', 'Sarah Jenkins', 'Engineering Manager', '', ?, ?)`,
      [alexEmp.id, formatDateOffset(12), formatDateOffset(12), ts, ts],
      false,
    );

    // 9. Payroll Records & Tax Declarations (Protected per employee)
    for (let mOffset = 1; mOffset <= 3; mOffset++) {
      let m = currentMonth - mOffset;
      let y = currentYear;
      if (m <= 0) {
        m += 12;
        y -= 1;
      }
      db.run(
        `INSERT INTO payroll_records (
          employee_id, pay_month, pay_year, basic_salary, hra, other_allowances,
          incentives, deductions, tax_deducted, net_salary, payment_date, payment_status,
          payslip_number, revision_note, created_at
        ) VALUES (?, ?, ?, 6200, 2480, 920, ?, 420, 1480, ?, ?, 'Paid', ?, ?, ?)`,
        [
          alexEmp.id,
          m,
          y,
          mOffset === 1 ? 500 : 0,
          mOffset === 1 ? 8200 : 7700,
          `${y}-${String(m).padStart(2, '0')}-28`,
          `BGG-PAY-${y}${String(m).padStart(2, '0')}-1042`,
          mOffset === 1 ? 'Q1 Performance Incentive Included' : 'Standard Monthly Payroll',
          ts,
        ],
        false,
      );
    }

    // Separate private payroll record for Priya Nair (must never leak to Alex!)
    db.run(
      `INSERT INTO payroll_records (
        employee_id, pay_month, pay_year, basic_salary, hra, other_allowances,
        incentives, deductions, tax_deducted, net_salary, payment_date, payment_status,
        payslip_number, revision_note, created_at
      ) VALUES (?, ?, ?, 5100, 2000, 700, 0, 350, 1100, 6350, ?, 'Paid', ?, 'Priya Private Payroll', ?)`,
      [
        priyaEmp.id,
        currentMonth === 1 ? 12 : currentMonth - 1,
        currentMonth === 1 ? currentYear - 1 : currentYear,
        formatDateOffset(-14),
        `BGG-PAY-PRIYA-1088`,
        ts,
      ],
      false,
    );

    db.run(
      `INSERT INTO tax_declarations (
        employee_id, financial_year, regime, section_80c_amount, section_80d_amount,
        hra_claimed, other_exemptions, proof_file_name, status, submitted_at
      ) VALUES (?, ?, 'Standard Itemized', 1500, 450, 2400, 300, 'FY_Tax_Proof_Bundle.pdf', 'Verified', ?)`,
      [alexEmp.id, `${currentYear}-${currentYear + 1}`, ts],
      false,
    );

    // 10. Expenses & Travel
    db.run(
      `INSERT INTO expenses (
        employee_id, project_id, expense_date, category, amount, currency, description,
        receipt_name, payment_method, status, reimbursement_date, created_at, updated_at
      ) VALUES (?, ?, ?, 'Internet / Phone Expenses', 85.00, 'USD', 'Monthly fiber internet reimbursement for remote sprint coverage', 'isp_invoice.pdf', 'Corporate Direct Deposit', 'Paid', ?, ?, ?)`,
      [alexEmp.id, prj1.id, formatDateOffset(-16), formatDateOffset(-8), ts, ts],
      false,
    );
    db.run(
      `INSERT INTO expenses (
        employee_id, project_id, expense_date, category, amount, currency, description,
        receipt_name, payment_method, status, created_at, updated_at
      ) VALUES (?, ?, ?, 'Client Meeting Expenses', 142.50, 'USD', 'Architecture working lunch with enterprise partner', 'lunch_receipt.jpg', 'Personal Card Reimbursement', 'Under Review', ?, ?)`,
      [alexEmp.id, prj1.id, formatDateOffset(-4), ts, ts],
      false,
    );

    db.run(
      `INSERT INTO travel_requests (
        employee_id, project_id, purpose, destination, departure_date, return_date,
        estimated_budget, approved_budget, travel_preference, accommodation_request,
        status, approval_status, itinerary_notes, booking_confirmed, settlement_status, created_at
      ) VALUES (?, ?, 'Enterprise Architecture Summit', 'Seattle, WA', ?, ?, 1450, NULL, 'Morning Economy Flight', 'Downtown Partner Hotel (2 Nights)', 'Submitted', 'Pending Manager Approval', 'Awaiting manager and travel desk confirmation.', 0, 'Not Started', ?)`,
      [alexEmp.id, prj1.id, formatDateOffset(21), formatDateOffset(23), ts],
      false,
    );

    // 11. Calendar Events & Meetings
    db.run(
      `INSERT INTO calendar_events (employee_id, title, event_type, start_datetime, end_datetime, location, description, is_all_day, is_company_wide, rsvp_status)
       VALUES (NULL, 'Global Innovation Day (Company Holiday)', 'Company Holiday', ?, ?, 'All Locations', 'Paid company-wide holiday celebrating Bright Grid Global innovation.', 1, 1, 'Confirmed')`,
      [formatDateOffset(18), formatDateOffset(18)],
      false,
    );
    db.run(
      `INSERT INTO calendar_events (employee_id, title, event_type, start_datetime, end_datetime, location, description, is_all_day, is_company_wide, rsvp_status)
       VALUES (?, 'Sprint 14 Architecture Sync', 'Meeting', ?, ?, 'Conference Room B / Teams', 'Review AI Workforce Analytics milestone 2.', 0, 0, 'Accepted')`,
      [alexEmp.id, formatDateTimeOffset(1, 10, 30), formatDateTimeOffset(1, 11, 30)],
      false,
    );
    db.run(
      `INSERT INTO calendar_events (employee_id, title, event_type, start_datetime, end_datetime, location, description, is_all_day, is_company_wide, rsvp_status)
       VALUES (?, 'Annual Security & Zero-Trust Workshop', 'Training Session', ?, ?, 'Virtual Auditorium', 'Mandatory annual security briefing for engineering.', 0, 1, 'Invited')`,
      [alexEmp.id, formatDateTimeOffset(4, 14, 0), formatDateTimeOffset(4, 15, 30)],
      false,
    );

    db.run(
      `INSERT INTO meetings (title, agenda, organizer_name, organizer_email, start_datetime, end_datetime, location, meeting_link, notes, attachments_json, status)
       VALUES (?, ?, 'Sarah Jenkins', 'sarah.jenkins@brightgridglobal.com', ?, ?, 'HQ Room 402 & Hybrid', 'https://meet.brightgridglobal.internal/eng-sprint-sync', 'Bring latency benchmarks and RBAC test results.', '["Sprint14_Agenda.pdf"]', 'Scheduled')`,
      [
        'Engineering Sprint 14 Architecture Review',
        '1. Telemetry API review\n2. Zero-Trust cookie audit\n3. Release readiness sign-off',
        formatDateTimeOffset(1, 10, 30),
        formatDateTimeOffset(1, 11, 30),
      ],
      false,
    );
    db.run(
      `INSERT INTO meetings (title, agenda, organizer_name, organizer_email, start_datetime, end_datetime, location, meeting_link, notes, attachments_json, status)
       VALUES (?, ?, 'Marcus Vance', 'hr@brightgridglobal.com', ?, ?, 'Virtual Townhall', 'https://meet.brightgridglobal.internal/q2-townhall', 'Quarterly company updates and employee recognition.', '["Q2_Townhall_Deck.pdf"]', 'Scheduled')`,
      [
        'Bright Grid Global All-Hands Townhall',
        '1. CEO Strategic Outlook\n2. Engineering Milestone Highlights\n3. Service Anniversary Awards',
        formatDateTimeOffset(3, 16, 0),
        formatDateTimeOffset(3, 17, 0),
      ],
      false,
    );

    const mtg1 = db.queryOne<{ id: number }>(`SELECT id FROM meetings WHERE title LIKE 'Engineering Sprint%'`)!;
    const mtg2 = db.queryOne<{ id: number }>(`SELECT id FROM meetings WHERE title LIKE 'Bright Grid Global All-Hands%'`)!;
    db.run(
      `INSERT INTO meeting_participants (meeting_id, employee_id, participant_name, rsvp_status) VALUES (?, ?, 'Alex Morgan', 'Accepted')`,
      [mtg1.id, alexEmp.id],
      false,
    );
    db.run(
      `INSERT INTO meeting_participants (meeting_id, employee_id, participant_name, rsvp_status) VALUES (?, ?, 'Alex Morgan', 'Invited')`,
      [mtg2.id, alexEmp.id],
      false,
    );

    // 12. Announcements & Messages
    db.run(
      `INSERT INTO announcements (title, body, scope, department_id, author_name, is_pinned, published_at)
       VALUES ('Q2 Security & Hybrid Work Policy Update', 'All employees are reminded to verify MFA enrollment and submit daily attendance logs accurately in the Employee Portal.', 'Company', NULL, 'Marcus Vance (HR)', 1, ?)`,
      [ts],
      false,
    );
    db.run(
      `INSERT INTO announcements (title, body, scope, department_id, author_name, is_pinned, published_at)
       VALUES ('Engineering AI Gateway v2 Deployment Window', 'Production rollout is scheduled for Saturday 02:00 UTC with zero expected downtime.', 'Department', ?, 'Sarah Jenkins', 0, ?)`,
      [engDept.id, ts],
      false,
    );
    db.run(
      `INSERT INTO announcements (title, body, scope, department_id, author_name, is_pinned, published_at)
       VALUES ('PDO Internal Delivery Review', 'Restricted to PDO department.', 'Department', ?, 'Elena Rostova', 0, ?)`,
      [pdoDept.id, ts],
      false,
    );

    db.run(
      `INSERT INTO messages (channel_name, sender_employee_id, recipient_employee_id, department_id, subject, body, is_read, created_at)
       VALUES ('Direct', ?, ?, ?, 'Welcome to the Upgraded Employee Portal', 'Hi Alex, your verified engineering workspace and attendance tracking tools are now live.', 0, ?)`,
      [priyaEmp.id, alexEmp.id, engDept.id, ts],
      false,
    );

    // 13. Documents (Personal + Company Policies)
    const docs = [
      [alexEmp.id, 'Signed Employment Offer Letter', 'Offer Letter', 'Personal', 'Alex_Morgan_Offer_Letter.pdf', '1.0', null, 0, null],
      [alexEmp.id, 'Engineering Appointment & Grade Confirmation', 'Appointment Letter', 'Personal', 'Alex_Morgan_Appointment_L5.pdf', '2.1', null, 0, null],
      [null, 'Bright Grid Global Employee Handbook 2026', 'Employee Handbook', 'Company', 'BGG_Employee_Handbook_2026.pdf', '4.2', formatDateOffset(240), 1, null],
      [null, 'Information Security & Acceptable Use Policy', 'IT Security Policy', 'Company', 'BGG_IT_Security_Policy_v3.pdf', '3.0', formatDateOffset(180), 1, ts],
      [null, 'Attendance, Shift & Leave Governance Policy', 'Attendance Policy', 'Company', 'BGG_Attendance_Leave_Policy.pdf', '2.4', null, 1, null],
      [null, 'Corporate Code of Business Conduct', 'Code of Conduct', 'Company', 'BGG_Code_of_Conduct.pdf', '2.0', null, 0, null],
    ] as const;

    for (const [empId, title, cat, scope, file, ver, exp, reqAck, ackAt] of docs) {
      db.run(
        `INSERT INTO documents (employee_id, title, category, scope, file_name, version, expiry_date, requires_ack, acknowledged_at, uploaded_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [empId, title, cat, scope, file, ver, exp, reqAck, ackAt, ts],
        false,
      );
    }

    // 14. Performance Goals/OKRs & Reviews
    db.run(
      `INSERT INTO goals_okrs (employee_id, cycle, objective_title, key_results_json, progress_percent, deadline, status, is_draft, manager_feedback, updated_at)
       VALUES (?, ?, 'Deliver Zero-Trust Employee Portal Architecture', ?, 78, ?, 'On Track', 0, 'Strong security rigor and consistent sprint execution.', ?)`,
      [
        alexEmp.id,
        `Q2 ${currentYear}`,
        JSON.stringify([
          '100% backend RBAC enforcement across employee APIs',
          'Sub-50ms p95 latency on dashboard telemetry endpoints',
          'Zero critical accessibility violations across responsive breakpoints',
        ]),
        formatDateOffset(45),
        ts,
      ],
      false,
    );
    db.run(
      `INSERT INTO performance_reviews (employee_id, review_period, reviewer_name, self_assessment, manager_feedback, development_recommendations, discussion_requested, status, created_at)
       VALUES (?, ?, 'Sarah Jenkins', 'Led architecture design for AI Workforce Analytics and zero-trust session security.', 'Consistently delivers high-reliability features and mentors junior engineers effectively.', 'Continue expanding cross-team system design leadership.', 0, 'Completed', ?)`,
      [alexEmp.id, `Annual Review ${currentYear - 1}`, ts],
      false,
    );

    // 15. Learning Courses, Skills, Recognition
    db.run(
      `INSERT INTO courses (title, category, training_type, duration_hours, provider, is_assigned)
       VALUES ('OWASP Top 10 & Zero-Trust API Engineering', 'Security', 'Technical Training', 6.5, 'BGG Academy', 1)`,
      [],
      false,
    );
    db.run(
      `INSERT INTO courses (title, category, training_type, duration_hours, provider, is_assigned)
       VALUES ('Executive Technical Communication', 'Leadership', 'Soft Skills Training', 4.0, 'BGG Learning Hub', 0)`,
      [],
      false,
    );
    const course1 = db.queryOne<{ id: number }>(`SELECT id FROM courses WHERE is_assigned = 1`)!;
    db.run(
      `INSERT INTO employee_learning (employee_id, course_id, progress_percent, status, certificate_code, completed_at)
       VALUES (?, ?, 70, 'In Progress', '', NULL)`,
      [alexEmp.id, course1.id],
      false,
    );

    db.run(
      `INSERT INTO employee_skills (employee_id, skill_name, skill_type, proficiency, certification_name, issued_by, verified)
       VALUES (?, 'TypeScript & Distributed React Systems', 'Technical', 'Expert', '', '', 1)`,
      [alexEmp.id],
      false,
    );
    db.run(
      `INSERT INTO employee_skills (employee_id, skill_name, skill_type, proficiency, certification_name, issued_by, verified)
       VALUES (?, 'Cloud Security Architecture', 'Certification', 'Advanced', 'Certified Cloud Security Specialist', 'Cloud Security Alliance', 1)`,
      [alexEmp.id],
      false,
    );

    db.run(
      `INSERT INTO recognitions (employee_id, award_title, category, message, awarded_by, awarded_date, milestone_label)
       VALUES (?, 'Engineering Excellence Spot Award', 'Award', 'Recognized for zero-downtime migration of enterprise authentication services.', 'Sarah Jenkins', ?, 'Q1 Spot Award')`,
      [alexEmp.id, formatDateOffset(-25)],
      false,
    );
    db.run(
      `INSERT INTO recognitions (employee_id, award_title, category, message, awarded_by, awarded_date, milestone_label)
       VALUES (?, '3-Year Service Milestone', 'Work Milestone', 'Thank you for three impactful years building Bright Grid Global platforms.', 'Claire Bennett (CEO)', ?, '3 Years of Excellence')`,
      [alexEmp.id, formatDateOffset(-60)],
      false,
    );

    // 16. Company Assets, IT Requests, Onboarding
    db.run(
      `INSERT INTO company_assets (employee_id, asset_code, asset_type, model_name, serial_number, issue_date, condition_status, license_key)
       VALUES (?, 'BGG-AST-4410', 'Laptop', 'MacBook Pro 16" M3 Pro (36GB)', 'C02YM4K8MD6R', '2023-03-16', 'Good', '')`,
      [alexEmp.id],
      false,
    );
    db.run(
      `INSERT INTO company_assets (employee_id, asset_code, asset_type, model_name, serial_number, issue_date, condition_status, license_key)
       VALUES (?, 'BGG-ID-1042', 'ID & Access Card', 'HID Smart Badge RFID', 'HID-99812042', '2023-03-15', 'Active', '')`,
      [alexEmp.id],
      false,
    );
    db.run(
      `INSERT INTO company_assets (employee_id, asset_code, asset_type, model_name, serial_number, issue_date, condition_status, license_key)
       VALUES (?, 'BGG-SW-8821', 'Software License', 'JetBrains All Products Enterprise', 'JB-ENT-1042', '2024-01-01', 'Active', 'Assigned via Enterprise SSO')`,
      [alexEmp.id],
      false,
    );

    db.run(
      `INSERT INTO it_requests (employee_id, ticket_number, category, priority, subject, description, assigned_team, status, resolution_notes, created_at, updated_at)
       VALUES (?, 'IT-2026-0812', 'VPN Access Request', 'Medium', 'Renew Split-Tunnel Staging VPN Profile', 'Requesting renewal of engineering staging VPN certificate.', 'Enterprise Network Ops', 'Completed', 'Certificate renewed and deployed via MDM.', ?, ?)`,
      [alexEmp.id, ts, ts],
      false,
    );

    const onboardingSteps = [
      ['Complete Personal & Emergency Contact Profile', 'Profile', 1],
      ['Submit Identity & Tax Verification Documents', 'Documents', 1],
      ['Acknowledge IT Security & Acceptable Use Policy', 'Policies', 1],
      ['Acknowledge 2026 Employee Handbook', 'Policies', 0],
      ['Complete OWASP Zero-Trust Onboarding Training', 'Training', 0],
    ] as const;
    for (const [title, cat, done] of onboardingSteps) {
      db.run(
        `INSERT INTO onboarding_items (employee_id, title, category, is_completed, completed_at)
         VALUES (?, ?, ?, ?, ?)`,
        [alexEmp.id, title, cat, done, done ? ts : null],
        false,
      );
    }

    // 17. Surveys, Wellbeing, Notifications, Support Tickets, Personal Notes, Dashboard Preferences
    db.run(
      `INSERT INTO surveys (title, category, description, is_anonymous, is_active)
       VALUES ('Q2 Hybrid Workplace & Tooling Pulse', 'Employee Satisfaction', 'Share candid feedback on hybrid work policies and engineering tools.', 1, 1)`,
      [],
      false,
    );
    db.run(
      `INSERT INTO surveys (title, category, description, is_anonymous, is_active)
       VALUES ('Annual Training & Mentorship Survey', 'Training Feedback', 'Help L&D prioritize upcoming technical and leadership tracks.', 0, 1)`,
      [],
      false,
    );

    db.run(
      `INSERT INTO wellbeing_resources (title, category, summary, contact_info, schedule_date)
       VALUES ('24/7 Employee Assistance Program (EAP)', 'Employee Assistance', 'Confidential counseling, financial coaching, and family support resources.', 'wellbeing@brightgridglobal.com | Ext. 4400', NULL)`,
      [],
      false,
    );
    db.run(
      `INSERT INTO wellbeing_resources (title, category, summary, contact_info, schedule_date)
       VALUES ('Mindfulness & Ergonomics Live Session', 'Wellness Program', 'Guided desk ergonomics and focus habits workshop.', 'Virtual Wellness Room', ?)`,
      [formatDateOffset(6)],
      false,
    );

    const notifs = [
      ['New Task', 'New Critical Task Assigned', 'TASK-402: Audit Session Revocation & Cookie Flags is assigned to you.', 'tasks', 0],
      ['Meeting Invitation', 'All-Hands Townhall Invitation', 'You are invited to Bright Grid Global All-Hands Townhall.', 'meetings', 0],
      ['Payslip Available', 'Latest Monthly Payslip Ready', 'Your verified monthly payslip is available to view and download.', 'payroll', 1],
      ['Attendance Reminder', 'Daily Attendance Check-In', 'Remember to log your manual attendance login time for today.', 'attendance', 0],
    ] as const;
    for (const [type, title, msg, mod, read] of notifs) {
      db.run(
        `INSERT INTO notifications (employee_id, type, title, message, link_module, is_read, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [alexEmp.id, type, title, msg, mod, read, ts],
        false,
      );
    }

    db.run(
      `INSERT INTO notification_preferences (employee_id, email_enabled, in_app_enabled, attendance_reminders, task_alerts, payroll_alerts)
       VALUES (?, 1, 1, 1, 1, 1)`,
      [alexEmp.id],
      false,
    );

    db.run(
      `INSERT INTO support_tickets (employee_id, ticket_number, category, priority, subject, description, status, resolution_notes, created_at, updated_at)
       VALUES (?, 'SUP-2026-0311', 'Payroll Support', 'Low', 'Confirm Q1 Spot Award Tax Withholding Breakdown', 'Could payroll clarify the federal withholding line on the Q1 bonus?', 'Resolved', 'Breakdown attached to your latest payslip revision note.', ?, ?)`,
      [alexEmp.id, ts, ts],
      false,
    );

    db.run(
      `INSERT INTO personal_notes (employee_id, title, content, note_type, due_date, priority, is_completed, is_pinned, created_at, updated_at)
       VALUES (?, 'Sprint 14 Architecture Checklist', 'Review p95 latency logs before tomorrow morning sync.', 'Planner', ?, 'High', 0, 1, ?, ?)`,
      [alexEmp.id, formatDateOffset(1), ts, ts],
      false,
    );
    db.run(
      `INSERT INTO personal_notes (employee_id, title, content, note_type, due_date, priority, is_completed, is_pinned, created_at, updated_at)
       VALUES (?, 'Acknowledge 2026 Employee Handbook', 'Review updated remote reimbursement clause in Documents.', 'Todo', ?, 'Medium', 0, 0, ?, ?)`,
      [alexEmp.id, formatDateOffset(3), ts, ts],
      false,
    );

    db.run(
      `INSERT INTO dashboard_preferences (employee_id, hidden_widgets_json, pinned_shortcuts_json, updated_at)
       VALUES (?, '[]', '["attendance","tasks","leave","payroll"]', ?)`,
      [alexEmp.id, ts],
      false,
    );
  });
}
