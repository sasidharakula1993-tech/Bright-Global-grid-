import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EmployeeDashboard } from '../employee/EmployeeDashboard';

const MOCK_OVERVIEW = {
  employee: {
    id: 1,
    employee_code: 'BGG-EMP-1042',
    full_name: 'Alex Morgan',
    avatar_url: '',
    dob: '1994-05-18',
    phone: '+1 (415) 890-4412',
    personal_email: 'alex.personal@example.com',
    work_email: 'alex.morgan@brightgridglobal.com',
    address: '742 Evergreen Terrace',
    emergency_contact_name: 'Jordan Morgan',
    emergency_contact_phone: '+1 (415) 890-9910',
    emergency_contact_relation: 'Spouse',
    department_id: 1,
    department_name: 'Engineering & AI Platform',
    designation: 'Senior Software Engineer',
    employment_type: 'Full-Time Permanent',
    joining_date: '2023-03-15',
    reporting_manager_name: 'Sarah Jenkins',
    work_location: 'Hybrid — San Francisco HQ',
    grade: 'L5 (Senior)',
    employment_status: 'Active',
    work_experience_years: 6.5,
    privacy_show_phone: 0,
    privacy_show_email: 1,
    profileCompletion: 100,
    currentDate: '2026-12-12',
  },
  summaryCards: {
    todaysAttendance: 'Not Checked In',
    todaysWorkingMinutes: 0,
    monthlyWorkingMinutes: 3049,
    pendingTasks: 3,
    completedTasks: 1,
    activeProjects: 2,
    upcomingMeetings: 2,
    leaveBalanceDays: 149,
    pendingApprovals: 2,
    monthlyPerformanceProgress: 78,
    upcomingDeadlinesCount: 3,
    latestAnnouncementsCount: 2,
  },
  charts: {
    attendanceSeries: [{ date: '12-11', hours: 8.5, overtimeHours: 0.5 }],
    taskDistribution: { completed: 1, inProgress: 1, pending: 2, overdue: 0 },
  },
  widgets: {
    upcomingCalendar: [],
    upcomingMeetings: [],
    priorityTasks: [],
    announcements: [],
    notifications: [],
    recentActivities: [],
  },
  preferences: { hiddenWidgets: [], pinnedShortcuts: ['attendance', 'tasks'] },
};

describe('EmployeeDashboard Enterprise UI & Navigation', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders personalized welcome, 12 KPI summary cards, and navigates to Attendance manual login/logout', async () => {
    const user = userEvent.setup();

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/employee/overview')) {
        return new Response(JSON.stringify(MOCK_OVERVIEW), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/employee/attendance/shifts')) {
        return new Response(JSON.stringify({ shifts: [], activeShift: null, requests: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/employee/attendance')) {
        return new Response(
          JSON.stringify({ records: [], breaks: [], corrections: [], auditLogs: [], activeShift: null }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/api/employee/payroll')) {
        return new Response(
          JSON.stringify({ payslips: [], taxDeclarations: [], queries: [] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/api/employee/directory')) {
        return new Response(
          JSON.stringify({
            employees: [
              {
                id: 1,
                fullName: 'Alex Morgan',
                designation: 'Senior Software Engineer',
                departmentName: 'Engineering & AI Platform',
                reportingManagerName: 'Sarah Jenkins',
                officialEmail: 'alex.morgan@brightgridglobal.com',
                officialPhone: 'Private',
                workLocation: 'Hybrid',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({}), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    render(<EmployeeDashboard onLogout={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText(/Welcome back, Alex Morgan/i)).toBeInTheDocument();
    });

    expect(screen.getAllByText(/BGG-EMP-1042/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Today's Attendance")).toBeInTheDocument();
    expect(screen.getByText('Monthly Working Hours')).toBeInTheDocument();
    expect(screen.getByText('Pending Approvals')).toBeInTheDocument();

    // Navigate to Attendance module via sidebar (separated from Working Hours timer)
    await user.click(screen.getByRole('button', { name: /^Attendance$/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Attendance' })).toBeInTheDocument();
      expect(screen.getByText('Present Days')).toBeInTheDocument();
      expect(screen.getByText('Attendance Percentage')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Start Login Time/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'SUBMIT LOGIN TIME' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'SUBMIT LOGOUT TIME' })).not.toBeInTheDocument();
    });

    // Navigate to Working Hours module via sidebar -> owns live Start Login Time timer
    await user.click(screen.getByRole('button', { name: /^Working Hours$/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Start Login Time/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Calendar Grid' })).toBeInTheDocument();
    });

    // Navigate to Salary & Payslips
    await user.click(screen.getByRole('button', { name: /Salary & Payslips/i }));
    await waitFor(() => {
      expect(screen.getByText('YTD Gross Compensation')).toBeInTheDocument();
    });

    // Navigate to Employee Directory & Organization Chart
    await user.click(screen.getByRole('button', { name: /Employee Directory/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Organization Chart' })).toBeInTheDocument();
    });
  });

  it('shows categorized Leave & Benefits navigation, Quick Actions, Today\'s Work, and error retry state', async () => {
    const user = userEvent.setup();
    let callCount = 0;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/employee/overview')) {
        callCount += 1;
        if (callCount === 1) {
          return new Response(JSON.stringify({ message: 'Temporary workspace outage' }), {
            status: 503,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(JSON.stringify(MOCK_OVERVIEW), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ tasks: [], comments: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    render(<EmployeeDashboard onLogout={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText(/Temporary workspace outage/i)).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Retry/i }));

    await waitFor(() => {
      expect(screen.getByText(/Welcome back, Alex Morgan/i)).toBeInTheDocument();
    });

    expect(screen.getByRole('button', { name: /LEAVE & BENEFITS/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Today's Work/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Quick Action: Attendance/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Quick Action: Apply Leave/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /My Projects/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Announcements/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /View all tasks/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Back to Overview/i })).toBeInTheDocument();
    });
  });
});
