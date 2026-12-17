// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { AppDatabase } from '../../server/db/database';
import { seedDatabaseIfEmpty } from '../../server/db/seed';
import { createExpressApp } from '../../server/app';

describe('Bright Grid Global Enterprise Backend RBAC, Attendance & Isolation', () => {
  let db: AppDatabase;
  let app: Express;

  beforeAll(async () => {
    db = await AppDatabase.open(null);
    seedDatabaseIfEmpty(db);
    app = createExpressApp(db);
  });

  afterAll(() => {
    db.close();
  });

  it('rejects unauthenticated access to employee endpoints', async () => {
    const res = await request(app).get('/api/employee/overview');
    expect(res.status).toBe(401);
  });

  it('blocks role elevation at login and blocks non-employee roles from Employee Portal APIs', async () => {
    // Employee trying to select CEO role at login is blocked with 403
    const mismatchRes = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'alex.morgan@brightgridglobal.com',
        password: 'Employee@2026',
        requestedRole: 'ceo',
      });
    expect(mismatchRes.status).toBe(403);
    expect(mismatchRes.body.assignedRole).toBe('employee');

    // HR user logging into HR portal gets cookie, but cannot call /api/employee/* endpoints
    const hrAgent = request.agent(app);
    const hrLogin = await hrAgent.post('/api/auth/login').send({
      email: 'hr@brightgridglobal.com',
      password: 'Manager@2026',
      requestedRole: 'hr',
    });
    expect(hrLogin.status).toBe(200);

    const empApiAttempt = await hrAgent.get('/api/employee/overview');
    expect(empApiAttempt.status).toBe(403);
  });

  it('enforces employee-level isolation on payroll, attendance, tasks, and restricted fields', async () => {
    const alexAgent = request.agent(app);
    const loginRes = await alexAgent.post('/api/auth/login').send({
      email: 'alex.morgan@brightgridglobal.com',
      password: 'Employee@2026',
      requestedRole: 'employee',
      rememberMe: true,
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user.assignedRole).toBe('employee');

    // Payroll contains only Alex's payslips, never Priya's BGG-PAY-PRIYA-1088
    const payrollRes = await alexAgent.get('/api/employee/payroll');
    expect(payrollRes.status).toBe(200);
    const payslipNums = (payrollRes.body.payslips as Array<{ payslip_number: string }>).map(
      (p) => p.payslip_number,
    );
    expect(payslipNums).not.toContain('BGG-PAY-PRIYA-1088');

    // Projects exclude confidential PDO project BGG-PRJ-999
    const projectsRes = await alexAgent.get('/api/employee/projects');
    expect(projectsRes.status).toBe(200);
    const projectCodes = (projectsRes.body.projects as Array<{ code: string }>).map((p) => p.code);
    expect(projectCodes).not.toContain('BGG-PRJ-999');

    // Cannot self-approve leave
    const selfApprove = await alexAgent.post('/api/employee/leaves/1/approve').send({});
    expect(selfApprove.status).toBe(403);

    // Cannot edit HR-controlled designation
    const tamperProfile = await alexAgent
      .put('/api/employee/profile')
      .send({ designation: 'Chief Executive Officer', phone: '+1 555 0000' });
    expect(tamperProfile.status).toBe(403);

    // Cannot edit payroll records
    const tamperPayroll = await alexAgent.put('/api/employee/payroll/1').send({ net_salary: 999999 });
    expect(tamperPayroll.status).toBe(403);

    // Cannot alter asset ownership
    const tamperAsset = await alexAgent.put('/api/employee/assets/1').send({ condition_status: 'Owned' });
    expect(tamperAsset.status).toBe(403);
  });

  it('persists manual login, prevents duplicate login, links logout, calculates break & work duration, and records audit trail', async () => {
    const alexAgent = request.agent(app);
    await alexAgent.post('/api/auth/login').send({
      email: 'alex.morgan@brightgridglobal.com',
      password: 'Employee@2026',
      requestedRole: 'employee',
    });

    const today = new Date().toISOString().slice(0, 10);

    // Submit manual login
    const loginSubmit = await alexAgent.post('/api/employee/attendance/login').send({
      attendanceDate: today,
      manualLoginTime: '09:05',
      workLocation: 'Hybrid',
      remarks: 'Starting sprint work',
    });
    expect(loginSubmit.status).toBe(201);
    expect(loginSubmit.body.record.reported_login_time).toBe('09:05');
    expect(loginSubmit.body.record.login_server_submitted_at).toBeTruthy();

    // Prevent duplicate login on same day
    const duplicate = await alexAgent.post('/api/employee/attendance/login').send({
      attendanceDate: today,
      manualLoginTime: '09:15',
      workLocation: 'Office',
    });
    expect(duplicate.status).toBe(409);

    // Record a 30-minute break
    const brkStart = await alexAgent.post('/api/employee/attendance/breaks/start').send({
      attendanceDate: today,
      breakStart: '13:00',
      breakType: 'Lunch Break',
    });
    expect(brkStart.status).toBe(201);
    const brkId = brkStart.body.breakRecord.id;

    const brkEnd = await alexAgent.post('/api/employee/attendance/breaks/end').send({
      breakId: brkId,
      breakEnd: '13:30',
    });
    expect(brkEnd.status).toBe(200);
    expect(brkEnd.body.totalBreakMinutes).toBe(30);

    // Reject invalid logout before login
    const invalidLogout = await alexAgent.post('/api/employee/attendance/logout').send({
      attendanceDate: today,
      manualLogoutTime: '08:30',
      eodSummary: 'Invalid test',
    });
    expect(invalidLogout.status).toBe(400);

    // Submit valid logout at 18:05 (9h span - 30m break = 510m = 8h 30m)
    const validLogout = await alexAgent.post('/api/employee/attendance/logout').send({
      attendanceDate: today,
      manualLogoutTime: '18:05',
      eodSummary: 'Delivered API security audit and attendance telemetry',
    });
    expect(validLogout.status).toBe(200);
    expect(validLogout.body.record.total_break_minutes).toBe(30);
    expect(validLogout.body.record.total_work_minutes).toBe(510);

    // Verify audit logs captured login & logout
    const attGet = await alexAgent.get('/api/employee/attendance');
    expect(attGet.status).toBe(200);
    const actions = (attGet.body.auditLogs as Array<{ action: string }>).map((l) => l.action);
    expect(actions).toContain('MANUAL_LOGIN_SUBMITTED');
    expect(actions).toContain('MANUAL_LOGOUT_SUBMITTED');
  });

  it('enforces search permissions, unconfirmed travel bookings, document downloads, mentorship, and notification prefs', async () => {
    const alexAgent = request.agent(app);
    await alexAgent.post('/api/auth/login').send({
      email: 'alex.morgan@brightgridglobal.com',
      password: 'Employee@2026',
      requestedRole: 'employee',
    });

    // Global search never leaks confidential PDO project BGG-PRJ-999
    const searchRes = await alexAgent.get('/api/employee/search?q=Confidential&category=all');
    expect(searchRes.status).toBe(200);
    const titles = (searchRes.body.results as Array<{ title: string }>).map((r) => r.title);
    expect(titles.join(' ')).not.toContain('BGG-PRJ-999');

    // Travel request defaults to unconfirmed booking
    const travelRes = await alexAgent.post('/api/employee/travel').send({
      purpose: 'Client Security Review',
      destination: 'Austin, TX',
      departureDate: '2026-12-20',
      returnDate: '2026-12-22',
      estimatedBudget: 1200,
    });
    expect(travelRes.status).toBe(201);
    expect(travelRes.body.request.booking_confirmed).toBe(0);

    // Document download works for authorized document
    const docsRes = await alexAgent.get('/api/employee/documents');
    const firstDocId = docsRes.body.documents[0].id;
    const dlRes = await alexAgent.get(`/api/employee/documents/${firstDocId}/download`);
    expect(dlRes.status).toBe(200);
    expect(dlRes.text).toContain('BRIGHT GRID GLOBAL');

    // Mentorship request persists
    const mentorRes = await alexAgent.post('/api/employee/learning/mentorship').send({
      focusArea: 'Enterprise Security',
      preferredMentor: 'Sarah Jenkins',
      goals: 'Lead zero-trust architecture reviews.',
    });
    expect(mentorRes.status).toBe(201);
    expect(mentorRes.body.request.focus_area).toBe('Enterprise Security');

    // Notification preferences save
    const prefRes = await alexAgent.put('/api/employee/notifications/preferences').send({
      emailEnabled: false,
      inAppEnabled: true,
      attendanceReminders: true,
      taskAlerts: true,
      payrollAlerts: true,
    });
    expect(prefRes.status).toBe(200);
    expect(prefRes.body.preferences.email_enabled).toBe(0);
  });
});
