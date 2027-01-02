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
import { seedPdoDataIfMissing } from '../../server/db/seedPdo';
import { seedCeoDataIfMissing } from '../../server/db/seedCeo';
import { createExpressApp } from '../../server/app';

describe('Bright Grid Global CEO Dashboard RBAC & Executive Oversight', () => {
  let db: AppDatabase;
  let app: Express;

  beforeAll(async () => {
    db = await AppDatabase.open(null);
    seedDatabaseIfEmpty(db);
    seedTeamLeaderDataIfMissing(db);
    seedManagerDataIfMissing(db);
    seedHrDataIfMissing(db);
    seedFinanceDataIfMissing(db);
    seedPdoDataIfMissing(db);
    seedCeoDataIfMissing(db);
    app = createExpressApp(db);
  });

  afterAll(() => {
    db.close();
  });

  it('blocks non-CEO roles from CEO APIs and blocks CEO from executing Finance payments directly', async () => {
    expect((await request(app).get('/api/ceo/overview')).status).toBe(401);

    const mgrAgent = request.agent(app);
    await mgrAgent.post('/api/auth/login').send({
      email: 'robert.miller@brightgridglobal.com',
      password: 'Manager@2026',
      requestedRole: 'manager',
    });
    expect((await mgrAgent.get('/api/ceo/overview')).status).toBe(403);

    const ceoAgent = request.agent(app);
    const login = await ceoAgent.post('/api/auth/login').send({
      email: 'ceo@brightgridglobal.com',
      password: 'Executive@2026',
      requestedRole: 'ceo',
    });
    expect(login.status).toBe(200);
    expect(login.body.user.assignedRole).toBe('ceo');

    // Separation of duties: Finance executes payments
    expect((await ceoAgent.post('/api/ceo/finance/execute-payment')).status).toBe(403);
  });

  it('approves project proposal into live project, enforces confidential workforce privacy, and creates/updates strategic OKRs', async () => {
    const ceoAgent = request.agent(app);
    await ceoAgent.post('/api/auth/login').send({
      email: 'ceo@brightgridglobal.com',
      password: 'Executive@2026',
      requestedRole: 'ceo',
    });

    const wfRes = await ceoAgent.get('/api/ceo/workforce');
    expect(wfRes.status).toBe(200);
    expect(wfRes.body.employees.length).toBeGreaterThan(0);
    expect(wfRes.body.employees[0].personal_email).toBeUndefined();
    expect(wfRes.body.employees[0].phone_number).toBeUndefined();

    const appRes = await ceoAgent.get('/api/ceo/approvals');
    expect(appRes.status).toBe(200);
    const pendingProp = appRes.body.proposals.find((p: { status: string }) => p.status === 'Submitted for Approval');
    expect(pendingProp).toBeTruthy();

    const approveRes = await ceoAgent.post(`/api/ceo/approvals/proposal/${pendingProp.id}`).send({
      decision: 'Approved',
      rationale: 'Aligned with Q4 telemetry roadmap.',
    });
    expect(approveRes.status).toBe(200);

    const projectsAfter = await ceoAgent.get('/api/ceo/projects');
    expect(projectsAfter.body.projects.some((p: { name: string }) => p.name === pendingProp.title)).toBe(true);

    const goalRes = await ceoAgent.post('/api/ceo/goals').send({
      title: 'Achieve ISO-27001 Enterprise Certification',
      pillar: 'Security & Trust',
      ownerName: 'Marcus Vance',
      targetValue: 100,
      currentValue: 40,
      unit: '%',
      targetQuarter: 'Q2 2027',
    });
    expect(goalRes.status).toBe(201);

    const patchGoal = await ceoAgent
      .patch(`/api/ceo/goals/${goalRes.body.goal.id}`)
      .send({ currentValue: 90, status: 'On Track' });
    expect(patchGoal.status).toBe(200);
    expect(patchGoal.body.goal.current_value).toBe(90);
  });

  it('supports global enterprise search, department creation, strategic projects, meetings, risks, and reports', async () => {
    const ceoAgent = request.agent(app);
    await ceoAgent.post('/api/auth/login').send({
      email: 'ceo@brightgridglobal.com',
      password: 'Executive@2026',
      requestedRole: 'ceo',
    });

    const searchRes = await ceoAgent.get('/api/ceo/search?q=Engineering');
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.results.length).toBeGreaterThan(0);

    const empOnlySearch = await ceoAgent.get('/api/ceo/search?q=Alex&category=employees');
    expect(empOnlySearch.status).toBe(200);
    expect(empOnlySearch.body.results.every((r: { kind: string }) => r.kind === 'Employee')).toBe(true);

    const deptRes = await ceoAgent.post('/api/ceo/departments').send({
      code: 'RND',
      name: 'Applied AI Research',
      mission: 'Advance foundational enterprise AI models.',
      annualBudgetUsd: 350000,
    });
    expect(deptRes.status).toBe(201);

    const projRes = await ceoAgent.post('/api/ceo/projects').send({
      name: 'Next-Gen Enterprise Grid v4',
      description: 'Global high-availability orchestration',
      departmentId: deptRes.body.department.id,
      managerName: 'Claire Bennett',
      startDate: '2027-01-10',
      endDate: '2027-09-30',
    });
    expect(projRes.status).toBe(201);

    const mtgRes = await ceoAgent.post('/api/ceo/meetings').send({
      title: 'Q1 Executive Steering Committee',
      meetingDate: '2027-01-20',
      startTime: '09:30',
      endTime: '10:30',
      location: 'Boardroom A',
      agenda: 'Review OKRs and capital allocation.',
    });
    expect(mtgRes.status).toBe(201);

    const reportRes = await ceoAgent.get('/api/ceo/reports/export?kind=Executive+Board+Summary&format=csv');
    expect(reportRes.status).toBe(200);
    expect(reportRes.text).toContain('Applied AI Research');

    const profRes = await ceoAgent.get('/api/ceo/profile');
    expect(profRes.status).toBe(200);
    expect(profRes.body.profile.employee_code).toBe('BGG-EXEC-0001');
  });

  it('provides CEO Leave Management, Task Management, and Accounts endpoints while enforcing CEO RBAC', async () => {
    const mgrAgent = request.agent(app);
    await mgrAgent.post('/api/auth/login').send({
      email: 'robert.miller@brightgridglobal.com',
      password: 'Manager@2026',
      requestedRole: 'manager',
    });
    expect((await mgrAgent.get('/api/ceo/leaves')).status).toBe(403);
    expect((await mgrAgent.get('/api/ceo/tasks')).status).toBe(403);
    expect((await mgrAgent.get('/api/ceo/accounts')).status).toBe(403);

    const ceoAgent = request.agent(app);
    await ceoAgent.post('/api/auth/login').send({
      email: 'ceo@brightgridglobal.com',
      password: 'Executive@2026',
      requestedRole: 'ceo',
    });

    const leavesRes = await ceoAgent.get('/api/ceo/leaves');
    expect(leavesRes.status).toBe(200);
    expect(leavesRes.body.stats).toBeTruthy();
    const pendingLeave = leavesRes.body.requests.find((r: { status: string }) => r.status === 'Pending');
    if (pendingLeave) {
      const reviewRes = await ceoAgent.post(`/api/ceo/leaves/${pendingLeave.id}/review`).send({
        decision: 'Approved',
        comments: 'Approved by CEO oversight',
      });
      expect(reviewRes.status).toBe(200);
      expect(reviewRes.body.application.status).toBe('Approved');
    }

    const tasksRes = await ceoAgent.get('/api/ceo/tasks');
    expect(tasksRes.status).toBe(200);
    expect(tasksRes.body.tasks.length).toBeGreaterThan(0);
    expect(tasksRes.body.stats.total).toBeGreaterThan(0);
    expect(tasksRes.body.tasks[0].employee_name).toBeTruthy();
    expect(tasksRes.body.tasks[0].team_leader_name).toBeTruthy();

    const accountsRes = await ceoAgent.get('/api/ceo/accounts?range=all');
    expect(accountsRes.status).toBe(200);
    expect(typeof accountsRes.body.summary.totalIncome).toBe('number');
    expect(typeof accountsRes.body.summary.totalExpenses).toBe('number');
    expect(typeof accountsRes.body.summary.currentBalance).toBe('number');
    expect(Array.isArray(accountsRes.body.transactions)).toBe(true);
  });
});
