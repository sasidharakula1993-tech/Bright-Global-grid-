import { ROLE_MAP, normalizeRoleId } from '../constants/roles';
import type {
  ForgotPasswordResult,
  LoginApiResponse,
  LoginCredentials,
  LoginResult,
} from '../types/auth';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');

function buildEndpoint(path: string): string {
  return API_BASE_URL ? `${API_BASE_URL}${path}` : path;
}

async function parseJsonSafely(response: Response): Promise<Record<string, unknown> | null> {
  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().includes('application/json')) {
    return null;
  }
  try {
    return (await response.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/**
 * Authenticates credentials against the backend API and verifies the assigned role.
 * The client-selected `requestedRole` is strictly treated as a requested login role;
 * authorization is determined exclusively by the backend-verified `assignedRole`.
 */
export async function authenticateUser(
  credentials: LoginCredentials,
): Promise<LoginResult> {
  const endpoint = buildEndpoint('/api/auth/login');

  const controller = new AbortController();
  const timeout = typeof setTimeout === 'function' ? setTimeout(() => controller.abort(), 25_000) : undefined;
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      credentials: 'include',
      signal: controller.signal,
      body: JSON.stringify({
        email: credentials.email.trim(),
        password: credentials.password,
        rememberMe: credentials.rememberMe,
        ...(credentials.requestedRole ? { requestedRole: credentials.requestedRole } : {}),
      }),
    });
  } catch (err) {
    const timedOut = err instanceof DOMException && err.name === 'AbortError';
    return {
      status: 'error',
      code: 'NETWORK_ERROR',
      message: timedOut
        ? 'Authentication request timed out. Please retry in a moment.'
        : 'Unable to reach the authentication server. Please verify your network connection or backend API service.',
    };
  } finally {
    if (timeout) clearTimeout(timeout);
  }

  const payload = await parseJsonSafely(response);
  const serverMessage =
    typeof payload?.message === 'string' && payload.message.trim()
      ? payload.message
      : undefined;

  if (!response.ok) {
    if (response.status === 401) {
      return {
        status: 'error',
        code: 'INVALID_CREDENTIALS',
        message: serverMessage ?? 'Invalid email address or password.',
      };
    }

    if (response.status === 403) {
      const assigned = normalizeRoleId(payload?.assignedRole);
      return {
        status: 'error',
        code: 'ROLE_MISMATCH',
        assignedRole: assigned ?? undefined,
        message:
          serverMessage ??
          'Access denied for the requested role. Your account lacks permission for this portal.',
      };
    }

    return {
      status: 'error',
      code: 'SERVER_ERROR',
      message:
        serverMessage ??
        `Authentication service error (HTTP ${response.status}). Please contact your system administrator.`,
    };
  }

  const data = payload as Partial<LoginApiResponse> | null;
  const userRecord = data?.user;
  const verifiedRole = normalizeRoleId(userRecord?.assignedRole);

  if (!userRecord || !verifiedRole) {
    return {
      status: 'error',
      code: 'SERVER_ERROR',
      message:
        'Authentication response did not include a valid backend-verified role. Sign-in aborted for security.',
    };
  }

  // If a client explicitly specified a requestedRole, verify it matches the backend-verified role.
  if (credentials.requestedRole && verifiedRole !== credentials.requestedRole) {
    const requestedMeta = ROLE_MAP[credentials.requestedRole];
    const verifiedMeta = ROLE_MAP[verifiedRole];
    return {
      status: 'error',
      code: 'ROLE_MISMATCH',
      assignedRole: verifiedRole,
      message: `Role verification failed: your account is assigned to ${verifiedMeta.label}, not ${requestedMeta.label}. Please select ${verifiedMeta.label} to continue.`,
    };
  }

  const targetDashboard = ROLE_MAP[verifiedRole];

  return {
    status: 'authenticated',
    user: {
      id: String(userRecord.id ?? ''),
      name: String(userRecord.name ?? userRecord.email ?? credentials.email),
      email: String(userRecord.email ?? credentials.email.trim()),
      assignedRole: verifiedRole,
    },
    ...(credentials.requestedRole ? { requestedRole: credentials.requestedRole } : {}),
    verifiedDashboardPath: targetDashboard.dashboardPath,
    verifiedDashboardTitle: targetDashboard.dashboardTitle,
    message:
      data?.message ??
      `Authenticated as ${targetDashboard.label}. Redirecting to ${targetDashboard.dashboardTitle}...`,
  };
}

export async function requestPasswordReset(
  email: string,
): Promise<ForgotPasswordResult> {
  const endpoint = buildEndpoint('/api/auth/forgot-password');

  const controller = new AbortController();
  const timeout = typeof setTimeout === 'function' ? setTimeout(() => controller.abort(), 25_000) : undefined;
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      signal: controller.signal,
      body: JSON.stringify({ email: email.trim() }),
    });
  } catch (err) {
    const timedOut = err instanceof DOMException && err.name === 'AbortError';
    return {
      status: 'error',
      message: timedOut
        ? 'Password recovery request timed out. Please retry shortly.'
        : 'Unable to reach the password recovery service. Please verify the backend API is running.',
    };
  } finally {
    if (timeout) clearTimeout(timeout);
  }

  const payload = await parseJsonSafely(response);
  const serverMessage =
    typeof payload?.message === 'string' && payload.message.trim()
      ? payload.message
      : undefined;

  if (!response.ok) {
    return {
      status: 'error',
      message:
        serverMessage ??
        `Could not submit password recovery request (HTTP ${response.status}).`,
    };
  }

  return {
    status: 'sent',
    message:
      serverMessage ??
      'If an account matches that email, password reset instructions have been sent.',
  };
}
