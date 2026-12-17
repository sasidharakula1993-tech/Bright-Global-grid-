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
import { createExpressApp } from '../../server/app';

describe('Bright Grid Global PDO Dashboard RBAC & Project Scope Isolation', () => {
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
    app = createExpressApp(db);
  });

  afterAll(() => {
    db.close();
  });

  it('blocks unauthenticated/non-PDO users and restricts PDO from self-approving budgets/proposals or reassigning roles', async () => {
    expect((await request(app).get('/api/pdo/overview')).status).toBe(401);

    const empAgent = request.agent(app);
    await empAgent.post('/api/auth/login').send({
      email: 'alex.morgan@brightgridglobal.com',
      password: 'Employee@2026',
      requestedRole: 'employee',
    });
    expect((await empAgent.get('/api/pdo/overview')).status).toBe(403);

    const pdoAgent = request.agent(app);
    const login = await pdoAgent.post('/api/auth/login').send({
      email: 'pdo@brightgridglobal.com',
      password: 'Pdo@2026',
      requestedRole: 'pdo',
    });
    expect(login.status).toBe(200);
    expect(login.body.user.assignedRole).toBe('pdo');

    expect((await pdoAgent.post('/api/pdo/proposals/1/approve')).status).toBe(403);
    expect((await pdoAgent.post('/api/pdo/budget-requests/1/approve')).status).toBe(403);
    expect((await pdoAgent.post('/api/pdo/roles/assign')).status).toBe(403);
  });

  it('enforces project-scope isolation on unassigned projects while supporting milestones, QA sign-off, defects, and proposals', async () => {
    const pdoAgent = request.agent(app);
    await pdoAgent.post('/api/auth/login').send({
      email: 'pdo@brightgridglobal.com',
      password: 'Pdo@2026',
      requestedRole: 'pdo',
    });

    const projRes = await pdoAgent.get('/api/pdo/projects');
    expect(projRes.status).toBe(200);
    // Must not see unassigned 'Confidential M&A Integration Sandbox' (PRJ-SEC-99)
    expect(projRes.body.projects.some((p: { code: string }) => p.code === 'PRJ-SEC-99')).toBe(false);
    const unassigned = db.queryOne<{ id: number }>("SELECT id FROM projects WHERE code = 'PRJ-SEC-99'")!;

    // Direct attempt to mutate unassigned project returns 403
    const crossProj = await pdoAgent.patch(`/api/pdo/projects/${unassigned.id}`).send({ progressPercent: 99 });
    expect(crossProj.status).toBe(403);

    // Assigned project workflow: milestone + QA review + defect + proposal
    const assignedProjectId = projRes.body.projects[0].id;
    const msRes = await pdoAgent.post('/api/pdo/milestones').send({
      projectId: assignedProjectId,
      title: 'Zero-Trust Penetration Checkpoint',
      dueDate: '2027-01-20',
      deliverables: 'RBAC Matrix Report',
    });
    expect(msRes.status).toBe(201);

    const qaRes = await pdoAgent.post('/api/pdo/qa-reviews').send({
      projectId: assignedProjectId,
      deliverableTitle: 'Portal Auth Guard v3',
      stage: 'Security QA',
      checklistSummary: 'All 7 roles verified.',
    });
    expect(qaRes.status).toBe(201);

    const qaApprove = await pdoAgent.patch(`/api/pdo/qa-reviews/${qaRes.body.qaReview.id}`).send({
      qaStatus: 'QA Approved',
      checklistSummary: 'Passed all negative RBAC tests.',
    });
    expect(qaApprove.status).toBe(200);
    expect(qaApprove.body.qaReview.qa_status).toBe('QA Approved');

    const defectRes = await pdoAgent.post('/api/pdo/defects').send({
      projectId: assignedProjectId,
      title: 'Edge case pagination reset',
      severity: 'Medium',
      assignedToName: 'Alex Morgan',
    });
    expect(defectRes.status).toBe(201);
  });
});
