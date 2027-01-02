import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CeoDashboard } from '../ceo/CeoDashboard';
import { PayrollInsightsSection } from '../ceo/components/CeoVisualSections';

const mocks = vi.hoisted(() => ({
  getOverview: vi.fn(),
  getWorkforce: vi.fn(),
  getFinancialOversight: vi.fn(),
  getRisks: vi.fn(),
  getCommunication: vi.fn(),
  getNotifications: vi.fn(),
  updateReportingLine: vi.fn(),
  updateIssueStatus: vi.fn(),
  search: vi.fn(),
}));

vi.mock('../ceo/services/ceoApi', () => ({
  ceoApi: {
    getOverview: mocks.getOverview,
    getWorkforce: mocks.getWorkforce,
    getFinancialOversight: mocks.getFinancialOversight,
    getRisks: mocks.getRisks,
    getCommunication: mocks.getCommunication,
    getNotifications: mocks.getNotifications,
    updateReportingLine: mocks.updateReportingLine,
    updateIssueStatus: mocks.updateIssueStatus,
    search: mocks.search,
    markNotificationRead: vi.fn().mockResolvedValue({ ok: true }),
    logout: vi.fn().mockResolvedValue({ ok: true }),
    exportUrl: (kind: string, format: string) =>
      `/api/ceo/reports/export?kind=${encodeURIComponent(kind)}&format=${format}`,
  },
}));

