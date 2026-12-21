import type { NotificationType, Prisma, PrismaClient } from '@prisma/client';
import { getPrisma } from '../config/prisma.js';
import { emitToUser } from '../realtime/socket.js';

type DbClient = PrismaClient | Prisma.TransactionClient;

export interface CreateNotificationInput {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  titleTa?: string;
  bodyTa?: string;
  entityType?: string;
  entityId?: string;
  actionUrl?: string;
}

export async function createNotification(
  input: CreateNotificationInput,
  db: DbClient = getPrisma(),
) {
  const notif = await db.notification.create({
    data: {
      userId: input.userId,
      type: input.type,
      title: input.title,
      body: input.body,
      titleTa: input.titleTa ?? null,
      bodyTa: input.bodyTa ?? null,
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
      actionUrl: input.actionUrl ?? null,
    },
  });

  emitToUser(input.userId, 'notification:new', {
    id: notif.id,
    type: notif.type,
    title: notif.title,
    body: notif.body,
    entityType: notif.entityType,
    entityId: notif.entityId,
    actionUrl: notif.actionUrl,
    isRead: notif.isRead,
    createdAt: notif.createdAt,
  });

  return notif;
}
