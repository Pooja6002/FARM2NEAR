import { Router } from 'express';
import { safeTextSchema, uuidSchema } from '@farm2near/shared';
import { z } from 'zod';
import { getPrisma } from '../../config/prisma.js';
import { optionalAuth, requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { emitToRoom, emitToUser } from '../../realtime/socket.js';
import { createNotification } from '../../services/notification.service.js';
import { AppError } from '../../utils/apiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

export const deliveriesRouter = Router();
deliveriesRouter.use(requireAuth);

deliveriesRouter.get(
  '/order/:orderId',
  validate({ params: z.object({ orderId: uuidSchema }) }),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const order = await prisma.order.findUnique({
      where: { id: req.params.orderId },
      include: { delivery: true, farmer: { select: { userId: true } } },
    });
    if (!order || !order.delivery) {
      throw new AppError(404, 'DELIVERY_NOT_FOUND', 'Delivery record not found');
    }
    if (
      order.buyerId !== req.user!.id &&
      order.farmer.userId !== req.user!.id &&
      req.user!.role !== 'ADMIN'
    ) {
      throw new AppError(403, 'FORBIDDEN', 'Not allowed to view this delivery');
    }
    res.status(200).json({
      success: true,
      data: {
        ...order.delivery,
        distanceKm: order.delivery.distanceKm ? Number(order.delivery.distanceKm) : null,
      },
    });
  }),
);

deliveriesRouter.patch(
  '/order/:orderId',
  requireRole('FARMER', 'ADMIN'),
  validate({
    params: z.object({ orderId: uuidSchema }),
    body: z.object({
      status: z
        .enum(['PENDING', 'SCHEDULED', 'PACKED', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY', 'DELIVERED', 'FAILED_ATTEMPT', 'RETURNED'])
        .optional(),
      vehicleOrCarrierInfo: safeTextSchema(0, 150).optional(),
      contactName: safeTextSchema(0, 100).optional(),
      contactPhone: safeTextSchema(0, 20).optional(),
      trackingNotes: safeTextSchema(0, 400).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const order = await prisma.order.findUnique({
      where: { id: req.params.orderId },
      include: { delivery: true, farmer: { select: { userId: true } } },
    });
    if (!order || !order.delivery) {
      throw new AppError(404, 'DELIVERY_NOT_FOUND', 'Delivery record not found');
    }
    if (req.user!.role === 'FARMER' && order.farmer.userId !== req.user!.id) {
      throw new AppError(403, 'FORBIDDEN', 'Not your order');
    }

    const updated = await prisma.delivery.update({
      where: { orderId: order.id },
      data: {
        ...req.body,
        ...(req.body.status === 'OUT_FOR_DELIVERY' ? { dispatchedAt: new Date() } : {}),
        ...(req.body.status === 'DELIVERED' ? { deliveredAt: new Date() } : {}),
      },
    });

    await createNotification({
      userId: order.buyerId,
      type: 'DELIVERY_UPDATE',
      title: `Delivery update for ${order.orderNumber}`,
      body: req.body.trackingNotes || `Delivery status: ${updated.status.replace(/_/g, ' ')}`,
      entityType: 'Order',
      entityId: order.id,
    });
    emitToRoom(`order:${order.id}`, 'delivery:updated', {
      orderId: order.id,
      status: updated.status,
      trackingNotes: updated.trackingNotes,
    });
    emitToUser(order.buyerId, 'delivery:updated', { orderId: order.id, status: updated.status });

    res.status(200).json({ success: true, data: updated });
  }),
);

export const reviewsRouter = Router();

reviewsRouter.get(
  '/',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const productId = typeof req.query.productId === 'string' ? req.query.productId : undefined;
    const farmerId = typeof req.query.farmerId === 'string' ? req.query.farmerId : undefined;

    const reviews = await prisma.review.findMany({
      where: {
        isHidden: false,
        ...(productId ? { productId } : {}),
        ...(farmerId ? { farmerId } : {}),
      },
      include: {
        reviewer: { select: { fullName: true } },
        product: { select: { name: true, nameTa: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    res.status(200).json({ success: true, data: reviews });
  }),
);

reviewsRouter.post(
  '/',
  requireAuth,
  requireRole('CONSUMER', 'WHOLESALER'),
  validate({
    body: z.object({
      orderId: uuidSchema,
      productId: uuidSchema.optional(),
      rating: z.coerce.number().int().min(1).max(5),
      title: safeTextSchema(0, 120).optional(),
      comment: safeTextSchema(0, 1000).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const order = await prisma.order.findFirst({
      where: { id: req.body.orderId, buyerId: req.user!.id },
      include: { items: true },
    });
    if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found');
    if (order.status !== 'DELIVERED' && order.status !== 'COMPLETED') {
      throw new AppError(409, 'ORDER_NOT_DELIVERED', 'You can review only after delivery');
    }

    if (req.body.productId && !order.items.some((i) => i.productId === req.body.productId)) {
      throw new AppError(400, 'PRODUCT_NOT_IN_ORDER', 'Product is not part of this order');
    }

    const dup = await prisma.review.findFirst({
      where: {
        orderId: order.id,
        reviewerId: req.user!.id,
        productId: req.body.productId ?? null,
      },
    });
    if (dup) {
      throw new AppError(409, 'ALREADY_REVIEWED', 'You have already submitted a review for this order item');
    }

    const review = await prisma.$transaction(async (tx) => {
      const created = await tx.review.create({
        data: {
          orderId: order.id,
          productId: req.body.productId ?? null,
          farmerId: order.farmerId,
          reviewerId: req.user!.id,
          rating: req.body.rating,
          title: req.body.title ?? null,
          comment: req.body.comment ?? null,
          isVerifiedPurchase: true,
        },
      });

      // Recompute farmer rating aggregate
      const farmerAgg = await tx.review.aggregate({
        where: { farmerId: order.farmerId, isHidden: false },
        _avg: { rating: true },
        _count: { rating: true },
      });
      await tx.farmerProfile.update({
        where: { id: order.farmerId },
        data: {
          ratingAvg: farmerAgg._avg.rating ?? 0,
          ratingCount: farmerAgg._count.rating,
        },
      });

      // Recompute product rating aggregate if product review
      if (req.body.productId) {
        const prodAgg = await tx.review.aggregate({
          where: { productId: req.body.productId, isHidden: false },
          _avg: { rating: true },
          _count: { rating: true },
        });
        await tx.product.update({
          where: { id: req.body.productId },
          data: {
            ratingAvg: prodAgg._avg.rating ?? 0,
            ratingCount: prodAgg._count.rating,
          },
        });
      }

      return created;
    });

    res.status(201).json({ success: true, data: review });
  }),
);

export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);

notificationsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const rows = await prisma.notification.findMany({
      where: { userId: req.user!.id },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    res.status(200).json({ success: true, data: rows });
  }),
);

notificationsRouter.get(
  '/unread-count',
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const count = await prisma.notification.count({
      where: { userId: req.user!.id, isRead: false },
    });
    res.status(200).json({ success: true, data: { unreadCount: count } });
  }),
);

notificationsRouter.patch(
  '/read-all',
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    await prisma.notification.updateMany({
      where: { userId: req.user!.id, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
    res.status(200).json({ success: true, data: { updated: true } });
  }),
);

notificationsRouter.patch(
  '/:id/read',
  validate({ params: z.object({ id: uuidSchema }) }),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    await prisma.notification.updateMany({
      where: { id: req.params.id, userId: req.user!.id },
      data: { isRead: true, readAt: new Date() },
    });
    res.status(200).json({ success: true, data: { updated: true } });
  }),
);
