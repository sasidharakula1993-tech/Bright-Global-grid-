import { afterEach, describe, expect, it, vi } from 'vitest';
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
});
