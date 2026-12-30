import { afterEach, describe, expect, it, vi } from 'vitest';
import { authenticateUser, requestPasswordReset } from '../services/authService';

describe('authService role verification & error handling', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('blocks privilege escalation if backend assignedRole differs from requestedRole', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          user: {
            id: 'emp-102',
            name: 'Jordan Lee',
            email: 'jordan@brightgridglobal.com',
            assignedRole: 'employee',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const result = await authenticateUser({
      email: 'jordan@brightgridglobal.com',
      password: 'Password123!',
      rememberMe: true,
      requestedRole: 'ceo',
    });

    expect(result.status).toBe('error');
    if (result.status === 'error') {
      expect(result.code).toBe('ROLE_MISMATCH');
      expect(result.assignedRole).toBe('employee');
      expect(result.message).toContain('Employee');
      expect(result.message).toContain('CEO');
    }
  });

  it('returns verified dashboard target when backend confirms assignedRole', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          user: {
            id: 'pdo-04',
            name: 'Priya Nair',
            email: 'priya@brightgridglobal.com',
            assignedRole: 'pdo',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const result = await authenticateUser({
      email: 'priya@brightgridglobal.com',
      password: 'Password123!',
      rememberMe: false,
      requestedRole: 'pdo',
    });

    expect(result.status).toBe('authenticated');
    if (result.status === 'authenticated') {
      expect(result.verifiedDashboardTitle).toBe('PDO Dashboard');
      expect(result.verifiedDashboardPath).toBe('/dashboard/pdo');
    }
  });

  it('authenticates using email and password only and resolves dashboard from backend assignedRole', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          user: {
            id: 'ceo-01',
            name: 'Claire Bennett',
            email: 'ceo@brightgridglobal.com',
            assignedRole: 'ceo',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const result = await authenticateUser({
      email: 'ceo@brightgridglobal.com',
      password: 'Executive@2026',
      rememberMe: true,
    });

    expect(result.status).toBe('authenticated');
    if (result.status === 'authenticated') {
      expect(result.verifiedDashboardTitle).toBe('CEO Dashboard');
      expect(result.verifiedDashboardPath).toBe('/dashboard/ceo');
    }
  });

  it('surfaces invalid credentials on 401 without faking success', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({ message: 'Invalid email address or password.' }),
        { status: 401, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const result = await authenticateUser({
      email: 'user@brightgridglobal.com',
      password: 'WrongPassword1',
      rememberMe: true,
      requestedRole: 'hr',
    });

    expect(result).toEqual({
      status: 'error',
      code: 'INVALID_CREDENTIALS',
      message: 'Invalid email address or password.',
    });
  });

  it('surfaces network error cleanly when backend is unreachable', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Failed to fetch'));

    const result = await authenticateUser({
      email: 'user@brightgridglobal.com',
      password: 'Password123!',
      rememberMe: true,
      requestedRole: 'employee',
    });

    expect(result.status).toBe('error');
    if (result.status === 'error') {
      expect(result.code).toBe('NETWORK_ERROR');
    }
  });

  it('submits forgot password requests to backend endpoint', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({ message: 'Reset instructions sent.' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const res = await requestPasswordReset('hr@brightgridglobal.com');
    expect(res).toEqual({
      status: 'sent',
      message: 'Reset instructions sent.',
    });
  });
});
