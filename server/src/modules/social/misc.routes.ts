import { Router } from 'express';
import { safeTextSchema, uuidSchema } from '@farm2near/shared';
import { z } from 'zod';
import { getPrisma } from '../../config/prisma.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { contactRateLimiter } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

export const wishlistsRouter = Router();
wishlistsRouter.use(requireAuth);

wishlistsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const rows = await prisma.wishlist.findMany({
      where: { userId: req.user!.id },
      include: {
        product: {
          include: {
            farmer: { select: { id: true, farmName: true, locality: true } },
            images: { where: { isPrimary: true }, take: 1 },
            inventory: { select: { availableQty: true } },
            category: { select: { name: true, nameTa: true, slug: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.status(200).json({
      success: true,
      data: rows.map((r) => ({
        ...r,
        product: {
          ...r.product,
          retailPrice: r.product.retailPrice ? Number(r.product.retailPrice) : null,
          wholesalePrice: r.product.wholesalePrice ? Number(r.product.wholesalePrice) : null,
          availableQty: Number(r.product.inventory?.availableQty ?? 0),
        },
      })),
    });
  }),
);

wishlistsRouter.post(
  '/',
  validate({ body: z.object({ productId: uuidSchema }) }),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const row = await prisma.wishlist.upsert({
      where: { userId_productId: { userId: req.user!.id, productId: req.body.productId } },
      update: {},
      create: { userId: req.user!.id, productId: req.body.productId },
    });
    res.status(201).json({ success: true, data: row });
  }),
);

wishlistsRouter.delete(
  '/:productId',
  validate({ params: z.object({ productId: uuidSchema }) }),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    await prisma.wishlist.deleteMany({
      where: { userId: req.user!.id, productId: req.params.productId },
    });
    res.status(200).json({ success: true, data: { deleted: true } });
  }),
);

export const contactRouter = Router();

contactRouter.post(
  '/',
  contactRateLimiter,
  validate({
    body: z.object({
      name: safeTextSchema(2, 120),
      email: z.string().trim().toLowerCase().email().max(254),
      phone: z.string().trim().max(20).optional(),
      subject: safeTextSchema(3, 180),
      message: safeTextSchema(10, 2000),
    }),
  }),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const saved = await prisma.contactMessage.create({ data: req.body });
    res.status(201).json({
      success: true,
      data: { id: saved.id, status: saved.status, message: 'Thank you. We received your message.' },
    });
  }),
);

contactRouter.get(
  '/',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (_req, res) => {
    const prisma = getPrisma();
    const rows = await prisma.contactMessage.findMany({ orderBy: { createdAt: 'desc' } });
    res.status(200).json({ success: true, data: rows });
  }),
);
