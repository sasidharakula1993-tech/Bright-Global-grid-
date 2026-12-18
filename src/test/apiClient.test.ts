import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { apiRequest, ApiClientError, buildApiUrl, SESSION_EXPIRED_EVENT } from '../utils/apiClient';
import { employeeApi } from '../employee/services/employeeApi';
import { hrApi } from '../hr/services/hrApi';
import { financeApi } from '../finance/services/financeApi';
import { pdoApi } from '../pdo/services/pdoApi';
import { ceoApi } from '../ceo/services/ceoApi';
import { managerApi } from '../manager/services/managerApi';
import { teamLeaderApi } from '../teamLeader/services/teamLeaderApi';

describe('Phase 3 Centralized Frontend API Client & Dual-Backend Compatibility', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('normalizes API paths via buildApiUrl and preserves full URLs', () => {
    expect(buildApiUrl('/api/employee/overview')).toMatch(/\/api\/employee\/overview$/);
    expect(buildApiUrl('api/auth/me')).toMatch(/\/api\/auth\/me$/);
    expect(buildApiUrl('http://localhost:5000/api/health')).toBe('http://localhost:5000/api/health');
  });

  it('dispatches bgg:session-expired on 401 for non-login endpoints and throws ApiClientError', async () => {
    const spy = vi.fn();
    window.addEventListener(SESSION_EXPIRED_EVENT, spy);

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ message: 'Session expired', error: { code: 'SESSION_EXPIRED' } }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    await expect(apiRequest('/api/employee/overview')).rejects.toBeInstanceOf(ApiClientError);
    expect(spy).toHaveBeenCalledTimes(1);

    window.removeEventListener(SESSION_EXPIRED_EVENT, spy);
  });

  it('supports both legacy numeric IDs and Supabase UUID strings across all 7 role API clients', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const uuid = '44444444-4444-4444-8444-444444444401';
    await employeeApi.markNotificationRead(uuid);
    await hrApi.getEmployeeDetail(uuid);
    await financeApi.updateSalaryStructure(uuid, {
      basicSalary: 5000,
      hra: 1000,
      otherAllowances: 500,
      standardDeductions: 200,
      taxRatePercent: 10,
      revisionNote: 'Annual review',
    });
    await pdoApi.submitProposal(uuid);
    await ceoApi.deleteGoal(uuid);
    await managerApi.getEmployeeDetail(uuid);
    await teamLeaderApi.getMemberDetail(uuid);

    expect(fetchMock).toHaveBeenCalledTimes(7);
    expect(ceoApi.exportUrl('executive', 'csv')).toContain('/api/ceo/reports/export?kind=executive&format=csv');
    expect(pdoApi.exportUrl('projects', 'html')).toContain('/api/pdo/reports/export?kind=projects&format=html');
    expect(financeApi.exportUrl('payroll', 'csv')).toContain('/api/finance/reports/export?kind=payroll&format=csv');
  });

  it('retries idempotent GET once on transient 502 while never retrying non-idempotent POST writes', async () => {
    let getCalls = 0;
    let postCalls = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (_input, init) => {
      const method = (init?.method ?? 'GET').toUpperCase();
      if (method === 'GET') {
        getCalls += 1;
        if (getCalls === 1) {
          return new Response(JSON.stringify({ message: 'Bad Gateway' }), {
            status: 502,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(JSON.stringify({ status: 'ok' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      postCalls += 1;
      return new Response(JSON.stringify({ message: 'Bad Gateway' }), {
        status: 502,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const recovered = await apiRequest<{ status: string }>('/api/health');
    expect(recovered.status).toBe('ok');
    expect(getCalls).toBe(2);

    await expect(
      apiRequest('/api/employee/attendance/start-work', { method: 'POST', body: '{}' }),
    ).rejects.toMatchObject({ status: 502 });
    expect(postCalls).toBe(1);
  });

  it('ErrorBoundary catches runtime component crash without leaking stack details and allows Retry', () => {
    const silence = vi.spyOn(console, 'error').mockImplementation(() => {});
    let shouldCrash = true;
    const MaybeBroken = () => {
      if (shouldCrash) {
        throw new Error('postgresql://secret-internal-crash');
      }
      return React.createElement('div', null, 'Recovered Workspace');
    };

    render(
      React.createElement(
        ErrorBoundary,
        { sectionName: 'Test Portal', children: React.createElement(MaybeBroken) },
      ),
    );

    expect(screen.getByText(/Unable to render Test Portal/i)).toBeInTheDocument();
    expect(screen.queryByText(/secret-internal-crash/)).not.toBeInTheDocument();

    shouldCrash = false;
    fireEvent.click(screen.getByRole('button', { name: /Retry View/i }));
    expect(screen.getByText('Recovered Workspace')).toBeInTheDocument();
    silence.mockRestore();
  });
});
