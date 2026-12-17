import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FinanceDashboard } from '../finance/FinanceDashboard';

describe('FinanceDashboard UI & Module Navigation', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders Finance overview cards and navigates to Payroll Management and Financial Reports', async () => {
    const user = userEvent.setup();

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/finance/overview')) {
        return new Response(
          JSON.stringify({
            profile: {
              full_name: 'Olivia Grant',
              employee_code: 'BGG-FIN-0041',
              designation: 'Director of Corporate Finance',
              currentDate: '2026-12-13',
            },
            summaryCards: {
              totalRevenue: 156600,
              totalExpenses: 1200,
              availableBudget: 287600,
              monthlyExpenses: 400,
              pendingPayments: 0,
              completedPayments: 1,
              pendingSalaryProcessing: 0,
              payrollCompleted: 1,
              outstandingInvoices: 1,
              budgetUtilizationPct: 61,
              financialTransactions: 1,
              upcomingObligations: 2,
            },
            deptBudgets: [{ department_id: 1, name: 'Engineering & AI Platform', annual_budget_usd: 480000, utilized_budget_usd: 312400 }],
            notifications: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/api/finance/payroll')) {
        return new Response(
          JSON.stringify({
            cycles: [{ id: 1, cycle_code: 'PAY-2026-11', pay_month: 11, pay_year: 2026, status: 'Paid', total_gross_usd: 17400, total_net_usd: 14550, payment_reference: 'ACH-BATCH-2026-PREV' }],
            salaries: [],
            records: [],
            hrCoordRequests: [],
            employees: [{ id: 1, employee_code: 'BGG-EMP-1042', full_name: 'Alex Morgan' }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    });

    render(<FinanceDashboard onLogout={vi.fn()} />);

    expect(await screen.findByText(/Welcome, Olivia Grant/i)).toBeInTheDocument();
    expect(screen.getByText('Total Company Revenue')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Payroll Management' }));
    await waitFor(() => {
      expect(screen.getByText('PAY-2026-11')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Financial Reports' }));
    await waitFor(() => {
      expect(screen.getByText('Authorized Financial Reports Export')).toBeInTheDocument();
    });
  });
});
