// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { AppDatabase } from '../../server/db/database';
import { seedDatabaseIfEmpty } from '../../server/db/seed';
import { seedTeamLeaderDataIfMissing } from '../../server/db/seedTeamLeader';
import { seedManagerDataIfMissing } from '../../server/db/seedManager';
import { seedHrDataIfMissing } from '../../server/db/seedHr';
import { seedFinanceDataIfMissing } from '../../server/db/seedFinance';
import { createExpressApp } from '../../server/app';

describe('Bright Grid Global Finance Dashboard RBAC & Workflows', () => {
  let db: AppDatabase;
  let app: Express;

  beforeAll(async () => {
    db = await AppDatabase.open(null);
    seedDatabaseIfEmpty(db);
    seedTeamLeaderDataIfMissing(db);
    seedManagerDataIfMissing(db);
    seedHrDataIfMissing(db);
    seedFinanceDataIfMissing(db);
    app = createExpressApp(db);
  });

  afterAll(() => {
    db.close();
  });

  it('blocks unauthenticated and non-Finance roles from Finance endpoints', async () => {
    expect((await request(app).get('/api/finance/overview')).status).toBe(401);

    const hrAgent = request.agent(app);
    await hrAgent.post('/api/auth/login').send({
      email: 'hr@brightgridglobal.com',
      password: 'Manager@2026',
      requestedRole: 'hr',
    });
    expect((await hrAgent.get('/api/finance/overview')).status).toBe(403);
    expect((await hrAgent.post('/api/finance/payments').send({ payeeName: 'Test', amountUsd: 10, paymentRef: 'X1' })).status).toBe(403);
  });

  it('enforces sequential payroll workflow, blocks duplicates, and generates payslips + payment batch on Paid', async () => {
    const finAgent = request.agent(app);
    const login = await finAgent.post('/api/auth/login').send({
      email: 'finance@brightgridglobal.com',
      password: 'Finance@2026',
      requestedRole: 'finance',
    });
    expect(login.status).toBe(200);
    expect(login.body.user.assignedRole).toBe('finance');

    // Create payroll cycle for December 2027
    const createCycle = await finAgent.post('/api/finance/payroll/cycles').send({ payMonth: 12, payYear: 2027 });
    expect(createCycle.status).toBe(201);
    const cycleId = createCycle.body.cycle.id;
    expect(createCycle.body.cycle.status).toBe('Calculated');

    // Prevent duplicate cycle for same month/year
    const dupCycle = await finAgent.post('/api/finance/payroll/cycles').send({ payMonth: 12, payYear: 2027 });
    expect(dupCycle.status).toBe(409);

    // Block skipping stages directly to Paid
    const skipPaid = await finAgent
      .patch(`/api/finance/payroll/cycles/${cycleId}/advance`)
      .send({ nextStatus: 'Paid', paymentReference: 'ACH-SKIP' });
    expect(skipPaid.status).toBe(400);

    // Advance sequentially: Calculated -> Under Review -> Approved -> Payment Processing -> Paid
    expect(
      (await finAgent.patch(`/api/finance/payroll/cycles/${cycleId}/advance`).send({ nextStatus: 'Under Review' })).status,
    ).toBe(200);
    expect(
      (await finAgent.patch(`/api/finance/payroll/cycles/${cycleId}/advance`).send({ nextStatus: 'Approved' })).status,
    ).toBe(200);
    expect(
      (await finAgent.patch(`/api/finance/payroll/cycles/${cycleId}/advance`).send({ nextStatus: 'Payment Processing' })).status,
    ).toBe(200);

    // Missing paymentReference blocked when marking Paid
    expect(
      (await finAgent.patch(`/api/finance/payroll/cycles/${cycleId}/advance`).send({ nextStatus: 'Paid' })).status,
    ).toBe(400);

    const markPaid = await finAgent
      .patch(`/api/finance/payroll/cycles/${cycleId}/advance`)
      .send({ nextStatus: 'Paid', paymentReference: 'ACH-BATCH-2027-12' });
    expect(markPaid.status).toBe(200);
    expect(markPaid.body.cycle.status).toBe('Paid');

    const payrollRes = await finAgent.get('/api/finance/payroll');
    expect(payrollRes.body.records.some((r: { payslip_number: string }) => r.payslip_number.startsWith('BGG-PAY-202712-'))).toBe(true);
  });

  it('prevents duplicate expense payments, updates department budget on approval, and supports vendors & invoices', async () => {
    const finAgent = request.agent(app);
    await finAgent.post('/api/auth/login').send({
      email: 'finance@brightgridglobal.com',
      password: 'Finance@2026',
      requestedRole: 'finance',
    });

    const expRes = await finAgent.get('/api/finance/expenses');
    const unpaidExp = expRes.body.expenses.find((e: { status: string }) => e.status !== 'Paid');
    expect(unpaidExp).toBeTruthy();

    // Mark expense Paid with verified reference
    const payExp = await finAgent
      .post(`/api/finance/expenses/${unpaidExp.id}/review`)
      .send({ decision: 'Paid', paymentRef: 'EXP-WIRE-9910' });
    expect(payExp.status).toBe(200);
    expect(payExp.body.expense.status).toBe('Paid');

    // Second attempt to pay same expense is blocked with 409
    const dupExpPay = await finAgent
      .post(`/api/finance/expenses/${unpaidExp.id}/review`)
      .send({ decision: 'Paid', paymentRef: 'EXP-WIRE-9911' });
    expect(dupExpPay.status).toBe(409);

    // Approve pending budget request and verify department_details budget increased
    const budgetsBefore = await finAgent.get('/api/finance/budgets');
    const pendingReq = budgetsBefore.body.requests.find((r: { status: string }) => r.status.startsWith('Pending'));
    expect(pendingReq).toBeTruthy();
    const deptBefore = budgetsBefore.body.departments.find((d: { id: number }) => d.id === pendingReq.department_id);

    const approveBudget = await finAgent
      .post(`/api/finance/budgets/requests/${pendingReq.id}/review`)
      .send({ decision: 'Approved' });
    expect(approveBudget.status).toBe(200);

    const budgetsAfter = await finAgent.get('/api/finance/budgets');
    const deptAfter = budgetsAfter.body.departments.find((d: { id: number }) => d.id === pendingReq.department_id);
    expect(Number(deptAfter.annual_budget_usd)).toBe(
      Number(deptBefore.annual_budget_usd) + Number(pendingReq.amount_usd),
    );

    // Create Vendor and Invoice
    const vndRes = await finAgent.post('/api/finance/vendors').send({
      name: 'ShieldSec Audits LLC',
      category: 'Operations',
      contactEmail: 'ar@shieldsec.example.com',
      taxId: 'US-TIN-4410',
    });
    expect(vndRes.status).toBe(201);

    const invRes = await finAgent.post('/api/finance/invoices').send({
      invoiceType: 'Vendor',
      partyName: 'ShieldSec Audits LLC',
      subtotalUsd: 4200,
      taxUsd: 336,
      dueDate: '2027-02-15',
    });
    expect(invRes.status).toBe(201);
    expect(invRes.body.invoice.total_usd).toBe(4536);
  });
});
