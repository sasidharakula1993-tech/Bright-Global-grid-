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

    const leaveReviewCalls: string[] = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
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
      if (url.includes('/api/ceo/leaves/lv-1/review') && init?.method === 'POST') {
        leaveReviewCalls.push(String(init.body ?? ''));
        return new Response(JSON.stringify({ ok: true, application: { id: 'lv-1', status: 'Approved' } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/ceo/leaves')) {
        return new Response(
          JSON.stringify({
            requests: [
              {
                id: 'lv-1',
                employee_code: 'BGG-EMP-1042',
                employee_name: 'Alex Morgan',
                department_name: 'Engineering',
                category: 'Annual Leave',
                start_date: '2027-01-10',
                end_date: '2027-01-12',
                total_days: 3,
                reason: 'Family conference travel',
                status: 'Pending',
              },
            ],
            stats: { total: 1, pending: 1, approved: 0, rejected: 0 },
            departments: [{ id: '1', name: 'Engineering', code: 'ENG' }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/api/ceo/tasks')) {
        return new Response(
          JSON.stringify({
            tasks: [
              {
                id: 'tsk-1',
                task_code: 'TSK-401',
                title: 'Deploy Zero-Trust Proxy Guard',
                description: 'Roll out RBAC validation hooks across gateways',
                employee_name: 'Alex Morgan',
                employee_code: 'BGG-EMP-1042',
                team_leader_name: 'Sarah Jenkins',
                department_name: 'Engineering',
                priority: 'High',
                due_date: '2027-01-18',
                status: 'In Progress',
                progress_percent: 70,
              },
            ],
            stats: { total: 1, pending: 0, inProgress: 1, completed: 0, overdue: 0, cancelled: 0, avgProgress: 70 },
            departments: [{ id: '1', name: 'Engineering', code: 'ENG' }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/api/ceo/accounts')) {
        return new Response(
          JSON.stringify({
            summary: {
              totalIncome: 520000,
              totalExpenses: 145000,
              currentBalance: 375000,
              availableBudget: 420000,
              annualBudgetTotal: 740000,
              utilizedBudgetTotal: 320000,
              pendingPaymentsCount: 2,
              pendingPaymentsTotal: 18500,
              completedTransactionsCount: 14,
              completedTransactionsTotal: 501500,
            },
            revenueSummary: [{ category: 'Enterprise Licensing', total: 520000 }],
            expenseSummary: [{ category: 'Cloud Infrastructure', total: 145000 }],
            transactions: [
              {
                id: 'tx-1',
                ref: 'PMT-2027-102',
                kind: 'Vendor Payment',
                party: 'Northstar Cloud Inc',
                category: 'Payment',
                amount_usd: 25000,
                direction: 'outflow',
                status: 'Completed',
                date: '2027-01-05',
              },
            ],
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
      if (url.includes('/api/ceo/search')) {
        const isEmployees = url.includes('category=employees');
        return new Response(
          JSON.stringify({
            results: isEmployees
              ? [{ kind: 'Employee', title: 'Alex Morgan', subtitle: 'Senior Software Engineer • BGG-EMP-1042', module: 'workforce' }]
              : [
                  { kind: 'Employee', title: 'Alex Morgan', subtitle: 'Senior Software Engineer • BGG-EMP-1042', module: 'workforce' },
                  { kind: 'Department', title: 'Engineering', subtitle: 'ENG', module: 'departments' },
                ],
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

    // OKR Dashboard must be removed from the CEO interface
    expect(screen.queryByRole('button', { name: 'OKRs' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Strategic Goals/i })).not.toBeInTheDocument();
    expect(screen.queryByText('Strategic Goals On Track')).not.toBeInTheDocument();

    // 1. Leave Management (sidebar rail button)
    await user.click(screen.getAllByRole('button', { name: 'Leave Management' })[0]);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Leave Management' })).toBeInTheDocument();
    });
    expect(screen.getByText('Family conference travel')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(leaveReviewCalls.length).toBe(1));

    // 2. Task Management (sidebar rail button)
    await user.click(screen.getAllByRole('button', { name: 'Task Management' })[0]);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Task Management' })).toBeInTheDocument();
    });
    expect(screen.getByText('Deploy Zero-Trust Proxy Guard')).toBeInTheDocument();
    expect(screen.getByText('Sarah Jenkins')).toBeInTheDocument();
    expect(screen.getByText(/Task Progress Overview/i)).toBeInTheDocument();

    // 3. Accounts Dashboard (sidebar rail button)
    await user.click(screen.getAllByRole('button', { name: 'Accounts Dashboard' })[0]);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Accounts Dashboard' })).toBeInTheDocument();
    });
    expect(screen.getByText('Total Income')).toBeInTheDocument();
    expect(screen.getByText('Current Balance')).toBeInTheDocument();
    expect(screen.getByText('PMT-2027-102')).toBeInTheDocument();

    // Existing preserved CEO sections
    await user.click(screen.getByRole('button', { name: 'Approvals' }));
    await waitFor(() => {
      expect(screen.getByText('Zero-Latency Telemetry Mesh v2')).toBeInTheDocument();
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

    // Search filter: tap opens Employees & All options
    const searchInput = screen.getByLabelText('Global enterprise search');
    await user.click(searchInput);
    expect(screen.getByText('Employee Directory')).toBeInTheDocument();
    await user.type(searchInput, 'Alex');
    expect(await screen.findByText('Alex Morgan')).toBeInTheDocument();
    expect(screen.queryByText('Engineering')).not.toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Search filter scope'), 'all');
    await waitFor(() => expect(screen.getByText('Engineering')).toBeInTheDocument());
  });
});
