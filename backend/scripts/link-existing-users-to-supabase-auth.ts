import 'dotenv/config';
import crypto from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { loadEnv } from '../src/config/env.js';
import { createSupabaseAuthGateway } from '../src/services/supabaseAuthClient.js';

interface CliOptions {
  execute: boolean;
  confirmedFlag: boolean;
  mode: 'confirmed' | 'invited';
}

function parseCliArgs(argv: string[]): CliOptions {
  const execute = argv.includes('--execute');
  const confirmedFlag = argv.includes('--confirm-supabase-auth-link');
  const modeArg = argv.find((a) => a.startsWith('--mode='));
  const rawMode = modeArg ? modeArg.split('=')[1] : 'confirmed';
  const mode = rawMode === 'invited' ? 'invited' : 'confirmed';
  return { execute, confirmedFlag, mode };
}

async function run() {
  const opts = parseCliArgs(process.argv.slice(2));
  const env = loadEnv();
  const gateway = createSupabaseAuthGateway(env);

  if (!gateway) {
    throw new Error(
      'Missing SUPABASE_URL, SUPABASE_ANON_KEY, or SUPABASE_SERVICE_ROLE_KEY in backend/.env. Configure them locally before running this script.',
    );
  }

  if (opts.execute && !opts.confirmedFlag) {
    throw new Error('Safety guard: --execute requires --confirm-supabase-auth-link to perform live mutations.');
  }

  const prisma = new PrismaClient();
  try {
    const [dbUsers, sbUsers] = await Promise.all([
      prisma.user.findMany({
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          email: true,
          supabaseAuthUserId: true,
          role: true,
          isActive: true,
          status: true,
          employee: { select: { employeeCode: true, fullName: true } },
          userRoles: { select: { role: { select: { name: true } } } },
        },
      }),
      gateway.listUsers(1, 500),
    ]);

    const sbByEmail = new Map(sbUsers.map((u) => [u.email.toLowerCase(), u]));
    const summary: Array<Record<string, unknown>> = [];

    for (const u of dbUsers) {
      const email = u.email.trim().toLowerCase();
      const existingSb = sbByEmail.get(email);
      const assignedRole = u.userRoles[0]?.role.name ?? u.role.toUpperCase();

      if (!opts.execute) {
        summary.push({
          companyUserId: u.id,
          email,
          assignedRole,
          currentLink: u.supabaseAuthUserId,
          supabaseMatch: existingSb?.id ?? null,
          plannedAction: u.supabaseAuthUserId
            ? 'ALREADY_LINKED'
            : existingSb
              ? 'LINK_EXISTING_SUPABASE_UUID'
              : opts.mode === 'invited'
                ? 'INVITE_VIA_SUPABASE_ADMIN'
                : 'CREATE_CONFIRMED_AND_QUEUE_RECOVERY',
        });
        continue;
      }

      if (u.supabaseAuthUserId) {
        summary.push({ email, status: 'SKIPPED_ALREADY_LINKED', supabaseAuthUserId: u.supabaseAuthUserId });
        continue;
      }

      let linkedSbUser = existingSb;
      if (!linkedSbUser) {
        if (opts.mode === 'invited') {
          linkedSbUser = await gateway.inviteUserByEmail(email, {
            data: {
              full_name: u.employee?.fullName ?? email,
              employee_code: u.employee?.employeeCode ?? '',
            },
            redirectTo: env.PASSWORD_RESET_REDIRECT_URL || undefined,
          });
        } else {
          const ephemeralSecret = crypto.randomBytes(32).toString('base64url');
          linkedSbUser = await gateway.createUser({
            id: u.id,
            email,
            password: `${ephemeralSecret}!A1`,
            emailConfirm: true,
            userMetadata: {
              full_name: u.employee?.fullName ?? email,
              employee_code: u.employee?.employeeCode ?? '',
            },
            appMetadata: {
              company_user_id: u.id,
              assigned_role: assignedRole,
            },
          });
          await gateway.generateRecoveryLink(email, env.PASSWORD_RESET_REDIRECT_URL || undefined);
        }
      }

      await prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: u.id },
          data: {
            supabaseAuthUserId: linkedSbUser!.id,
            authProvider: 'email',
            emailConfirmedAt: linkedSbUser!.emailConfirmedAt ? new Date(linkedSbUser!.emailConfirmedAt) : null,
          },
        });
        await tx.auditLog.create({
          data: {
            userId: u.id,
            actorUserId: u.id,
            action: 'SUPABASE_AUTH_IDENTITY_LINKED',
            entityType: 'user',
            entityId: u.id,
            details: { mode: opts.mode, supabaseAuthUserId: linkedSbUser!.id },
            detailsJson: { mode: opts.mode, supabaseAuthUserId: linkedSbUser!.id },
            ipAddress: '127.0.0.1',
          },
        });
      });

      summary.push({
        companyUserId: u.id,
        email,
        status: 'LINKED',
        supabaseAuthUserId: linkedSbUser.id,
        confirmation: linkedSbUser.emailConfirmedAt ? 'Confirmed' : 'Pending',
      });
    }

    console.log(
      JSON.stringify(
        {
          dryRun: !opts.execute,
          mode: opts.mode,
          totalUsersInspected: dbUsers.length,
          results: summary,
        },
        null,
        2,
      ),
    );
  } finally {
    await prisma.$disconnect();
  }
}

run().catch((err) => {
  console.error('[Link Existing Users Failed]:', err instanceof Error ? err.message : err);
  process.exit(1);
});
