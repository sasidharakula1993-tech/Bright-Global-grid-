import type { AppDatabase } from './database';
import { hashPassword, nowIso } from '../utils/crypto';

function offsetDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Non-destructive incremental seed for the Finance Dashboard module.
 */
export function seedFinanceDataIfMissing(db: AppDatabase): void {
  const existingFin = db.queryOne<{ id: number }>("SELECT id FROM users WHERE role = 'finance' LIMIT 1");
  if (existingFin) {
    return;
  }

  const ts = nowIso();
  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth() + 1;

  db.transaction(() => {
    const finDept =
      db.queryOne<{ id: number }>("SELECT id FROM departments WHERE code = 'FIN'") ??
      db.queryOne<{ id: number }>('SELECT id FROM departments ORDER BY id ASC LIMIT 1');
    if (!finDept) return;

    const finPass = hashPassword('Finance@2026');
    db.run(
      `INSERT INTO users (email, password_hash, password_salt, role, is_active, mfa_enabled, created_at)
       VALUES ('finance@brightgridglobal.com', ?, ?, 'finance', 1, 1, ?)`,
      [finPass.hash, finPass.salt, ts],
      false,
    );
    const finUser = db.queryOne<{ id: number }>("SELECT id FROM users WHERE email = 'finance@brightgridglobal.com'")!;

    db.run(
      `INSERT INTO employees (
        user_id, employee_code, full_name, work_email, department_id, designation,
        employment_type, joining_date, reporting_manager_name, work_location, grade,
        employment_status, work_experience_years, created_at, updated_at
      ) VALUES (?, 'BGG-FIN-0041', 'Olivia Grant', 'finance@brightgridglobal.com',
        ?, 'Director of Corporate Finance', 'Full-Time Permanent', '2020-09-01',
        'Claire Bennett (CEO)', 'Office — San Francisco HQ', 'E1', 'Active', 12.0, ?, ?)`,
      [finUser.id, finDept.id, ts, ts],
      false,
    );

    const finEmp = db.queryOne<{ id: number }>("SELECT id FROM employees WHERE employee_code = 'BGG-FIN-0041'")!;
    const alexEmp = db.queryOne<{ id: number }>("SELECT id FROM employees WHERE employee_code = 'BGG-EMP-1042'");
    const priyaEmp = db.queryOne<{ id: number }>("SELECT id FROM employees WHERE employee_code = 'BGG-EMP-1088'");

    if (alexEmp) {
      db.run(
        `INSERT OR IGNORE INTO finance_salary_structures (employee_id, basic_salary, hra, other_allowances, standard_deductions, tax_rate_percent, bonus_annual, effective_date, revision_note, updated_at)
         VALUES (?, 6200, 2480, 920, 420, 18, 6000, '2025-01-01', 'L5 Senior Engineering Band', ?)`,
        [alexEmp.id, ts],
        false,
      );
    }
    if (priyaEmp) {
      db.run(
        `INSERT OR IGNORE INTO finance_salary_structures (employee_id, basic_salary, hra, other_allowances, standard_deductions, tax_rate_percent, bonus_annual, effective_date, revision_note, updated_at)
         VALUES (?, 5100, 2000, 700, 350, 16, 3500, '2025-01-01', 'L4 Delivery Analyst Band', ?)`,
        [priyaEmp.id, ts],
        false,
      );
    }

    const prevMonth = currentMonth === 1 ? 12 : currentMonth - 1;
    const prevYear = currentMonth === 1 ? currentYear - 1 : currentYear;
    db.run(
      `INSERT OR IGNORE INTO finance_payroll_cycles (cycle_code, pay_month, pay_year, status, total_gross_usd, total_net_usd, approved_by, payment_reference, created_at, updated_at)
       VALUES (?, ?, ?, 'Paid', 17400, 14550, 'Olivia Grant', 'ACH-BATCH-2026-PREV', ?, ?)`,
      [`PAY-${prevYear}-${String(prevMonth).padStart(2, '0')}`, prevMonth, prevYear, ts, ts],
      false,
    );

    db.run(
      `INSERT INTO finance_vendors (vendor_code, name, category, contact_email, tax_id, status, created_at)
       VALUES ('VND-001', 'CloudCore Infrastructure Inc.', 'Cloud & Infrastructure', 'billing@cloudcore.example.com', 'US-TIN-99412', 'Active', ?)`,
      [ts],
      false,
    );
    const vnd = db.queryOne<{ id: number }>("SELECT id FROM finance_vendors WHERE vendor_code = 'VND-001'")!;

    db.run(
      `INSERT INTO finance_invoices (invoice_number, invoice_type, party_name, vendor_id, issue_date, due_date, subtotal_usd, tax_usd, total_usd, status, created_at)
       VALUES ('INV-2026-881', 'Customer', 'Apex Enterprise Logistics', NULL, ?, ?, 145000, 11600, 156600, 'Paid', ?)`,
      [offsetDate(-20), offsetDate(-5), ts],
      false,
    );
    db.run(
      `INSERT INTO finance_invoices (invoice_number, invoice_type, party_name, vendor_id, issue_date, due_date, subtotal_usd, tax_usd, total_usd, status, created_at)
       VALUES ('INV-2026-904', 'Vendor', 'CloudCore Infrastructure Inc.', ?, ?, ?, 18500, 1480, 19980, 'Unpaid', ?)`,
      [vnd.id, offsetDate(-5), offsetDate(15), ts],
      false,
    );

    db.run(
      `INSERT INTO finance_revenue_entries (source_name, category, amount_usd, recorded_date, reference_code, created_at)
       VALUES ('Enterprise SaaS Licensing Q4', 'Subscriptions', 320000, ?, 'REV-2026-Q4', ?)`,
      [offsetDate(-10), ts],
      false,
    );

    db.run(
      `INSERT INTO finance_payments (payment_ref, payment_type, payee_name, amount_usd, status, confirmed_by, payment_date, created_at)
       VALUES ('PAYREF-2026-019', 'Employee Reimbursement', 'Alex Morgan', 85.00, 'Completed', 'Olivia Grant', ?, ?)`,
      [offsetDate(-8), ts],
      false,
    );

    db.run(
      `INSERT INTO finance_tax_compliance (filing_name, tax_period, due_date, estimated_amount_usd, status, document_ref, created_at)
       VALUES ('Quarterly Federal Payroll Withholding (Form 941)', 'Q4 2026', ?, 48200, 'In Review', 'Form_941_Draft.pdf', ?)`,
      [offsetDate(20), ts],
      false,
    );

    db.run(
      `INSERT INTO notifications (employee_id, type, title, message, link_module, is_read, created_at)
       VALUES (?, 'Expense Review', 'Employee Expense Claim Under Review', 'Alex Morgan submitted $142.50 Client Meeting Expenses awaiting Finance review.', 'expenses', 0, ?)`,
      [finEmp.id, ts],
      false,
    );
    db.run(
      `INSERT OR IGNORE INTO notification_preferences (employee_id, email_enabled, in_app_enabled, attendance_reminders, task_alerts, payroll_alerts)
       VALUES (?, 1, 1, 0, 1, 1)`,
      [finEmp.id],
      false,
    );
  });
}
