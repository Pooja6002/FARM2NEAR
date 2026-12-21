import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { uuidSchema } from '@farm2near/shared';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { getPrisma } from '../../config/prisma.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import {
  createRazorpayOrder,
  verifyRazorpayCheckoutSignature,
  verifyRazorpayWebhookSignature,
} from '../../services/razorpay.service.js';
import { AppError } from '../../utils/apiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

export const paymentsRouter = Router();

// Mounted with express.raw() in app.ts BEFORE express.json()!
export async function razorpayWebhookHandler(req: Request, res: Response): Promise<void> {
  const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body ?? {}));
  const signature = String(req.headers['x-razorpay-signature'] ?? '');
  const prisma = getPrisma();

  const valid = verifyRazorpayWebhookSignature(rawBody, signature);
  if (!valid) {
    res.status(401).json({
      success: false,
      error: { code: 'INVALID_WEBHOOK_SIGNATURE', message: 'Webhook signature verification failed' },
    });
    return;
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawBody.toString('utf8'));
  } catch {
    res.status(400).json({ success: false, error: { code: 'INVALID_JSON', message: 'Malformed body' } });
    return;
  }

  const providerEventId =
    String(req.headers['x-razorpay-event-id'] ?? '') ||
    crypto.createHash('sha256').update(rawBody).digest('hex');
  const eventType = String(parsed.event ?? 'unknown');

  const existing = await prisma.webhookEventLog.findUnique({ where: { providerEventId } });
  if (existing) {
    res.status(200).json({ success: true, data: { deduplicated: true } });
    return;
  }

  const log = await prisma.webhookEventLog.create({
    data: {
      provider: 'RAZORPAY',
      providerEventId,
      eventType,
      signatureValid: true,
      payload: parsed as never,
      processingStatus: 'PENDING',
    },
  });

  try {
    const entity = ((parsed.payload as Record<string, unknown>)?.payment as Record<string, unknown>)
      ?.entity as Record<string, unknown> | undefined;
    const razorpayOrderId = entity?.order_id ? String(entity.order_id) : null;
    const razorpayPaymentId = entity?.id ? String(entity.id) : null;
    const amountPaise = typeof entity?.amount === 'number' ? entity.amount : null;

    if (razorpayOrderId) {
      const payment = await prisma.payment.findUnique({ where: { razorpayOrderId } });
      if (payment) {
        if (amountPaise !== null && Math.round(Number(payment.amount) * 100) !== amountPaise) {
          await prisma.webhookEventLog.update({
            where: { id: log.id },
            data: { processingStatus: 'FAILED', errorMessage: 'Amount mismatch', processedAt: new Date() },
          });
          res.status(400).json({
            success: false,
            error: { code: 'AMOUNT_MISMATCH', message: 'Payment amount does not match order' },
          });
          return;
        }
        if (eventType === 'payment.captured') {
          await prisma.$transaction([
            prisma.payment.update({
              where: { id: payment.id },
              data: {
                status: 'CAPTURED',
                razorpayPaymentId,
                signatureVerified: true,
                paidAt: new Date(),
              },
            }),
            prisma.order.update({
              where: { id: payment.orderId },
              data: { paymentStatus: 'CAPTURED' },
            }),
          ]);
        } else if (eventType === 'payment.failed') {
          await prisma.payment.update({
            where: { id: payment.id },
            data: { status: 'FAILED', failureReason: String(entity?.error_description ?? 'Failed') },
          });
        }
        await prisma.webhookEventLog.update({
          where: { id: log.id },
          data: {
            paymentId: payment.id,
            razorpayOrderId,
            razorpayPaymentId,
            processingStatus: 'PROCESSED',
            processedAt: new Date(),
          },
        });
      }
    }
    res.status(200).json({ success: true, data: { received: true } });
  } catch (err) {
    await prisma.webhookEventLog.update({
      where: { id: log.id },
      data: {
        processingStatus: 'FAILED',
        errorMessage: err instanceof Error ? err.message : 'Processing failed',
      },
    });
    res.status(500).json({ success: false, error: { code: 'WEBHOOK_ERROR', message: 'Processing failed' } });
  }
}

paymentsRouter.use(requireAuth);

