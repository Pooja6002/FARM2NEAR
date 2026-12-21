import type { Server as HttpServer } from 'node:http';
import { Server as SocketIOServer, type Socket } from 'socket.io';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { getPrisma } from '../config/prisma.js';
import { verifyAccessToken } from '../utils/jwt.js';

let ioInstance: SocketIOServer | null = null;

interface AuthedSocket extends Socket {
  userId?: string;
  userRole?: string;
}

export function initSocketServer(httpServer: HttpServer): SocketIOServer {
  const io = new SocketIOServer(httpServer, {
    path: '/socket.io',
    cors: {
      origin: env.allowedOrigins,
      credentials: true,
    },
  });

  io.use(async (socket: AuthedSocket, next) => {
    try {
      const token =
        (typeof socket.handshake.auth?.token === 'string' && socket.handshake.auth.token) ||
        (typeof socket.handshake.headers.authorization === 'string' &&
        socket.handshake.headers.authorization.startsWith('Bearer ')
          ? socket.handshake.headers.authorization.slice(7).trim()
          : '');
      if (!token) {
        next(new Error('UNAUTHORIZED'));
        return;
      }
      const payload = verifyAccessToken(token);
      const user = await getPrisma().user.findFirst({
        where: { id: payload.sub, deletedAt: null },
        select: { id: true, role: true, tokenVersion: true, accountStatus: true },
      });
      if (
        !user ||
        user.tokenVersion !== payload.tv ||
        user.accountStatus === 'SUSPENDED' ||
        user.accountStatus === 'DEACTIVATED'
      ) {
        next(new Error('UNAUTHORIZED'));
        return;
      }
      socket.userId = user.id;
      socket.userRole = user.role;
      next();
    } catch {
      next(new Error('UNAUTHORIZED'));
    }
  });

  io.on('connection', (socket: AuthedSocket) => {
    if (!socket.userId) {
      socket.disconnect(true);
      return;
    }

    // Server-assigned rooms only (never trust client-sent userId rooms).
    void socket.join(`user:${socket.userId}`);
    if (socket.userRole === 'ADMIN') {
      void socket.join('role:ADMIN');
    }

    socket.on('order:watch', async (orderId: unknown) => {
      if (typeof orderId !== 'string' || orderId.length < 30) return;
      const order = await getPrisma().order.findUnique({
        where: { id: orderId },
        select: { buyerId: true, farmer: { select: { userId: true } } },
      });
      if (
        order &&
        (order.buyerId === socket.userId ||
          order.farmer.userId === socket.userId ||
          socket.userRole === 'ADMIN')
      ) {
        void socket.join(`order:${orderId}`);
      }
    });

    socket.on('negotiation:watch', async (negotiationId: unknown) => {
      if (typeof negotiationId !== 'string' || negotiationId.length < 30) return;
      const neg = await getPrisma().negotiation.findUnique({
        where: { id: negotiationId },
        select: { buyerId: true, farmer: { select: { userId: true } } },
      });
      if (
        neg &&
        (neg.buyerId === socket.userId ||
          neg.farmer.userId === socket.userId ||
          socket.userRole === 'ADMIN')
      ) {
        void socket.join(`negotiation:${negotiationId}`);
      }
    });

    logger.debug({ userId: socket.userId, socketId: socket.id }, 'Socket connected');
  });

  ioInstance = io;
  return io;
}

export function getIO(): SocketIOServer | null {
  return ioInstance;
}

export function emitToUser(userId: string, event: string, data: unknown): void {
  ioInstance?.to(`user:${userId}`).emit(event, {
    occurredAt: new Date().toISOString(),
    data,
  });
}

export function emitToRoom(room: string, event: string, data: unknown): void {
  ioInstance?.to(room).emit(event, {
    occurredAt: new Date().toISOString(),
    data,
  });
}
