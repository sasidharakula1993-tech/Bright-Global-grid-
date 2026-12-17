import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../App';

describe('Bright Grid Global 7-Role Protected Routing Integration', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.history.replaceState(null, '', '/');
  });

  it('redirects unauthenticated direct /dashboard/finance access to LoginPage at /', async () => {
    window.history.replaceState(null, '', '/dashboard/finance');
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('{}', { status: 401 }));

    render(<App />);
    expect(await screen.findByText(/Sign in to access your company workspace/i, {}, { timeout: 6000 })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/');
  });

  it('blocks authenticated Employee from accessing /dashboard/ceo directly and allows returning to Employee Dashboard', async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, '', '/dashboard/ceo');

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/auth/me')) {
        return new Response(JSON.stringify({ user: { assignedRole: 'employee' } }), { status: 200 });
      }
      if (url.includes('/api/employee/overview')) {
        return new Response(
          JSON.stringify({
            employee: { full_name: 'Alex Morgan', employee_code: 'BGG-EMP-1042', designation: 'Senior AI Engineer', department_name: 'Engineering', reporting_manager_name: 'Robert Miller', work_location: 'HQ', profile_completion: 95, currentDate: '2026-12-13' },
            summaryCards: { todayAttendanceStatus: 'Checked In', todayHours: 8, monthlyHours: 160, pendingTasks: 2, completedTasks: 4, activeProjects: 1, upcomingMeetings: 1, leaveBalanceTotal: 15, pendingRequests: 0, monthlyPerformanceProgress: 85, upcomingDeadlines: 1, latestAnnouncementsCount: 1 },
            charts: { attendanceTrend: [], weeklyProductivity: [], monthlyTaskCompletion: { completed: 4, pending: 2, overdue: 0 } },
            widgets: { upcomingCalendar: [], recentActivities: [], priorityTasks: [], importantNotifications: [], upcomingEvents: [], companyUpdates: [], hiddenWidgets: [], pinnedShortcuts: [] },
          }),
          { status: 200 },
        );
      }
      return new Response('{}', { status: 200 });
    });

    render(<App />);

    expect(await screen.findByText(/403 — Access Denied/i, {}, { timeout: 6000 })).toBeInTheDocument();
    expect(screen.getByText(/cannot open the/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Return to Employee Dashboard/i }));
    await waitFor(() => {
      expect(window.location.pathname).toBe('/dashboard/employee');
    }, { timeout: 6000 });
  });

  it('routes authenticated CEO session to CeoDashboard at /dashboard/ceo', async () => {
    window.history.replaceState(null, '', '/');
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/auth/me')) {
        return new Response(JSON.stringify({ user: { assignedRole: 'ceo' } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/ceo/overview')) {
        return new Response(
          JSON.stringify({
            profile: { full_name: 'Claire Bennett', employee_code: 'BGG-EXEC-0001', designation: 'Chief Executive Officer', currentDate: '2026-12-13' },
            summaryCards: { totalEmployees: 10, activeDepartments: 4, activeProjects: 3, completedProjects: 0, overallAttendancePct: 80, companyRevenue: 476600, companyExpenses: 1200, availableBudget: 420000, pendingExecutiveApprovals: 3, strategicGoalsOnTrack: 2, criticalIssuesOpen: 1, taskCompletionRate: 65 },
            deptAnalytics: [],
            notifications: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    });

    render(<App />);
    expect(await screen.findByText(/Welcome, Claire Bennett/i, {}, { timeout: 6000 })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/dashboard/ceo');
  });
});
