import { z } from 'zod';

const postgresUriSchema = z
  .string()
  .min(1, 'PostgreSQL connection string is required')
  .refine((val) => val.startsWith('postgres://') || val.startsWith('postgresql://'), {
    message: 'Must be a valid PostgreSQL URI (postgresql:// or postgres://)',
  });

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  DATABASE_URL: postgresUriSchema,
  DIRECT_URL: postgresUriSchema.optional(),
  SUPABASE_URL: z.string().url().optional().or(z.literal('')),
  SUPABASE_ANON_KEY: z.string().optional().default(''),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional().default(''),
  AUTH_PROVIDER: z.enum(['hybrid', 'supabase', 'local']).default('hybrid'),
  PASSWORD_RESET_REDIRECT_URL: z.string().url().optional().or(z.literal('')),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters for secure signing'),
  JWT_EXPIRES_IN: z.string().default('12h'),
  COOKIE_NAME: z.string().min(1).default('bgg_v1_session'),
  COOKIE_SECURE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  CORS_ORIGIN: z.string().min(1).default('http://localhost:5173'),
});

export type AppEnv = z.infer<typeof EnvSchema>;

export function loadEnv(source: Record<string, string | undefined> = process.env): AppEnv {
  const parsed = EnvSchema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid backend environment configuration: ${issues}`);
  }
  return parsed.data;
}
