import { Router } from 'express';
import type { AppDatabase } from '../db/database';
import { createAuthMiddleware, writeAuditLog } from '../middleware/auth';
import { nowIso } from '../utils/crypto';

export function createFinanceServicesRoutes(db: AppDatabase): Router {
  const router = Router();
  const { requireEmployee } = createAuthMiddleware(db);

  router.use(requireEmployee);

  // =========================================================
  // PAYROLL & TAX DOCUMENTS (Strictly read-only payroll records)
  // =========================================================

  router.get('/payroll', (req, res) => {
    const empId = req.auth!.employeeId!;
    const payslips = db.queryAll(
      `SELECT * FROM payroll_records WHERE employee_id = ? ORDER BY pay_year DESC, pay_month DESC`,
      [empId],
    );
    const taxDeclarations = db.queryAll(
      `SELECT * FROM tax_declarations WHERE employee_id = ? ORDER BY submitted_at DESC`,
      [empId],
    );
    const queries = db.queryAll(
      `SELECT * FROM payroll_queries WHERE employee_id = ? ORDER BY created_at DESC`,
      [empId],
    );
    res.json({ payslips, taxDeclarations, queries });
  });

  // Employees cannot alter payroll records
  router.put('/payroll/:id', (_req, res) => {
    res.status(403).json({
      message: 'Security Policy: Payroll records are read-only and controlled by Finance.',
    });
  });

  router.get('/payroll/:id/payslip-document', (req, res) => {
    const auth = req.auth!;
    const empId = auth.employeeId!;
    const id = Number(req.params.id);

    const record = db.queryOne<{
      id: number;
      payslip_number: string;
      pay_month: number;
      pay_year: number;
      basic_salary: number;
      hra: number;
      other_allowances: number;
      incentives: number;
      deductions: number;
      tax_deducted: number;
      net_salary: number;
      payment_date: string;
      payment_status: string;
    }>('SELECT * FROM payroll_records WHERE id = ? AND employee_id = ?', [id, empId]);

    if (!record) {
      res.status(404).json({ message: 'Payslip not found for this employee.' });
      return;
    }

    const emp = db.queryOne<{ full_name: string; employee_code: string; designation: string }>(
      'SELECT full_name, employee_code, designation FROM employees WHERE id = ?',
      [empId],
    );

    writeAuditLog(db, {
      userId: auth.userId,
      employeeId: empId,
      action: 'PAYSLIP_DOWNLOADED',
      entityType: 'payroll_record',
      entityId: record.id,
      details: { payslipNumber: record.payslip_number },
      ipAddress: req.ip,
    });

    const html = `<!doctype html>
<html>
<head><meta charset="utf-8"><title>Payslip ${record.payslip_number}</title>
<style>
  body { font-family: Arial, sans-serif; color: #14243A; margin: 36px; }
  .header { border-bottom: 3px solid #1264D8; padding-bottom: 12px; margin-bottom: 20px; }
  h1 { margin: 0; color: #1264D8; font-size: 22px; }
  table { width: 100%; border-collapse: collapse; margin-top: 16px; }
  th, td { border: 1px solid #DCE3EC; padding: 10px 12px; text-align: left; }
  th { background: #F1F4F8; }
  .total { font-weight: bold; background: #EFF6FF; }
</style></head>
<body>
  <div class="header">
    <h1>BRIGHT GRID GLOBAL — OFFICIAL PAYSLIP</h1>
    <p>Payslip #: ${record.payslip_number} | Period: ${record.pay_month}/${record.pay_year} | Status: ${record.payment_status}</p>
  </div>
  <p><strong>Employee:</strong> ${emp?.full_name ?? auth.fullName} (${emp?.employee_code ?? ''}) — ${emp?.designation ?? ''}</p>
  <p><strong>Payment Date:</strong> ${record.payment_date}</p>
  <table>
    <tr><th>Earnings / Deductions</th><th>Amount (USD)</th></tr>
    <tr><td>Basic Salary</td><td>$${Number(record.basic_salary).toFixed(2)}</td></tr>
    <tr><td>House Rent Allowance (HRA)</td><td>$${Number(record.hra).toFixed(2)}</td></tr>
    <tr><td>Other Allowances</td><td>$${Number(record.other_allowances).toFixed(2)}</td></tr>
    <tr><td>Incentives</td><td>$${Number(record.incentives).toFixed(2)}</td></tr>
    <tr><td>Standard Deductions</td><td>-$${Number(record.deductions).toFixed(2)}</td></tr>
    <tr><td>Tax Deducted</td><td>-$${Number(record.tax_deducted).toFixed(2)}</td></tr>
    <tr class="total"><td>Net Salary Paid</td><td>$${Number(record.net_salary).toFixed(2)}</td></tr>
  </table>
</body></html>`;

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${record.payslip_number}.html"`);
    res.send(html);
  });

  router.post('/payroll/tax-declarations', (req, res) => {
    const auth = req.auth!;
    const empId = auth.employeeId!;
    const financialYear = String(req.body?.financialYear ?? '').trim();
    const regime = String(req.body?.regime ?? 'Standard Itemized').trim();
    const section80c = Math.max(0, Number(req.body?.section80cAmount ?? 0));
    const section80d = Math.max(0, Number(req.body?.section80dAmount ?? 0));
    const hraClaimed = Math.max(0, Number(req.body?.hraClaimed ?? 0));
    const otherExemptions = Math.max(0, Number(req.body?.otherExemptions ?? 0));
    const proofFileName = String(req.body?.proofFileName ?? '').trim();

    if (!financialYear) {
      res.status(400).json({ message: 'Financial year is required.' });
      return;
    }

    const result = db.run(
      `INSERT INTO tax_declarations (
        employee_id, financial_year, regime, section_80c_amount, section_80d_amount,
        hra_claimed, other_exemptions, proof_file_name, status, submitted_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Submitted for Finance Review', ?)`,
      [empId, financialYear, regime, section80c, section80d, hraClaimed, otherExemptions, proofFileName, nowIso()],
    );

    writeAuditLog(db, {
      userId: auth.userId,
      employeeId: empId,
      action: 'TAX_DECLARATION_SUBMITTED',
      entityType: 'tax_declaration',
      entityId: result.lastInsertRowid,
      details: { financialYear, regime },
      ipAddress: req.ip,
    });

    res.status(201).json({
      declaration: db.queryOne('SELECT * FROM tax_declarations WHERE id = ?', [result.lastInsertRowid]),
    });
  });

  router.post('/payroll/queries', (req, res) => {
    const empId = req.auth!.employeeId!;
    const payMonth = String(req.body?.payMonth ?? '').trim();
    const subject = String(req.body?.subject ?? '').trim();
    const description = String(req.body?.description ?? '').trim();

    if (!payMonth || !subject || !description) {
      res.status(400).json({ message: 'Pay period, subject, and query description are required.' });
      return;
    }

    const result = db.run(
      `INSERT INTO payroll_queries (employee_id, pay_month, subject, description, status, created_at)
       VALUES (?, ?, ?, ?, 'Open', ?)`,
      [empId, payMonth, subject, description, nowIso()],
    );

    res.status(201).json({
      query: db.queryOne('SELECT * FROM payroll_queries WHERE id = ?', [result.lastInsertRowid]),
    });
  });

  // =========================================================
  // EXPENSES & REIMBURSEMENTS
  // =========================================================

  router.get('/expenses', (req, res) => {
    const empId = req.auth!.employeeId!;
    const expenses = db.queryAll(
      `SELECT ex.*, p.name AS project_name
       FROM expenses ex
       LEFT JOIN projects p ON p.id = ex.project_id
       WHERE ex.employee_id = ?
       ORDER BY ex.created_at DESC`,
      [empId],
    );
    res.json({ expenses });
  });

  router.post('/expenses', (req, res) => {
    const auth = req.auth!;
    const empId = auth.employeeId!;
    const expenseDate = String(req.body?.expenseDate ?? '').trim();
    const category = String(req.body?.category ?? '').trim();
    const amount = Number(req.body?.amount);
    const description = String(req.body?.description ?? '').trim();
    const projectId = req.body?.projectId ? Number(req.body.projectId) : null;
    const receiptName = String(req.body?.receiptName ?? '').trim();
    const paymentMethod = String(req.body?.paymentMethod ?? 'Personal Card Reimbursement').trim();
    const asDraft = Boolean(req.body?.asDraft);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(expenseDate) || !category || !Number.isFinite(amount) || amount <= 0 || !description) {
      res.status(400).json({ message: 'Valid expense date, category, positive amount, and description are required.' });
      return;
    }

    const ts = nowIso();
    const status = asDraft ? 'Draft' : 'Submitted';
    const result = db.run(
      `INSERT INTO expenses (
        employee_id, project_id, expense_date, category, amount, currency, description,
        receipt_name, payment_method, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'USD', ?, ?, ?, ?, ?, ?)`,
      [empId, projectId, expenseDate, category, amount, description, receiptName, paymentMethod, status, ts, ts],
    );

    writeAuditLog(db, {
      userId: auth.userId,
      employeeId: empId,
      action: asDraft ? 'EXPENSE_DRAFT_SAVED' : 'EXPENSE_SUBMITTED',
      entityType: 'expense',
      entityId: result.lastInsertRowid,
      details: { category, amount, status },
      ipAddress: req.ip,
    });

    res.status(201).json({
      expense: db.queryOne('SELECT * FROM expenses WHERE id = ?', [result.lastInsertRowid]),
    });
  });

  router.put('/expenses/:id', (req, res) => {
    const empId = req.auth!.employeeId!;
    const expenseId = Number(req.params.id);
    const existing = db.queryOne<{ id: number; status: string }>(
      'SELECT id, status FROM expenses WHERE id = ? AND employee_id = ?',
      [expenseId, empId],
    );

    if (!existing) {
      res.status(404).json({ message: 'Expense claim not found.' });
      return;
    }
    if (existing.status !== 'Draft') {
      res.status(400).json({ message: 'Only Draft expense claims can be edited.' });
      return;
    }

    const amount = Number(req.body?.amount);
    const description = String(req.body?.description ?? '').trim();
    const category = String(req.body?.category ?? '').trim();
    const submitNow = Boolean(req.body?.submitNow);

    if (!category || !description || !Number.isFinite(amount) || amount <= 0) {
      res.status(400).json({ message: 'Valid category, positive amount, and description are required.' });
      return;
    }

    db.run(
      `UPDATE expenses SET category = ?, amount = ?, description = ?, status = ?, updated_at = ?
       WHERE id = ? AND employee_id = ?`,
      [category, amount, description, submitNow ? 'Submitted' : 'Draft', nowIso(), expenseId, empId],
    );

    res.json({ expense: db.queryOne('SELECT * FROM expenses WHERE id = ?', [expenseId]) });
  });

  router.get('/expenses/export', (req, res) => {
    const empId = req.auth!.employeeId!;
    const rows = db.queryAll<{
      expense_date: string;
      category: string;
      amount: number;
      currency: string;
      status: string;
      description: string;
    }>('SELECT * FROM expenses WHERE employee_id = ? ORDER BY expense_date DESC', [empId]);

    const header = 'Date,Category,Amount,Currency,Status,Description';
    const lines = rows.map((r) =>
      [
        r.expense_date,
        `"${r.category}"`,
        r.amount,
        r.currency,
        r.status,
        `"${String(r.description).replace(/"/g, '""')}"`,
      ].join(','),
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="bright-grid-expenses.csv"');
    res.send([header, ...lines].join('\n'));
  });

  // =========================================================
  // BUSINESS TRAVEL MANAGEMENT
  // =========================================================

  router.get('/travel', (req, res) => {
    const empId = req.auth!.employeeId!;
    const requests = db.queryAll(
      `SELECT tr.*, p.name AS project_name
       FROM travel_requests tr
       LEFT JOIN projects p ON p.id = tr.project_id
       WHERE tr.employee_id = ?
       ORDER BY tr.created_at DESC`,
      [empId],
    );
    res.json({ requests });
  });

  router.post('/travel', (req, res) => {
    const auth = req.auth!;
    const empId = auth.employeeId!;
    const purpose = String(req.body?.purpose ?? '').trim();
    const destination = String(req.body?.destination ?? '').trim();
    const departureDate = String(req.body?.departureDate ?? '').trim();
    const returnDate = String(req.body?.returnDate ?? '').trim();
    const estimatedBudget = Number(req.body?.estimatedBudget);
    const projectId = req.body?.projectId ? Number(req.body.projectId) : null;
    const travelPreference = String(req.body?.travelPreference ?? '').trim();
    const accommodationRequest = String(req.body?.accommodationRequest ?? '').trim();
    const supportingDocName = String(req.body?.supportingDocName ?? '').trim();

    if (!purpose || !destination || !departureDate || !returnDate || !Number.isFinite(estimatedBudget) || estimatedBudget <= 0) {
      res.status(400).json({ message: 'Purpose, destination, dates, and positive estimated budget are required.' });
      return;
    }
    if (returnDate < departureDate) {
      res.status(400).json({ message: 'Return date cannot be before departure date.' });
      return;
    }

    // Bookings remain strictly unconfirmed (booking_confirmed = 0) until authorized travel desk confirms
    const result = db.run(
      `INSERT INTO travel_requests (
        employee_id, project_id, purpose, destination, departure_date, return_date,
        estimated_budget, travel_preference, accommodation_request, supporting_doc_name,
        status, approval_status, itinerary_notes, booking_confirmed, settlement_status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Submitted', 'Pending Manager & Travel Desk Approval', 'Pending booking authorization (not yet confirmed).', 0, 'Not Started', ?)`,
      [
        empId,
        projectId,
        purpose,
        destination,
        departureDate,
        returnDate,
        estimatedBudget,
        travelPreference,
        accommodationRequest,
        supportingDocName,
        nowIso(),
      ],
    );

    writeAuditLog(db, {
      userId: auth.userId,
      employeeId: empId,
      action: 'TRAVEL_REQUEST_SUBMITTED',
      entityType: 'travel_request',
      entityId: result.lastInsertRowid,
      details: { destination, estimatedBudget },
      ipAddress: req.ip,
    });

    res.status(201).json({
      request: db.queryOne('SELECT * FROM travel_requests WHERE id = ?', [result.lastInsertRowid]),
    });
  });

  return router;
}