describe('CeoDashboard Enterprise Visual Tabs & Interactive Workflows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.replaceState({}, '', '/dashboard/ceo');

    mocks.getOverview.mockResolvedValue({
      profile: {
        full_name: 'Claire Bennett',
        employee_code: 'CEO-001',
        designation: 'Chief Executive Officer',
        work_location: 'New York HQ',
      },
      summaryCards: {
        totalEmployees: 42,
        activeDepartments: 6,
        activeProjects: 9,
        completedProjects: 14,
        overallAttendancePct: 95,
        companyRevenue: 2450000,
        companyExpenses: 890000,
        availableBudget: 1560000,
        annualBudgetTotal: 1800000,
        utilizedBudgetTotal: 940000,
        pendingExecutiveApprovals: 4,
        strategicGoalsOnTrack: 7,
        criticalIssuesOpen: 2,
        taskCompletionRate: 84,
      },
      deptAnalytics: [
        {
          id: 1,
          code: 'ENG',
          name: 'Platform Engineering',
          headcount: 18,
          project_count: 4,
          tasks_completed: 64,
          total_tasks: 75,
          annual_budget_usd: 950000,
          utilized_budget_usd: 520000,
        },
        {
          id: 2,
          code: 'FIN',
          name: 'Corporate Finance',
          headcount: 9,
          project_count: 2,
          tasks_completed: 28,
          total_tasks: 30,
          annual_budget_usd: 450000,
          utilized_budget_usd: 210000,
        },
      ],
      charts: {
        taskBreakdown: { completed: 92, inProgress: 21, overdue: 3, total: 116 },
      },
      recentDecisions: [],
      recentAudit: [],
    });

    mocks.getCommunication.mockResolvedValue({
      announcements: [],
      meetings: [
        {
          id: 11,
          title: 'Global Executive Sync',
          meeting_date: new Date().toISOString().slice(0, 10),
          location: 'Executive Boardroom',
          organizer_name: 'Claire Bennett',
          status: 'Scheduled',
        },
      ],
    });

    mocks.getNotifications.mockResolvedValue({ notifications: [], unreadCount: 0 });
    mocks.search.mockResolvedValue({ results: [] });

    mocks.getWorkforce.mockResolvedValue({
      stats: { total: 42, presentToday: 40, onLeaveToday: 2 },
      employees: [
        {
          id: 101,
          employee_code: 'ENG-014',
          full_name: 'Alex Morgan',
          designation: 'Staff Engineer',
          department_name: 'Platform Engineering',
          role: 'EMPLOYEE',
          reporting_manager_name: 'Robert Miller',
        },
      ],
    });
    mocks.updateReportingLine.mockResolvedValue({ ok: true });

    mocks.getFinancialOversight.mockResolvedValue({
      deptBudgets: [],
      payrollSummary: [
        {
          cycle_code: 'PAY-2026-12',
          pay_month: 12,
          pay_year: 2026,
          total_gross_usd: 320000,
          total_net_usd: 256000,
          status: 'Processed',
        },
      ],
      revenueEntries: [
        { source_name: 'Enterprise Cloud Licensing', category: 'Recurring', recorded_date: '2026-12-01', amount_usd: 1450000 },
      ],
      recentInvoices: [
        { invoice_number: 'INV-9001', invoice_type: 'Client', party_name: 'Apex Energy', total_usd: 280000, status: 'Paid' },
      ],
    });

    mocks.getRisks.mockResolvedValue({
      issues: [
        {
          id: 501,
          priority: 'Critical',
          title: 'Gateway Latency Spike',
          department_name: 'Platform Engineering',
          description: 'EU cluster ingress latency elevated.',
          status: 'Open',
        },
        {
          id: 502,
          priority: 'High',
          title: 'Vendor SLA Renewal',
          department_name: 'Corporate Finance',
          description: 'Annual telemetry contract renewal pending.',
          status: 'Investigating',
        },
      ],
      escalations: [
        {
          id: 71,
          subject: 'SOC2 Audit Readiness',
          department_name: 'Platform Engineering',
          manager_name: 'Robert Miller',
          details: 'Requires CEO sign-off.',
          status: 'Open',
        },
      ],
    });
    mocks.updateIssueStatus.mockResolvedValue({ ok: true });
  });

  it('renders horizontal tabs, executive calendar, and navigates across HR (with modal), Attendance, Payroll, and IT tabs', async () => {
    render(<CeoDashboard onLogout={vi.fn()} />);

    await waitFor(() => expect(screen.getByText(/Welcome, Claire Bennett/i)).toBeInTheDocument());

    // Top horizontal navigation tabs & sidebar items (no OKRs)
    for (const label of ['DASHBOARD', 'Leave Management', 'Task Management', 'Accounts', 'HR', 'Projects', 'Attendance', 'Payroll', 'Approvals', 'IT', 'Departments', 'Crew']) {
      expect(screen.getAllByRole('button', { name: label }).length).toBeGreaterThanOrEqual(1);
    }
    expect(screen.queryByRole('button', { name: /OKR|Strategic Goals/i })).not.toBeInTheDocument();

    // Calendar & Right Rail (Profile, TODAY'S HOURS + Clock In, Pending Approvals)
    expect(screen.getByRole('grid', { name: 'Executive Calendar' })).toBeInTheDocument();
    expect(screen.getByText("TODAY'S HOURS")).toBeInTheDocument();
    expect(screen.getByText('0h 00m 00s')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clock In' }));
    expect(screen.getByRole('button', { name: 'Clock Out' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clock Out' }));
    window.localStorage.removeItem('bgg-ceo-session-CEO-001');

    // 1. Attendance Tab
    fireEvent.click(screen.getByRole('button', { name: 'Attendance' }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Attendance' })).toBeInTheDocument());
    expect(screen.getByText('Download report')).toBeInTheDocument();
    expect(screen.getByText('Checked In Today')).toBeInTheDocument();

    // 2. Payroll Tab
    fireEvent.click(screen.getByRole('button', { name: 'Payroll' }));
    await waitFor(() => expect(screen.getByText(/Financial & Payroll Analytics/i)).toBeInTheDocument());
    expect(screen.getByText(/BRIGHT GRID AI INSIGHTS/i)).toBeInTheDocument();
    expect(screen.getByText('PAY-2026-12')).toBeInTheDocument();

    // 3. HR Tab + Inspect Modal + Reporting Line Update
    fireEvent.click(screen.getByRole('button', { name: 'HR' }));
    await waitFor(() => expect(screen.getByText('Total headcount')).toBeInTheDocument());
    expect(screen.getByText('Alex Morgan')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Inspect' }));
    expect(screen.getByRole('dialog', { name: 'Employee Governance Profile' })).toBeInTheDocument();
    const mgrInput = screen.getByPlaceholderText('Enter new reporting manager name...');
    fireEvent.change(mgrInput, { target: { value: 'Claire Bennett' } });
    fireEvent.click(screen.getByRole('button', { name: 'Update Reporting Line' }));
    await waitFor(() => expect(mocks.updateReportingLine).toHaveBeenCalledWith(101, 'Claire Bennett'));

    // 4. IT Tab
    fireEvent.click(screen.getByRole('button', { name: 'IT' }));
    await waitFor(() => expect(screen.getByRole('heading', { name: /IT & Risk Escalation Dashboard/i })).toBeInTheDocument());
    expect(screen.getByText('Issues Breakdown')).toBeInTheDocument();
    expect(screen.getByText(/Gateway Latency Spike/)).toBeInTheDocument();
  }, 30000);

  it('safely renders PayrollInsightsSection even when finOversight or summaryCards contain missing fields', () => {
    render(
      <PayrollInsightsSection
        summaryCards={{}}
        deptAnalytics={[]}
        finOversight={{
          deptBudgets: [{ name: 'Engineering', annual_budget_usd: 500000, utilized_budget_usd: 220000 }],
        }}
        onNavigate={vi.fn()}
      />,
    );

    expect(screen.getByText(/Financial & Payroll Analytics/i)).toBeInTheDocument();
    expect(screen.getByText('Engineering')).toBeInTheDocument();
  });
});
