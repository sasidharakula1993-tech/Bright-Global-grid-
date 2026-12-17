// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { AppDatabase } from '../../server/db/database';
import { seedDatabaseIfEmpty } from '../../server/db/seed';
import { seedTeamLeaderDataIfMissing } from '../../server/db/seedTeamLeader';
import { seedManagerDataIfMissing } from '../../server/db/seedManager';
import { seedHrDataIfMissing } from '../../server/db/seedHr';
import { createExpressApp } from '../../server/app';

describe('Bright Grid Global HR Dashboard RBAC & Workflows', () => {
  let db: AppDatabase;
  let app: Express;

  beforeAll(async () => {
    db = await AppDatabase.open(null);
    seedDatabaseIfEmpty(db);
    seedTeamLeaderDataIfMissing(db);
    seedManagerDataIfMissing(db);
    seedHrDataIfMissing(db);
    app = createExpressApp(db);
  });

  afterAll(() => {
    db.close();
  });

  it('blocks non-HR roles from HR APIs and blocks HR from executing payroll payments', async () => {
    expect((await request(app).get('/api/hr/overview')).status).toBe(401);

    const empAgent = request.agent(app);
    await empAgent.post('/api/auth/login').send({
      email: 'alex.morgan@brightgridglobal.com',
      password: 'Employee@2026',
      requestedRole: 'employee',
    });
    expect((await empAgent.get('/api/hr/overview')).status).toBe(403);

    const hrAgent = request.agent(app);
    const login = await hrAgent.post('/api/auth/login').send({
      email: 'hr@brightgridglobal.com',
      password: 'Manager@2026',
      requestedRole: 'hr',
    });
    expect(login.status).toBe(200);
    expect(login.body.user.assignedRole).toBe('hr');

    // HR cannot directly execute payroll payments or alter Finance payroll records
    expect((await hrAgent.post('/api/hr/payroll/execute-payment').send({})).status).toBe(403);
    expect((await hrAgent.put('/api/hr/payroll/1').send({ net_salary: 10000 })).status).toBe(403);
  });

  it('supports recruitment pipeline, offer generation, HR records history, and payroll coordination', async () => {
    const hrAgent = request.agent(app);
    await hrAgent.post('/api/auth/login').send({
      email: 'hr@brightgridglobal.com',
      password: 'Manager@2026',
      requestedRole: 'hr',
    });

    const jobRes = await hrAgent.post('/api/hr/recruitment/jobs').send({
      title: 'HRIS Automation Specialist',
      departmentId: 2,
      description: 'Automate HR lifecycle workflows.',
      requirements: '3+ yrs HRIS',
    });
    expect(jobRes.status).toBe(201);

    const candRes = await hrAgent.post('/api/hr/recruitment/candidates').send({
      jobId: jobRes.body.job.id,
      fullName: 'Elena Vance',
      email: 'elena.v@example.com',
      experienceYears: 4,
    });
    expect(candRes.status).toBe(201);

    const offerRes = await hrAgent
      .patch(`/api/hr/recruitment/candidates/${candRes.body.candidate.id}`)
      .send({ generateOffer: true, interviewFeedback: 'Strong panel score.' });
    expect(offerRes.status).toBe(200);
    expect(offerRes.body.candidate.status).toBe('Offer Sent');
    expect(offerRes.body.candidate.offer_letter_ref).toContain('.pdf');

    const coordRes = await hrAgent.post('/api/hr/payroll-coordination').send({
      employeeId: 1,
      changeType: 'Merit Raise',
      proposedAmount: 450,
      effectiveDate: '2027-01-01',
      justification: 'Annual appraisal recommendation',
    });
    expect(coordRes.status).toBe(201);
    expect(coordRes.body.request.finance_status).toBe('Pending Finance Processing');
  });
});
