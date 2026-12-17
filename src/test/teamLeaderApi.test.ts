// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { AppDatabase } from '../../server/db/database';
import { seedDatabaseIfEmpty } from '../../server/db/seed';
import { seedTeamLeaderDataIfMissing } from '../../server/db/seedTeamLeader';
import { createExpressApp } from '../../server/app';

describe('Bright Grid Global Team Leader Backend RBAC, Isolation & Workflows', () => {
  let db: AppDatabase;
  let app: Express;

  beforeAll(async () => {
    db = await AppDatabase.open(null);
    seedDatabaseIfEmpty(db);
    seedTeamLeaderDataIfMissing(db);
    app = createExpressApp(db);
  });

  afterAll(() => {
    db.close();
  });

  it('enforces Team Leader RBAC and cross-portal isolation', async () => {
    // Unauthenticated rejected
    expect((await request(app).get('/api/team-leader/overview')).status).toBe(401);

    // Employee cannot access Team Leader endpoints
    const empAgent = request.agent(app);
    await empAgent.post('/api/auth/login').send({
      email: 'alex.morgan@brightgridglobal.com',
      password: 'Employee@2026',
      requestedRole: 'employee',
    });
    expect((await empAgent.get('/api/team-leader/overview')).status).toBe(403);

    // Team Leader cannot access Employee private endpoints (e.g. payroll)
    const tlAgent = request.agent(app);
    const tlLogin = await tlAgent.post('/api/auth/login').send({
      email: 'sarah.jenkins@brightgridglobal.com',
      password: 'TeamLeader@2026',
      requestedRole: 'team_leader',
    });
    expect(tlLogin.status).toBe(200);
    expect(tlLogin.body.user.assignedRole).toBe('team_leader');
    expect((await tlAgent.get('/api/employee/payroll')).status).toBe(403);
  });

  it('enforces team-level isolation and restricted HR/payroll/attendance-edit blocks', async () => {
    const tlAgent = request.agent(app);
    await tlAgent.post('/api/auth/login').send({
      email: 'sarah.jenkins@brightgridglobal.com',
      password: 'TeamLeader@2026',
      requestedRole: 'team_leader',
    });

    // Team directory includes Alex Morgan, NEVER Priya Nair (belongs to Elena's PDO team)
    const teamRes = await tlAgent.get('/api/team-leader/team');
    expect(teamRes.status).toBe(200);
    const memberCodes = (teamRes.body.members as Array<{ employee_code: string }>).map(
      (m) => m.employee_code,
    );
    expect(memberCodes).toContain('BGG-EMP-1042');
    expect(memberCodes).not.toContain('BGG-EMP-1088');

    // Drill-down on Priya Nair (id=2) blocked with 403
    const priyaRow = db.queryOne<{ id: number }>("SELECT id FROM employees WHERE employee_code = 'BGG-EMP-1088'")!;
    expect((await tlAgent.get(`/api/team-leader/team/members/${priyaRow.id}`)).status).toBe(403);

    // Cannot assign task to Priya Nair
    const assignOutside = await tlAgent.post('/api/team-leader/tasks').send({
      title: 'Unauthorized Cross-Team Task',
      description: 'Should be blocked',
      employeeId: priyaRow.id,
      dueDate: '2026-12-30',
      priority: 'High',
      deliverables: 'None',
    });
    expect(assignOutside.status).toBe(403);

    // Cannot directly edit attendance, payroll, designation, or bypass un-delegated correction approval
    expect((await tlAgent.put('/api/team-leader/attendance/1').send({ reported_login_time: '08:00' })).status).toBe(403);
    expect((await tlAgent.put('/api/team-leader/payroll/1').send({ net_salary: 99999 })).status).toBe(403);
    expect((await tlAgent.put('/api/team-leader/employees/1/designation').send({ designation: 'VP' })).status).toBe(403);
    expect((await tlAgent.post('/api/team-leader/attendance/corrections/1/review').send({ decision: 'Approved' })).status).toBe(403);
    expect((await tlAgent.post('/api/team-leader/leaves/1/review').send({ action: 'Approved' })).status).toBe(403);
  });

  it('supports end-to-end task assignment -> employee submission -> Team Leader review workflow', async () => {
    const tlAgent = request.agent(app);
    await tlAgent.post('/api/auth/login').send({
      email: 'sarah.jenkins@brightgridglobal.com',
      password: 'TeamLeader@2026',
      requestedRole: 'team_leader',
    });

    const empAgent = request.agent(app);
    await empAgent.post('/api/auth/login').send({
      email: 'alex.morgan@brightgridglobal.com',
      password: 'Employee@2026',
      requestedRole: 'employee',
    });

    const alexRow = db.queryOne<{ id: number }>("SELECT id FROM employees WHERE employee_code = 'BGG-EMP-1042'")!;

    // TL assigns a new task to Alex
    const createRes = await tlAgent.post('/api/team-leader/tasks').send({
      title: 'Implement Team Telemetry Cache Guard',
      description: 'Add strict cache-control headers on analytics endpoints.',
      employeeId: alexRow.id,
      dueDate: '2026-12-28',
      priority: 'High',
      expectedDurationHours: 6,
      deliverables: 'Middleware + tests',
      instructions: 'Coordinate with Security Squad checklist.',
    });
    expect(createRes.status).toBe(201);
    const createdTaskId = createRes.body.task.id;

    // TL cannot mark unsubmitted task Completed directly
    const prematureApprove = await tlAgent
      .post(`/api/team-leader/tasks/${createdTaskId}/review`)
      .send({ decision: 'Approved', comments: 'Skip submission' });
    expect(prematureApprove.status).toBe(400);

    // Employee sees task and submits it for review
    const empTasks = await empAgent.get('/api/employee/tasks');
    expect((empTasks.body.tasks as Array<{ id: number }>).some((t) => t.id === createdTaskId)).toBe(true);

    const empSubmit = await empAgent
      .patch(`/api/employee/tasks/${createdTaskId}`)
      .send({ action: 'submit_review', note: 'Middleware & unit tests attached.' });
    expect(empSubmit.status).toBe(200);
    expect(empSubmit.body.task.status).toBe('Submitted');

    // TL approves submitted work -> Completed
    const tlApprove = await tlAgent
      .post(`/api/team-leader/tasks/${createdTaskId}/review`)
      .send({ decision: 'Approved', comments: 'Clean implementation and test coverage.' });
    expect(tlApprove.status).toBe(200);
    expect(tlApprove.body.task.status).toBe('Completed');
    expect(tlApprove.body.history.length).toBeGreaterThanOrEqual(1);
  });

  it('creates projects, OKR goals, issues, escalations, reports, and exports real data', async () => {
    const tlAgent = request.agent(app);
    await tlAgent.post('/api/auth/login').send({
      email: 'sarah.jenkins@brightgridglobal.com',
      password: 'TeamLeader@2026',
      requestedRole: 'team_leader',
    });

    const alexRow = db.queryOne<{ id: number }>("SELECT id FROM employees WHERE employee_code = 'BGG-EMP-1042'")!;

    const prjRes = await tlAgent.post('/api/team-leader/projects').send({
      name: 'Enterprise Audit Trail v2',
      description: 'Structured event logs across portals.',
      startDate: '2026-12-12',
      endDate: '2027-02-01',
      priority: 'High',
      memberIds: [alexRow.id],
      milestoneTitle: 'Schema Sign-off',
    });
    expect(prjRes.status).toBe(201);

    const goalRes = await tlAgent.post('/api/team-leader/goals').send({
      cycle: 'Quarterly',
      objective: 'Zero Critical Security Defects in Q1',
      ownerEmployeeId: alexRow.id,
      keyResults: ['100% RBAC coverage'],
      targetValue: '0 criticals',
      deadline: '2027-03-31',
    });
    expect(goalRes.status).toBe(201);

    const escRes = await tlAgent.post('/api/team-leader/escalations').send({
      category: 'Delivery Risk',
      subject: 'Need Dedicated Staging Runner',
      details: 'CI latency impacts sprint release cadence.',
      priority: 'High',
    });
    expect(escRes.status).toBe(201);

    const exportRes = await tlAgent.get('/api/team-leader/reports/export?kind=Task%20Completion%20Report&format=csv');
    expect(exportRes.status).toBe(200);
    expect(exportRes.text).toContain('TaskCode,Title,Employee');
  });
});
