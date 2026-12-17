import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HrDashboard } from '../hr/HrDashboard';

describe('HrDashboard UI & Module Navigation', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders HR KPI overview and navigates to Recruitment and Payroll Coordination', async () => {
    const user = userEvent.setup();

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/hr/overview')) {
        return new Response(
          JSON.stringify({
            hrProfile: {
              full_name: 'Diana Brooks',
              employee_code: 'BGG-HR-0014',
              designation: 'Chief HR Coordinator',
              currentDate: '2026-12-13',
            },
            summaryCards: {
              totalEmployees: 8,
              activeEmployees: 8,
              newJoiners: 1,
              employeesOnLeave: 0,
              pendingLeaveRequests: 2,
              openJobPositions: 2,
              totalApplicants: 3,
              candidatesInInterview: 1,
              employeesUnderProbation: 1,
              upcomingBirthdays: 1,
              pendingHrTasks: 2,
              upcomingEvents: 2,
            },
            charts: { deptHeadcount: [{ name: 'Engineering', count: 3 }], pipeline: [] },
            notifications: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/api/hr/recruitment')) {
        return new Response(
          JSON.stringify({
            jobs: [{ id: 1, job_code: 'JOB-2026-01', title: 'Principal AI Architect', department_name: 'Engineering', employment_type: 'Full-Time', status: 'Open' }],
            candidates: [{ id: 1, full_name: 'Marcus Chen', email: 'm@example.com', job_title: 'Principal AI Architect', experience_years: 7, status: 'Interview Scheduled', offer_letter_ref: '' }],
            departments: [{ id: 1, name: 'Engineering' }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/api/hr/employees')) {
        return new Response(
          JSON.stringify({
            employees: [{ id: 1, full_name: 'Alex Morgan', employee_code: 'BGG-EMP-1042' }],
            departments: [{ id: 1, name: 'Engineering' }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/api/hr/payroll-coordination')) {
        return new Response(
          JSON.stringify({
            coordinationRequests: [],
            payslipStatus: [{ id: 1, full_name: 'Alex Morgan', employee_code: 'BGG-EMP-1042', pay_month: 12, pay_year: 2026, payment_status: 'Paid', payslip_number: 'BGG-PAY-1' }],
            payrollQueries: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    });

    render(<HrDashboard onLogout={vi.fn()} />);

    expect(await screen.findByText(/Welcome, Diana Brooks/i)).toBeInTheDocument();
    expect(screen.getByText('Open Job Positions')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Recruitment' }));
    await waitFor(() => {
      expect(screen.getByText(/Marcus Chen/i)).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Payroll Coordination' }));
    await waitFor(() => {
      expect(screen.getByText(/HR Payroll Coordination/i)).toBeInTheDocument();
    });
  });
});
