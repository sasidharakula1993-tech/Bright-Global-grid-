export type EntityId = number | string;

export const SESSION_EXPIRED_EVENT = 'bgg:session-expired';

const rawBase =
  (typeof import.meta !== 'undefined' && (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_API_BASE_URL) ||
  '';

export const API_BASE_URL = rawBase.replace(/\/+$/, '');

export function buildApiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return API_BASE_URL ? `${API_BASE_URL}${normalized}` : normalized;
}

export class ApiClientError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
  }
}

export interface ApiRequestOptions extends RequestInit {
  timeoutMs?: number;
  skipAuthExpiredEvent?: boolean;
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const { timeoutMs = 20000, skipAuthExpiredEvent = false, signal: callerSignal, headers, ...rest } = options;

  const controller = new AbortController();
  let timedOut = false;
  const timer =
    typeof setTimeout === 'function' && timeoutMs > 0
      ? setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, timeoutMs)
      : undefined;

  if (callerSignal) {
    if (callerSignal.aborted) {
      controller.abort();
    } else {
      callerSignal.addEventListener('abort', () => controller.abort(), { once: true });
    }
  }

  try {
    const response = await fetch(buildApiUrl(path), {
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(headers ?? {}),
      },
      signal: controller.signal,
      ...rest,
    });

    const contentType = response.headers.get('content-type') ?? '';
    const data = contentType.includes('application/json') ? await response.json().catch(() => null) : null;

    if (!response.ok) {
      const msg =
        (data as { message?: string; error?: { message?: string; code?: string } } | null)?.message ||
        (data as { error?: { message?: string } } | null)?.error?.message ||
        `Request failed (${response.status})`;
      const code = (data as { error?: { code?: string } } | null)?.error?.code;

      if (response.status === 401 && !skipAuthExpiredEvent && !path.startsWith('/api/auth/login') && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT, { detail: { path, message: msg } }));
      }

      throw new ApiClientError(msg, response.status, code);
    }

    return data as T;
  } catch (err) {
    if (timedOut) {
      throw new ApiClientError('Request timed out. Please verify the Bright Grid Global backend server is reachable.', 408, 'REQUEST_TIMEOUT');
    }
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
