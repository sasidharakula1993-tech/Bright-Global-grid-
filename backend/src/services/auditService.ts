import type { Prisma, PrismaClient } from '@prisma/client';

export interface AuditWriteParams {
  userId?: string | null;
  employeeId?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  details?: Record<string, unknown>;
  ipAddress?: string;
}

export interface AuditPrismaClient {
  auditLog: {
    create(args: any): Promise<unknown>;
  };
}

export async function writeAuditLog(
  prisma: PrismaClient | AuditPrismaClient,
  params: AuditWriteParams,
): Promise<void> {
  const detailsJson = (params.details ?? {}) as Prisma.InputJsonValue;
  await (prisma as AuditPrismaClient).auditLog.create({
    data: {
      userId: params.userId ?? null,
      actorUserId: params.userId ?? null,
      employeeId: params.employeeId ?? null,
      action: params.action,
      entityType: params.entityType,
      entityId: String(params.entityId),
      details: detailsJson,
      detailsJson,
      ipAddress: params.ipAddress ?? '127.0.0.1',
    },
  });
}
