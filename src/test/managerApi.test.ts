// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { AppDatabase } from '../../server/db/database';
import { seedDatabaseIfEmpty } from '../../server/db/seed';
import { seedTeamLeaderDataIfMissing } from '../../server/db/seedTeamLeader';
import { seedManagerDataIfMissing } from '../../server/db/seedManager';
import { createExpressApp } from '../../server/app';

describe('Bright Grid Global Manager Backend RBAC, Department Isolation & Workflows', () => {
  let db: AppDatabase;
  let app: Express;

  beforeAll(async () => {
    db = await AppDatabase.open(null);
    seedDatabaseIfEmpty(db);
    seedTeamLeaderDataIfMissing(db);
    seedManagerDataIfMissing(db);
    app = createExpressApp(db);
  });

  afterAll(() => {
    db.close();
  });

  it('enforces Manager RBAC and blocks non-manager roles and cross-portal access', async () => {
    expect((await request(app).get('/api/manager/overview')).status).toBe(401);

    const empAgent = request.agent(app);
    await empAgent.post('/api/auth/login').send({
      email: 'alex.morgan@brightgridglobal.com',
      password: 'Employee@2026',
      requestedRole: 'employee',
    });
    expect((await empAgent.get('/api/manager/overview')).status).toBe(403);

    const tlAgent = request.agent(app);
    await tlAgent.post('/api/auth/login').send({
      email: 'sarah.jenkins@brightgridglobal.com',
      password: 'TeamLeader@2026',
      requestedRole: 'team_leader',
    });
    expect((await tlAgent.get('/api/manager/overview')).status).toBe(403);

    const mgrAgent = request.agent(app);
    const mgrLogin = await mgrAgent.post('/api/auth/login').send({
      email: 'robert.miller@brightgridglobal.com',
      password: 'Manager@2026',
      requestedRole: 'manager',
    });
    expect(mgrLogin.status).toBe(200);
    expect(mgrLogin.body.user.assignedRole).toBe('manager');

    // Manager cannot access Employee private portal or Team Leader portal
    expect((await mgrAgent.get('/api/employee/payroll')).status).toBe(403);
    expect((await mgrAgent.get('/api/team-leader/overview')).status).toBe(403);
  });

  it('enforces strict department-level isolation and restricted HR/payroll/account blocks', async () => {
    const mgrAgent = request.agent(app);
    await mgrAgent.post('/api/auth/login').send({
      email: 'robert.miller@brightgridglobal.com',
      password: 'Manager@2026',
      requestedRole: 'manager',
    });

    // Robert Miller manages ONLY ENG department -> sees Alex Morgan & Sarah Jenkins, NEVER Priya Nair (PDO) or David Chen (FIN)
    const empRes = await mgrAgent.get('/api/manager/employees');
    expect(empRes.status).toBe(200);
    const codes = (empRes.body.employees as Array<{ employee_code: string }>).map((e) => e.employee_code);
    expect(codes).toContain('BGG-EMP-1042');
    expect(codes).toContain('BGG-TL-0301');
    expect(codes).not.toContain('BGG-EMP-1088');
    expect(codes).not.toContain('BGG-MGR-0205');

    // Drill-down on Priya Nair (PDO) blocked with 403
    const priya = db.queryOne<{ id: number }>("SELECT id FROM employees WHERE employee_code = 'BGG-EMP-1088'")!;
    expect((await mgrAgent.get(`/api/manager/employees/${priya.id}`)).status).toBe(403);

    // Feedback on Elena Rostova (PDO Team Leader) blocked with 403
    const elena = db.queryOne<{ id: number }>("SELECT id FROM employees WHERE employee_code = 'BGG-TL-0399'")!;
    expect(
      (await mgrAgent.post(`/api/manager/team-leaders/${elena.id}/feedback`).send({
        feedbackType: 'Feedback',
        title: 'Unauthorized',
        content: 'Blocked',
      })).status,
    ).toBe(403);

    // Restricted blocks: payroll, account creation, role edit, direct attendance edit
    expect((await mgrAgent.get('/api/manager/payroll')).status).toBe(403);
    expect((await mgrAgent.put('/api/manager/payroll/1').send({ net_salary: 99999 })).status).toBe(403);
    expect((await mgrAgent.post('/api/manager/accounts').send({ role: 'ceo' })).status).toBe(403);
    expect((await mgrAgent.put('/api/manager/profile').send({ role: 'ceo' })).status).toBe(403);
    expect((await mgrAgent.put('/api/manager/attendance/1').send({ reported_login_time: '08:00' })).status).toBe(403);
  });

  it('supports project creation, task activity logging, leave/attendance reviews, CEO escalation, and budget requests', async () => {
    const mgrAgent = request.agent(app);
    await mgrAgent.post('/api/auth/login').send({
      email: 'robert.miller@brightgridglobal.com',
      password: 'Manager@2026',
      requestedRole: 'manager',
    });

    const alex = db.queryOne<{ id: number }>("SELECT id FROM employees WHERE employee_code = 'BGG-EMP-1042'")!;

    const prjRes = await mgrAgent.post('/api/manager/projects').send({
      name: 'ENG Zero-Trust Gateway Phase 3',
      description: 'Department-wide auth hardening.',
      startDate: '2026-12-13',
      endDate: '2027-03-01',
      priority: 'Critical',
      status: 'In Progress',
      milestoneTitle: 'Audit Sign-off',
    });
    expect(prjRes.status).toBe(201);

    const taskRes = await mgrAgent.post('/api/manager/tasks').send({
      title: 'Verify Manager Audit Pipeline',
      description: 'Check task activity logs.',
      employeeId: alex.id,
      priority: 'High',
      dueDate: '2026-12-25',
      deliverables: 'Audit Report',
    });
    expect(taskRes.status).toBe(201);

    const tasksList = await mgrAgent.get('/api/manager/tasks');
    expect((tasksList.body.activity as Array<{ task_id: number }>).some((a) => a.task_id === taskRes.body.task.id)).toBe(true);

    // Budget request
    const budRes = await mgrAgent.post('/api/manager/budget/requests').send({
      requestType: 'Budget Allocation',
      title: 'Q2 Cloud GPU Reserve',
      amountUsd: 25000,
      justification: 'Required for AI Workforce Analytics training jobs.',
    });
    expect(budRes.status).toBe(201);

    // Escalate department issue to CEO
    const issRes = await mgrAgent.post('/api/manager/issues').send({
      title: 'Vendor API SLA Breach',
      description: 'Third-party SSO latency spike.',
      priority: 'Critical',
      targetResolutionDate: '2026-12-20',
      ownerEmployeeId: alex.id,
    });
    expect(issRes.status).toBe(201);

    const escRes = await mgrAgent.post(`/api/manager/issues/${issRes.body.issue.id}/escalate`).send({
      details: 'Requires executive vendor escalation.',
    });
    expect(escRes.status).toBe(201);
    expect(escRes.body.escalation.target_authority).toBe('CEO');
  });
});
