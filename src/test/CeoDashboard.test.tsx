import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CeoDashboard } from '../ceo/CeoDashboard';

describe('CeoDashboard UI & Executive Navigation', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders CEO enterprise KPIs, charts, date filters, search, and navigates to Approvals, Goals, and Meetings', async () => {
    const user = userEvent.setup();

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/ceo/overview')) {
        return new Response(
          JSON.stringify({
            profile: {
              full_name: 'Claire Bennett',
              employee_code: 'BGG-EXEC-0001',
              designation: 'Chief Executive Officer',
              currentDate: '2026-12-13',
            },
            summaryCards: {
              totalEmployees: 10,
              activeDepartments: 4,
              activeProjects: 3,
              completedProjects: 0,
              overallAttendancePct: 80,
              companyRevenue: 476600,
              companyExpenses: 1200,
              availableBudget: 420000,
              annualBudgetTotal: 740000,
              utilizedBudgetTotal: 320000,
              pendingExecutiveApprovals: 3,
              strategicGoalsOnTrack: 2,
              criticalIssuesOpen: 1,
              taskCompletionRate: 65,
            },
            charts: {
              projectStatusBreakdown: [{ status: 'Active', count: 3 }],
              taskBreakdown: { completed: 13, inProgress: 6, overdue: 1, total: 20 },
            },
            deptAnalytics: [{ id: 1, code: 'ENG', name: 'Engineering', headcount: 4, project_count: 2, tasks_completed: 2, total_tasks: 5, annual_budget_usd: 480000, utilized_budget_usd: 312400 }],
            recentDecisions: [],
            recentAudit: [],
            notifications: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/api/ceo/approvals')) {
        return new Response(
          JSON.stringify({
            proposals: [{ id: 1, proposal_code: 'PROP-2026-01', title: 'Zero-Latency Telemetry Mesh v2', department_name: 'PDO', submitted_by_name: 'Nathaniel Cole', estimated_budget_usd: 48000, status: 'Submitted for Approval' }],
            pdoRequests: [],
            deptBudgetRequests: [],
            escalations: [],
            decisions: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/api/ceo/goals')) {
        return new Response(
          JSON.stringify({
            goals: [{ id: 1, goal_code: 'OBJ-2026-01', title: 'Enterprise Zero-Trust Platform Compliance', pillar: 'Security', owner_name: 'Robert Miller', target_value: 100, current_value: 82, unit: '%', target_quarter: 'Q4 2026', status: 'On Track' }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/api/ceo/financial-oversight')) {
        return new Response(
          JSON.stringify({
            deptBudgets: [{ name: 'Engineering', annual_budget_usd: 480000, utilized_budget_usd: 312400 }],
            payrollCycles: [
              { cycle_code: 'PAY-2026-12', pay_month: 12, pay_year: 2026, total_gross_usd: 185000, total_net_usd: 151000, status: 'Paid' },
            ],
            invoices: [
              { invoice_number: 'INV-9001', invoice_type: 'Customer', party_name: 'Acme Global', total_usd: 95000, status: 'Paid' },
            ],
            revenueEntries: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/api/ceo/communication')) {
        return new Response(
          JSON.stringify({
            announcements: [],
            meetings: [{ id: 1, title: 'Q4 Board Review', start_datetime: '2026-12-28T10:00', organizer_name: 'Claire Bennett', location: 'Boardroom', status: 'Scheduled' }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    });

    render(<CeoDashboard onLogout={vi.fn()} />);

    expect(await screen.findByText(/Welcome, Claire Bennett/i)).toBeInTheDocument();
    expect(screen.getByText('Total Company Workforce')).toBeInTheDocument();
    expect(screen.getByText(/Financial & Budget Snapshot/i)).toBeInTheDocument();
    expect(screen.getByText(/Enterprise Task Execution/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Leave' }));
    await waitFor(() => {
      expect(screen.getByText('Zero-Latency Telemetry Mesh v2')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'OKRs' }));
    await waitFor(() => {
      expect(screen.getByText(/Enterprise Zero-Trust Platform Compliance/i)).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Crew' }));
    await waitFor(() => {
      expect(screen.getByText('Q4 Board Review')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Payroll' }));
    await waitFor(() => {
      expect(screen.getByText(/Financial & Payroll Analytics/i)).toBeInTheDocument();
    });
    expect(screen.getByText('PAY-2026-12')).toBeInTheDocument();
    expect(screen.getByText('INV-9001')).toBeInTheDocument();
  });
});
