import { createClient, type User as SupabaseAuthUser } from '@supabase/supabase-js';
import type { AppEnv } from '../config/env.js';

export interface SupabaseAuthGatewayUser {
  id: string;
  email: string;
  provider: string;
  emailConfirmedAt: string | null;
  lastSignInAt: string | null;
  bannedUntil?: string | null;
  appMetadata?: Record<string, unknown>;
  userMetadata?: Record<string, unknown>;
}

export interface SupabaseAuthGateway {
  readonly enabled: boolean;
  signInWithPassword(email: string, password: string): Promise<{
    user: SupabaseAuthGatewayUser | null;
    accessToken?: string;
    errorMessage?: string;
  }>;
  getUser(accessToken: string): Promise<SupabaseAuthGatewayUser | null>;
  createUser(input: {
    id?: string;
    email: string;
    password: string;
    emailConfirm: boolean;
    userMetadata?: Record<string, unknown>;
    appMetadata?: Record<string, unknown>;
  }): Promise<SupabaseAuthGatewayUser>;
  inviteUserByEmail(
    email: string,
    options?: { data?: Record<string, unknown>; redirectTo?: string },
  ): Promise<SupabaseAuthGatewayUser>;
  generateRecoveryLink(email: string, redirectTo?: string): Promise<{ actionLink?: string }>;
  resetPasswordForEmail(email: string, redirectTo?: string): Promise<void>;
  updateUserPassword(supabaseAuthUserId: string, newPassword: string): Promise<void>;
  banUser(supabaseAuthUserId: string, durationHours?: number): Promise<void>;
  unbanUser(supabaseAuthUserId: string): Promise<void>;
  deleteUser(supabaseAuthUserId: string): Promise<void>;
  listUsers(page?: number, perPage?: number): Promise<SupabaseAuthGatewayUser[]>;
}

function mapSupabaseUser(user: SupabaseAuthUser): SupabaseAuthGatewayUser {
  const appMeta = (user.app_metadata ?? {}) as Record<string, unknown>;
  return {
    id: user.id,
    email: (user.email ?? '').toLowerCase(),
    provider: typeof appMeta.provider === 'string' ? appMeta.provider : 'email',
    emailConfirmedAt: user.email_confirmed_at ?? null,
    lastSignInAt: user.last_sign_in_at ?? null,
    bannedUntil: (user as unknown as { banned_until?: string | null }).banned_until ?? null,
    appMetadata: appMeta,
    userMetadata: (user.user_metadata ?? {}) as Record<string, unknown>,
  };
}

export function createSupabaseAuthGateway(env: Pick<AppEnv, 'SUPABASE_URL' | 'SUPABASE_ANON_KEY' | 'SUPABASE_SERVICE_ROLE_KEY'>): SupabaseAuthGateway | null {
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY || !env.SUPABASE_SERVICE_ROLE_KEY) {
    return null;
  }

  const timedFetch: typeof fetch = async (input, init) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12_000);
    if (init?.signal) {
      if (init.signal.aborted) controller.abort();
      else init.signal.addEventListener('abort', () => controller.abort(), { once: true });
    }
    try {
      return await fetch(input, { ...init, signal: controller.signal });
    } finally {
      clearTimeout(timeout);
    }
  };

  const clientOptions = {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
    global: {
      fetch: timedFetch,
    },
  };

  const publicClient = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, clientOptions);
  const adminClient = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, clientOptions);

  return {
    enabled: true,

    async signInWithPassword(email, password) {
      try {
        const { data, error } = await publicClient.auth.signInWithPassword({ email, password });
        if (error || !data.user) {
          return { user: null, errorMessage: error?.message ?? 'Invalid Supabase credentials.' };
        }
        return {
          user: mapSupabaseUser(data.user),
          accessToken: data.session?.access_token,
        };
      } catch (err) {
        return {
          user: null,
          errorMessage: err instanceof Error ? err.message : 'Supabase authentication request failed.',
        };
      }
    },

    async getUser(accessToken) {
      try {
        const { data, error } = await publicClient.auth.getUser(accessToken);
        if (error || !data.user) return null;
        return mapSupabaseUser(data.user);
      } catch {
        return null;
      }
    },

    async createUser(input) {
      const { data, error } = await adminClient.auth.admin.createUser({
        ...(input.id ? { id: input.id } : {}),
        email: input.email,
        password: input.password,
        email_confirm: input.emailConfirm,
        user_metadata: input.userMetadata ?? {},
        app_metadata: input.appMetadata ?? {},
      });
      if (error || !data.user) {
        throw new Error(error?.message ?? 'Failed to provision user in Supabase Auth.');
      }
      return mapSupabaseUser(data.user);
    },

    async inviteUserByEmail(email, options) {
      const { data, error } = await adminClient.auth.admin.inviteUserByEmail(email, {
        data: options?.data,
        redirectTo: options?.redirectTo,
      });
      if (error || !data.user) {
        throw new Error(error?.message ?? 'Failed to invite user via Supabase Auth.');
      }
      return mapSupabaseUser(data.user);
    },

    async generateRecoveryLink(email, redirectTo) {
      const { data, error } = await adminClient.auth.admin.generateLink({
        type: 'recovery',
        email,
        options: redirectTo ? { redirectTo } : undefined,
      });
      if (error) {
        throw new Error(error.message);
      }
      return { actionLink: data?.properties?.action_link };
    },

    async resetPasswordForEmail(email, redirectTo) {
      const { error } = await publicClient.auth.resetPasswordForEmail(
        email,
        redirectTo ? { redirectTo } : undefined,
      );
      if (error) {
        throw new Error(error.message);
      }
    },

    async updateUserPassword(supabaseAuthUserId, newPassword) {
      const { error } = await adminClient.auth.admin.updateUserById(supabaseAuthUserId, {
        password: newPassword,
      });
      if (error) {
        throw new Error(error.message);
      }
    },

    async banUser(supabaseAuthUserId, durationHours = 876000) {
      const { error } = await adminClient.auth.admin.updateUserById(supabaseAuthUserId, {
        ban_duration: `${durationHours}h`,
      });
      if (error) {
        throw new Error(error.message);
      }
    },

    async unbanUser(supabaseAuthUserId) {
      const { error } = await adminClient.auth.admin.updateUserById(supabaseAuthUserId, {
        ban_duration: 'none',
      });
      if (error) {
        throw new Error(error.message);
      }
    },

    async deleteUser(supabaseAuthUserId) {
      const { error } = await adminClient.auth.admin.deleteUser(supabaseAuthUserId);
      if (error) {
        throw new Error(error.message);
      }
    },

    async listUsers(page = 1, perPage = 100) {
      const { data, error } = await adminClient.auth.admin.listUsers({ page, perPage });
      if (error) {
        throw new Error(error.message);
      }
      return (data?.users ?? []).map(mapSupabaseUser);
    },
  };
}