paymentsRouter.post(
  '/razorpay/order',
  validate({ body: z.object({ orderId: uuidSchema }) }),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const order = await prisma.order.findFirst({
      where: { id: req.body.orderId, buyerId: req.user!.id },
      include: { payments: true },
    });
    if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found');
    const rzOrder = await createRazorpayOrder(Number(order.totalAmount), order.orderNumber);

    await prisma.payment.updateMany({
      where: { orderId: order.id },
      data: { razorpayOrderId: rzOrder.id },
    });

    res.status(200).json({ success: true, data: rzOrder });
  }),
);

paymentsRouter.post(
  '/razorpay/verify',
  validate({
    body: z.object({
      orderId: uuidSchema,
      razorpayOrderId: z.string().min(4),
      razorpayPaymentId: z.string().min(4),
      razorpaySignature: z.string().min(10),
    }),
  }),
  asyncHandler(async (req, res) => {
    if (!env.capabilities.razorpayConfigured) {
      throw new AppError(503, 'RAZORPAY_NOT_CONFIGURED', 'Razorpay is not configured');
    }
    const prisma = getPrisma();
    const payment = await prisma.payment.findFirst({
      where: {
        orderId: req.body.orderId,
        userId: req.user!.id,
        razorpayOrderId: req.body.razorpayOrderId,
      },
    });
    if (!payment) throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment record not found');

    const ok = verifyRazorpayCheckoutSignature(
      req.body.razorpayOrderId,
      req.body.razorpayPaymentId,
      req.body.razorpaySignature,
    );
    if (!ok) {
      throw new AppError(400, 'INVALID_SIGNATURE', 'Payment signature verification failed');
    }

    await prisma.$transaction([
      prisma.payment.update({
        where: { id: payment.id },
        data: {
          razorpayPaymentId: req.body.razorpayPaymentId,
          signatureVerified: true,
          status: 'CAPTURED',
          paidAt: new Date(),
        },
      }),
      prisma.order.update({
        where: { id: payment.orderId },
        data: { paymentStatus: 'CAPTURED' },
      }),
    ]);

    res.status(200).json({ success: true, data: { verified: true, status: 'CAPTURED' } });
  }),
);

paymentsRouter.get(
  '/my',
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const rows = await prisma.payment.findMany({
      where: { userId: req.user!.id },
      include: { order: { select: { orderNumber: true, status: true, createdAt: true } } },
      orderBy: { createdAt: 'desc' },
    });
    res.status(200).json({
      success: true,
      data: rows.map((p) => ({
        ...p,
        amount: Number(p.amount),
        refundedAmount: Number(p.refundedAmount),
      })),
    });
  }),
);

paymentsRouter.get(
  '/farmer/earnings',
  requireRole('FARMER'),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const farmerId = req.user!.farmerProfileId!;
    const orders = await prisma.order.findMany({
      where: { farmerId, status: { not: 'CANCELLED' } },
      select: {
        id: true,
        orderNumber: true,
        status: true,
        paymentMethod: true,
        paymentStatus: true,
        totalAmount: true,
        refundedAmount: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    const grossRevenue = orders.reduce((s, o) => s + Number(o.totalAmount), 0);
    const totalRefunded = orders.reduce((s, o) => s + Number(o.refundedAmount), 0);
    const completedRevenue = orders
      .filter((o) => o.status === 'COMPLETED' || o.status === 'DELIVERED')
      .reduce((s, o) => s + Number(o.totalAmount) - Number(o.refundedAmount), 0);

    // Monthly series for Recharts
    const byMonth = new Map<string, number>();
    for (const o of orders) {
      const m = o.createdAt.toISOString().slice(0, 7);
      byMonth.set(m, Math.round(((byMonth.get(m) ?? 0) + Number(o.totalAmount)) * 100) / 100);
    }

    res.status(200).json({
      success: true,
      data: {
        grossRevenue: Math.round(grossRevenue * 100) / 100,
        totalRefunded: Math.round(totalRefunded * 100) / 100,
        completedRevenue: Math.round(completedRevenue * 100) / 100,
        netRevenue: Math.round((grossRevenue - totalRefunded) * 100) / 100,
        monthlySeries: [...byMonth.entries()].sort().map(([month, revenue]) => ({ month, revenue })),
        recentTransactions: orders.slice(0, 20).map((o) => ({
          ...o,
          totalAmount: Number(o.totalAmount),
          refundedAmount: Number(o.refundedAmount),
        })),
      },
    });
  }),
);
