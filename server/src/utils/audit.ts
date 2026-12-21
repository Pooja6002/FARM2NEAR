import type { Prisma, PrismaClient, Role } from '@prisma/client';
import type { Request } from 'express';
import { getPrisma } from '../config/prisma.js';

type DbClient = PrismaClient | Prisma.TransactionClient;

export interface AuditLogInput {
  actorId?: string | null;
  actorRole?: Role | null;
  action: string;
  entityType: string;
  entityId: string;
  beforeState?: unknown;
  afterState?: unknown;
  req?: Request;
}

export async function writeAuditLog(input: AuditLogInput, db: DbClient = getPrisma()): Promise<void> {
  const reqId = input.req ? (input.req as Request & { id?: unknown }).id : undefined;
  await db.auditLog.create({
    data: {
      actorId: input.actorId ?? null,
      actorRole: input.actorRole ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      beforeState: input.beforeState !== undefined ? (input.beforeState as Prisma.InputJsonValue) : undefined,
      afterState: input.afterState !== undefined ? (input.afterState as Prisma.InputJsonValue) : undefined,
      ipAddress: input.req?.ip ?? null,
      userAgent: input.req?.headers['user-agent']?.slice(0, 500) ?? null,
      requestId: reqId ? String(reqId) : null,
    },
  });
}
