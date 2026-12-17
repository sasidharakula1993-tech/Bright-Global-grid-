import { Router } from 'express';
import type { AppDatabase } from '../db/database';
import { createAuthMiddleware, writeAuditLog } from '../middleware/auth';
import { nowIso } from '../utils/crypto';

const PAYROLL_TRANSITIONS: Record<string, string[]> = {
  Draft: ['Calculated'],
  Calculated: ['Under Review'],
  'Under Review': ['Approved'],
  Approved: ['Payment Processing'],
  'Payment Processing': ['Paid'],
  Paid: [],
};

export function createFinanceRoutes(db: AppDatabase): Router {
  const router = Router();
  const { requireFinance } = createAuthMiddleware(db);

  router.use(requireFinance);

  router.get('/overview', (req, res) => {
    const auth = req.auth!;
    const today = new Date().toISOString().slice(0, 10);
    const monthPrefix = today.slice(0, 7);

    const profile = db.queryOne<Record<string, any>>(
      `SELECT e.*, d.name AS department_name FROM employees e JOIN departments d ON d.id = e.department_id WHERE e.id = ?`,
      [auth.employeeId!],
    );

    const revEntries = db.queryOne<{ total: number }>('SELECT COALESCE(SUM(amount_usd), 0) AS total FROM finance_revenue_entries')?.total ?? 0;
    const paidCustInv = db.queryOne<{ total: number }>("SELECT COALESCE(SUM(total_usd), 0) AS total FROM finance_invoices WHERE invoice_type = 'Customer' AND status = 'Paid'")?.total ?? 0;
    const totalRevenue = Number(revEntries) + Number(paidCustInv);

    const empExpTotal = db.queryOne<{ total: number }>("SELECT COALESCE(SUM(amount), 0) AS total FROM expenses WHERE status IN ('Approved', 'Paid')")?.total ?? 0;
    const paidVendorInv = db.queryOne<{ total: number }>("SELECT COALESCE(SUM(total_usd), 0) AS total FROM finance_invoices WHERE invoice_type = 'Vendor' AND status = 'Paid'")?.total ?? 0;
    const totalExpenses = Number(empExpTotal) + Number(paidVendorInv);

    const monthlyExpenses =
      db.queryOne<{ total: number }>(
        "SELECT COALESCE(SUM(amount), 0) AS total FROM expenses WHERE expense_date LIKE ? AND status IN ('Approved', 'Paid')",
        [`${monthPrefix}%`],
      )?.total ?? 0;

    const deptBudgets = db.queryAll<{ department_id: number; name: string; annual_budget_usd: number; utilized_budget_usd: number }>(
      `SELECT dd.department_id, d.name, dd.annual_budget_usd, dd.utilized_budget_usd
       FROM department_details dd JOIN departments d ON d.id = dd.department_id`,
    );
    const totalAnnualBudget = deptBudgets.reduce((s, b) => s + Number(b.annual_budget_usd), 0);
    const totalUtilizedBudget = deptBudgets.reduce((s, b) => s + Number(b.utilized_budget_usd), 0);
    const availableBudget = Math.max(0, totalAnnualBudget - totalUtilizedBudget);
    const budgetUtilizationPct = totalAnnualBudget > 0 ? Math.round((totalUtilizedBudget / totalAnnualBudget) * 100) : 0;

    const pendingPayments = db.queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM finance_payments WHERE status = 'Pending Confirmation'")?.cnt ?? 0;
    const completedPayments = db.queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM finance_payments WHERE status = 'Completed'")?.cnt ?? 0;
    const pendingPayroll = db.queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM finance_payroll_cycles WHERE status != 'Paid'")?.cnt ?? 0;
    const completedPayroll = db.queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM finance_payroll_cycles WHERE status = 'Paid'")?.cnt ?? 0;
    const outstandingInvoices = db.queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM finance_invoices WHERE status IN ('Unpaid', 'Overdue')")?.cnt ?? 0;
    const transactionsCount = db.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM finance_payments')?.cnt ?? 0;
    const upcomingObligations = db.queryOne<{ cnt: number }>(
      "SELECT COUNT(*) AS cnt FROM finance_tax_compliance WHERE status != 'Filed'",
    )?.cnt ?? 0;

    const notifications = db.queryAll('SELECT * FROM notifications WHERE employee_id = ? ORDER BY created_at DESC LIMIT 8', [
      auth.employeeId!,
    ]);

    res.json({
      profile: { ...profile, currentDate: today },
      summaryCards: {
        totalRevenue,
        totalExpenses,
        availableBudget,
        monthlyExpenses: Number(monthlyExpenses),
        pendingPayments: Number(pendingPayments),
        completedPayments: Number(completedPayments),
        pendingSalaryProcessing: Number(pendingPayroll),
        payrollCompleted: Number(completedPayroll),
        outstandingInvoices: Number(outstandingInvoices),
        budgetUtilizationPct,
        financialTransactions: Number(transactionsCount),
        upcomingObligations: Number(upcomingObligations) + Number(outstandingInvoices),
      },
      deptBudgets,
      notifications,
    });
  });

  // =========================================================
  // PAYROLL MANAGEMENT & SALARY RECORDS
  // =========================================================

  router.get('/payroll', (_req, res) => {
    const cycles = db.queryAll('SELECT * FROM finance_payroll_cycles ORDER BY pay_year DESC, pay_month DESC');
    const salaries = db.queryAll(
      `SELECT fss.*, e.employee_code, e.full_name, e.designation, d.name AS department_name
       FROM finance_salary_structures fss
       JOIN employees e ON e.id = fss.employee_id
       JOIN departments d ON d.id = e.department_id
       ORDER BY e.full_name ASC`,
    );
    const records = db.queryAll(
      `SELECT pr.*, e.full_name, e.employee_code FROM payroll_records pr JOIN employees e ON e.id = pr.employee_id ORDER BY pr.pay_year DESC, pr.pay_month DESC`,
    );
    const hrCoordRequests = db.queryAll(
      `SELECT scr.*, e.full_name AS employee_name FROM salary_coordination_requests scr JOIN employees e ON e.id = scr.employee_id ORDER BY scr.created_at DESC`,
    );
    const employees = db.queryAll('SELECT id, employee_code, full_name FROM employees ORDER BY full_name ASC');
    res.json({ cycles, salaries, records, hrCoordRequests, employees });
  });

  router.post('/payroll/cycles', (req, res) => {
    const auth = req.auth!;
    const payMonth = Number(req.body?.payMonth);
    const payYear = Number(req.body?.payYear);
    if (!payMonth || payMonth < 1 || payMonth > 12 || !payYear) {
      res.status(400).json({ message: 'Valid payMonth (1-12) and payYear are required.' });
      return;
    }
    const existing = db.queryOne('SELECT id FROM finance_payroll_cycles WHERE pay_month = ? AND pay_year = ?', [
      payMonth,
      payYear,
    ]);
    if (existing) {
      res.status(409).json({ message: `Payroll cycle for ${payMonth}/${payYear} already exists (duplicate prevented).` });
      return;
    }

    const structures = db.queryAll<{
      employee_id: number;
      basic_salary: number;
      hra: number;
      other_allowances: number;
      standard_deductions: number;
      tax_rate_percent: number;
    }>('SELECT * FROM finance_salary_structures');

    const totals = structures.reduce(
      (acc, s) => {
        const gross = Number(s.basic_salary) + Number(s.hra) + Number(s.other_allowances);
        const tax = Number(((gross * Number(s.tax_rate_percent)) / 100).toFixed(2));
        const net = Number((gross - Number(s.standard_deductions) - tax).toFixed(2));
        acc.gross += gross;
        acc.net += net;
        return acc;
      },
      { gross: 0, net: 0 },
    );

    const ts = nowIso();
    const cycleCode = `PAY-${payYear}-${String(payMonth).padStart(2, '0')}`;
    const ins = db.run(
      `INSERT INTO finance_payroll_cycles (cycle_code, pay_month, pay_year, status, total_gross_usd, total_net_usd, created_at, updated_at)
       VALUES (?, ?, ?, 'Calculated', ?, ?, ?, ?)`,
      [cycleCode, payMonth, payYear, totals.gross, totals.net, ts, ts],
    );
    writeAuditLog(db, {
      userId: auth.userId,
      employeeId: auth.employeeId,
      action: 'FIN_PAYROLL_CYCLE_CREATED',
      entityType: 'finance_payroll_cycle',
      entityId: ins.lastInsertRowid,
      details: { cycleCode, payMonth, payYear },
      ipAddress: req.ip,
    });
    res.status(201).json({ cycle: db.queryOne('SELECT * FROM finance_payroll_cycles WHERE id = ?', [ins.lastInsertRowid]) });
  });

  router.patch('/payroll/cycles/:id/advance', (req, res) => {
    const auth = req.auth!;
    const id = Number(req.params.id);
    const nextStatus = String(req.body?.nextStatus ?? '').trim();
    const paymentReference = String(req.body?.paymentReference ?? '').trim();

    const cycle = db.queryOne<Record<string, any>>('SELECT * FROM finance_payroll_cycles WHERE id = ?', [id]);
    if (!cycle) {
      res.status(404).json({ message: 'Payroll cycle not found.' });
      return;
    }

    const allowed = PAYROLL_TRANSITIONS[cycle.status] ?? [];
    if (!allowed.includes(nextStatus)) {
      res.status(400).json({
        message: `Invalid workflow transition from '${cycle.status}' to '${nextStatus}'. Required sequence: Draft -> Calculated -> Under Review -> Approved -> Payment Processing -> Paid.`,
      });
      return;
    }

    if (nextStatus === 'Paid' && !paymentReference) {
      res.status(400).json({
        message: 'A verified payment batch reference is required before marking payroll Paid.',
      });
      return;
    }

    const ts = nowIso();
    db.transaction(() => {
      db.run(
        `UPDATE finance_payroll_cycles SET status = ?, approved_by = CASE WHEN ? = 'Approved' THEN ? ELSE approved_by END,
         payment_reference = COALESCE(NULLIF(?, ''), payment_reference), updated_at = ? WHERE id = ?`,
        [nextStatus, nextStatus, auth.fullName, paymentReference, ts, id],
        false,
      );

      if (nextStatus === 'Paid') {
        const structures = db.queryAll<any>('SELECT fss.*, e.employee_code FROM finance_salary_structures fss JOIN employees e ON e.id = fss.employee_id');
        for (const s of structures) {
          const gross = Number(s.basic_salary) + Number(s.hra) + Number(s.other_allowances);
          const tax = Number(((gross * Number(s.tax_rate_percent)) / 100).toFixed(2));
          const net = Number((gross - Number(s.standard_deductions) - tax).toFixed(2));
          const slipNum = `BGG-PAY-${cycle.pay_year}${String(cycle.pay_month).padStart(2, '0')}-${s.employee_id}`;
          db.run(
            `INSERT OR IGNORE INTO payroll_records (
              employee_id, pay_month, pay_year, basic_salary, hra, other_allowances,
              incentives, deductions, tax_deducted, net_salary, payment_date, payment_status,
              payslip_number, revision_note, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, 'Paid', ?, ?, ?)`,
            [
              s.employee_id,
              cycle.pay_month,
              cycle.pay_year,
              s.basic_salary,
              s.hra,
              s.other_allowances,
              s.standard_deductions,
              tax,
              net,
              ts.slice(0, 10),
              slipNum,
              s.revision_note || 'Processed via Finance Batch',
              ts,
            ],
            false,
          );
        }

        db.run(
          `INSERT INTO finance_payments (payment_ref, payment_type, payee_name, related_entity_id, amount_usd, status, confirmed_by, payment_date, created_at)
           VALUES (?, 'Payroll Batch', ?, ?, ?, 'Completed', ?, ?, ?)`,
          [paymentReference, `Cycle ${cycle.cycle_code}`, id, cycle.total_net_usd, auth.fullName, ts.slice(0, 10), ts],
          false,
        );
      }
    });

    writeAuditLog(db, {
      userId: auth.userId,
      employeeId: auth.employeeId,
      action: `FIN_PAYROLL_${nextStatus.toUpperCase().replace(/\s+/g, '_')}`,
      entityType: 'finance_payroll_cycle',
      entityId: id,
      details: { nextStatus, paymentReference },
      ipAddress: req.ip,
    });

    res.json({ cycle: db.queryOne('SELECT * FROM finance_payroll_cycles WHERE id = ?', [id]) });
  });

  router.put('/salaries/:employeeId', (req, res) => {
    const auth = req.auth!;
    const employeeId = Number(req.params.employeeId);
    const basicSalary = Number(req.body?.basicSalary);
    const hra = Number(req.body?.hra ?? 0);
    const otherAllowances = Number(req.body?.otherAllowances ?? 0);
    const standardDeductions = Number(req.body?.standardDeductions ?? 0);
    const taxRatePercent = Number(req.body?.taxRatePercent ?? 18);
    const revisionNote = String(req.body?.revisionNote ?? '').trim();

    if (!employeeId || !Number.isFinite(basicSalary) || basicSalary <= 0) {
      res.status(400).json({ message: 'Valid employee and positive basic salary are required.' });
      return;
    }

    const ts = nowIso();
    db.run(
      `INSERT INTO finance_salary_structures (employee_id, basic_salary, hra, other_allowances, standard_deductions, tax_rate_percent, effective_date, revision_note, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(employee_id) DO UPDATE SET
         basic_salary = excluded.basic_salary, hra = excluded.hra, other_allowances = excluded.other_allowances,
         standard_deductions = excluded.standard_deductions, tax_rate_percent = excluded.tax_rate_percent,
         effective_date = excluded.effective_date, revision_note = excluded.revision_note, updated_at = excluded.updated_at`,
      [employeeId, basicSalary, hra, otherAllowances, standardDeductions, taxRatePercent, ts.slice(0, 10), revisionNote, ts],
    );

    writeAuditLog(db, {
      userId: auth.userId,
      employeeId: auth.employeeId,
      action: 'FIN_SALARY_STRUCTURE_UPDATED',
      entityType: 'employee',
      entityId: employeeId,
      details: { basicSalary, hra, otherAllowances },
      ipAddress: req.ip,
    });

    res.json({ salary: db.queryOne('SELECT * FROM finance_salary_structures WHERE employee_id = ?', [employeeId]) });
  });

  // =========================================================
  // EXPENSES, PAYMENTS, BUDGETS, INVOICES, VENDORS, TAX & REPORTS
  // =========================================================

  router.get('/expenses', (_req, res) => {
    const expenses = db.queryAll(
      `SELECT ex.*, e.full_name AS employee_name, e.employee_code, d.name AS department_name
       FROM expenses ex JOIN employees e ON e.id = ex.employee_id JOIN departments d ON d.id = e.department_id
       ORDER BY ex.created_at DESC`,
    );
    res.json({ expenses });
  });

  router.post('/expenses/:id/review', (req, res) => {
    const auth = req.auth!;
    const id = Number(req.params.id);
    const decision = String(req.body?.decision ?? '').trim();
    const reason = String(req.body?.reason ?? '').trim();
    const paymentRef = String(req.body?.paymentRef ?? '').trim();

    const exp = db.queryOne<Record<string, any>>('SELECT * FROM expenses WHERE id = ?', [id]);
    if (!exp) {
      res.status(404).json({ message: 'Expense claim not found.' });
      return;
    }
    if (exp.status === 'Paid') {
      res.status(409).json({ message: 'Duplicate payment prevented: Expense is already Paid.' });
      return;
    }
    if (!['Approved', 'Rejected', 'Paid'].includes(decision)) {
      res.status(400).json({ message: 'Decision must be Approved, Rejected, or Paid.' });
      return;
    }
    if (decision === 'Paid' && !paymentRef) {
      res.status(400).json({ message: 'Payment confirmation reference is required before marking Paid.' });
      return;
    }

    const ts = nowIso();
    db.transaction(() => {
      db.run(
        `UPDATE expenses SET status = ?, rejection_reason = ?, reimbursement_date = CASE WHEN ? = 'Paid' THEN ? ELSE reimbursement_date END, updated_at = ? WHERE id = ?`,
        [decision, decision === 'Rejected' ? reason : '', decision, ts.slice(0, 10), ts, id],
        false,
      );
      if (decision === 'Paid') {
        const emp = db.queryOne<{ full_name: string }>('SELECT full_name FROM employees WHERE id = ?', [exp.employee_id]);
        db.run(
          `INSERT INTO finance_payments (payment_ref, payment_type, payee_name, related_entity_id, amount_usd, status, confirmed_by, payment_date, created_at)
           VALUES (?, 'Employee Reimbursement', ?, ?, ?, 'Completed', ?, ?, ?)`,
          [paymentRef, emp?.full_name ?? 'Employee', id, exp.amount, auth.fullName, ts.slice(0, 10), ts],
          false,
        );
      }
    });

    res.json({ expense: db.queryOne('SELECT * FROM expenses WHERE id = ?', [id]) });
  });

  router.get('/payments', (_req, res) => {
    const payments = db.queryAll('SELECT * FROM finance_payments ORDER BY created_at DESC');
    res.json({ payments });
  });

  router.post('/payments', (req, res) => {
    const auth = req.auth!;
    const paymentType = String(req.body?.paymentType ?? 'Vendor Payment').trim();
    const payeeName = String(req.body?.payeeName ?? '').trim();
    const amountUsd = Number(req.body?.amountUsd);
    const paymentRef = String(req.body?.paymentRef ?? '').trim();
    const confirmNow = Boolean(req.body?.confirmNow);

    if (!payeeName || !Number.isFinite(amountUsd) || amountUsd <= 0 || !paymentRef) {
      res.status(400).json({ message: 'Payee, positive amount, and unique payment reference are required.' });
      return;
    }

    const existingRef = db.queryOne('SELECT id FROM finance_payments WHERE payment_ref = ?', [paymentRef]);
    if (existingRef) {
      res.status(409).json({ message: 'Duplicate payment reference blocked.' });
      return;
    }

    const ts = nowIso();
    const status = confirmNow ? 'Completed' : 'Pending Confirmation';
    const ins = db.run(
      `INSERT INTO finance_payments (payment_ref, payment_type, payee_name, amount_usd, status, confirmed_by, payment_date, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [paymentRef, paymentType, payeeName, amountUsd, status, confirmNow ? auth.fullName : '', ts.slice(0, 10), ts],
    );
    res.status(201).json({ payment: db.queryOne('SELECT * FROM finance_payments WHERE id = ?', [ins.lastInsertRowid]) });
  });

  router.get('/budgets', (_req, res) => {
    const departments = db.queryAll(
      `SELECT d.id, d.name, d.code, COALESCE(dd.annual_budget_usd, 0) AS annual_budget_usd, COALESCE(dd.utilized_budget_usd, 0) AS utilized_budget_usd, COALESCE(dd.status, 'Active') AS status
       FROM departments d LEFT JOIN department_details dd ON dd.department_id = d.id ORDER BY d.name ASC`,
    );
    const requests = db.queryAll(
      `SELECT dbr.*, d.name AS department_name, e.full_name AS manager_name
       FROM department_budget_requests dbr JOIN departments d ON d.id = dbr.department_id JOIN employees e ON e.id = dbr.manager_employee_id
       ORDER BY dbr.created_at DESC`,
    );
    res.json({ departments, requests });
  });

  router.put('/budgets/:departmentId', (req, res) => {
    const deptId = Number(req.params.departmentId);
    const annualBudgetUsd = Math.max(0, Number(req.body?.annualBudgetUsd));
    db.run(
      `INSERT INTO department_details (department_id, annual_budget_usd, utilized_budget_usd, status, updated_at)
       VALUES (?, ?, 0, 'Active', ?)
       ON CONFLICT(department_id) DO UPDATE SET annual_budget_usd = excluded.annual_budget_usd, updated_at = excluded.updated_at`,
      [deptId, annualBudgetUsd, nowIso()],
    );
    res.json({ ok: true });
  });

  router.post('/budgets/requests/:id/review', (req, res) => {
    const id = Number(req.params.id);
    const decision = String(req.body?.decision ?? 'Approved');
    const reqRow = db.queryOne<Record<string, any>>('SELECT * FROM department_budget_requests WHERE id = ?', [id]);
    if (!reqRow) {
      res.status(404).json({ message: 'Budget request not found.' });
      return;
    }

    db.transaction(() => {
      db.run('UPDATE department_budget_requests SET status = ? WHERE id = ?', [decision, id], false);
      if (decision === 'Approved') {
        db.run(
          'UPDATE department_details SET annual_budget_usd = annual_budget_usd + ?, updated_at = ? WHERE department_id = ?',
          [reqRow.amount_usd, nowIso(), reqRow.department_id],
          false,
        );
      }
    });
    res.json({ request: db.queryOne('SELECT * FROM department_budget_requests WHERE id = ?', [id]) });
  });

  router.get('/invoices-vendors', (_req, res) => {
    const vendors = db.queryAll('SELECT * FROM finance_vendors ORDER BY name ASC');
    const invoices = db.queryAll('SELECT * FROM finance_invoices ORDER BY issue_date DESC');
    const taxCompliance = db.queryAll('SELECT * FROM finance_tax_compliance ORDER BY due_date ASC');
    res.json({ vendors, invoices, taxCompliance });
  });

  router.post('/vendors', (req, res) => {
    const name = String(req.body?.name ?? '').trim();
    const category = String(req.body?.category ?? 'Operations').trim();
    const contactEmail = String(req.body?.contactEmail ?? '').trim();
    const taxId = String(req.body?.taxId ?? '').trim();
    if (!name || !contactEmail) {
      res.status(400).json({ message: 'Vendor name and contact email are required.' });
      return;
    }
    const code = `VND-${Math.floor(100 + Math.random() * 900)}`;
    const ins = db.run(
      `INSERT INTO finance_vendors (vendor_code, name, category, contact_email, tax_id, status, created_at)
       VALUES (?, ?, ?, ?, ?, 'Active', ?)`,
      [code, name, category, contactEmail, taxId, nowIso()],
    );
    res.status(201).json({ vendor: db.queryOne('SELECT * FROM finance_vendors WHERE id = ?', [ins.lastInsertRowid]) });
  });

  router.post('/invoices', (req, res) => {
    const invoiceType = req.body?.invoiceType === 'Vendor' ? 'Vendor' : 'Customer';
    const partyName = String(req.body?.partyName ?? '').trim();
    const subtotalUsd = Number(req.body?.subtotalUsd);
    const taxUsd = Math.max(0, Number(req.body?.taxUsd ?? 0));
    const dueDate = String(req.body?.dueDate ?? '').trim();

    if (!partyName || !Number.isFinite(subtotalUsd) || subtotalUsd <= 0 || !dueDate) {
      res.status(400).json({ message: 'Party name, positive subtotal, and due date are required.' });
      return;
    }
    const ts = nowIso();
    const invNum = `INV-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const ins = db.run(
      `INSERT INTO finance_invoices (invoice_number, invoice_type, party_name, issue_date, due_date, subtotal_usd, tax_usd, total_usd, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Unpaid', ?)`,
      [invNum, invoiceType, partyName, ts.slice(0, 10), dueDate, subtotalUsd, taxUsd, subtotalUsd + taxUsd, ts],
    );
    res.status(201).json({ invoice: db.queryOne('SELECT * FROM finance_invoices WHERE id = ?', [ins.lastInsertRowid]) });
  });

  router.get('/reports/export', (req, res) => {
    const kind = String(req.query.kind ?? 'Monthly Financial Report');
    const format = String(req.query.format ?? 'csv');
    const payments = db.queryAll<Record<string, any>>('SELECT * FROM finance_payments ORDER BY payment_date DESC');

    if (format === 'html') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="bgg-finance-report.html"');
      res.send(`<!doctype html><html><head><meta charset="utf-8"><title>${kind}</title>
        <style>body{font-family:Arial,sans-serif;margin:32px;color:#14243A}h1{color:#1264D8}table{width:100%;border-collapse:collapse;margin-top:14px}th,td{border:1px solid #DCE3EC;padding:8px;text-align:left}th{background:#F1F4F8}</style></head>
        <body><h1>BRIGHT GRID GLOBAL — ${kind}</h1>
        <p>Generated by Finance: ${req.auth!.fullName}</p>
        <table><tr><th>Ref</th><th>Type</th><th>Payee</th><th>Amount (USD)</th><th>Status</th><th>Date</th></tr>
        ${payments.map((p) => `<tr><td>${p.payment_ref}</td><td>${p.payment_type}</td><td>${p.payee_name}</td><td>$${Number(p.amount_usd).toFixed(2)}</td><td>${p.status}</td><td>${p.payment_date}</td></tr>`).join('')}
        </table></body></html>`);
      return;
    }

    const lines = [
      'Reference,Type,Payee,AmountUSD,Status,Date',
      ...payments.map((p) => `${p.payment_ref},"${p.payment_type}","${p.payee_name}",${p.amount_usd},${p.status},${p.payment_date}`),
    ];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="bgg-finance-report.csv"');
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
