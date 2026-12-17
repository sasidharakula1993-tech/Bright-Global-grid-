import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ManagerDashboard } from '../manager/ManagerDashboard';

const MOCK_MGR_OVERVIEW = {
  manager: {
    id: 7,
    employee_code: 'BGG-MGR-0201',
    full_name: 'Robert Miller',
    designation: 'Department Manager — Engineering & AI Platform',
    reporting_manager_name: 'Claire Bennett (CEO)',
    currentDate: '2026-12-13',
  },
  departments: [{ id: 1, name: 'Engineering & AI Platform', code: 'ENG' }],
  permissions: {
    canCreateProjects: true,
    canApproveLeaves: true,
    canApproveAttendanceCorrections: true,
    canViewProjectBudgets: true,
  },
  dateRange: { range: 'month', start: '2026-11-13', end: '2026-12-13' },
  themeMode: 'light' as const,
  summaryCards: {
    totalEmployees: 2,
    totalTeamLeaders: 1,
    activeProjects: 2,
    completedProjects: 0,
    pendingProjects: 0,
    totalAssignedTasks: 5,
    completedTasks: 1,
    overdueTasks: 0,
    attendanceSummaryCount: 1,
    pendingLeaveRequests: 1,
    departmentPerformanceScore: 68,
    openDepartmentIssues: 1,
  },
  charts: {
    attendanceTrends: [{ date: '2026-12-12', count: 1, hours: 8.5 }],
    projectStatus: [{ name: 'AI Workforce Analytics Platform', progress: 72, status: 'Active' }],
    taskCompletion: { completed: 1, inProgress: 1, review: 1, overdue: 0 },
    workloadDistribution: [{ employeeId: 1, fullName: 'Alex Morgan', pendingTasks: 3, allocatedHours: 24 }],
    departmentGoals: [{ id: 1, title: 'Zero-Trust Rollout', metric_label: '%', target_value: 100, current_value: 78 }],
  },
  notifications: [
    {
      id: 1,
      type: 'Pending Approval',
      title: 'Department Leave Pending',
      message: 'Review leave request.',
      link_module: 'leaves',
      is_read: 0,
    },
  ],
};

describe('ManagerDashboard UI & Module Navigation', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders department KPIs, date filters, and navigates to Team Leaders, Budget, and Settings', async () => {
    const user = userEvent.setup();

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/manager/overview')) {
        return new Response(JSON.stringify(MOCK_MGR_OVERVIEW), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/manager/team-leaders')) {
        return new Response(
          JSON.stringify({
            teamLeaders: [
              {
                id: 1,
                tl_employee_id: 5,
                tl_name: 'Sarah Jenkins',
                tl_code: 'BGG-TL-0301',
                tl_email: 'sarah.jenkins@brightgridglobal.com',
                name: 'Core AI & Security Squad',
                memberCount: 1,
                tasksCompleted: 1,
                tasksPending: 4,
                projectProgress: 65,
                teamProductivity: 68,
                goalAchievement: 82,
                openIssues: 1,
              },
            ],
            teamReports: [],
            feedback: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/api/manager/budget')) {
        return new Response(
          JSON.stringify({
            budgetDetails: [{ annual_budget_usd: 480000, utilized_budget_usd: 312400 }],
            expenses: [],
            requests: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/api/auth/sessions')) {
        return new Response(JSON.stringify({ sessions: [], loginHistory: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/manager/notifications')) {
        return new Response(JSON.stringify({ notifications: [], preferences: null }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({}), { status: 200, headers: { 'Content-Type': 'application/json' } });
    });

    render(<ManagerDashboard onLogout={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText(/Welcome Back, Robert Miller/i)).toBeInTheDocument();
    });

    expect(screen.getByText('Total Department Employees')).toBeInTheDocument();
    expect(screen.getByText('Total Team Leaders')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'This Quarter' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Team Leader Management/i }));
    await waitFor(() => {
      expect(screen.getByText('Sarah Jenkins')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Budget & Expenses/i }));
    await waitFor(() => {
      expect(screen.getByText('Approved Department Budget')).toBeInTheDocument();
    });

    await user.click(screen.getAllByRole('button', { name: /^Settings$/i })[0]);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Dark Mode/i })).toBeInTheDocument();
    });
  });
});
