import { Router } from 'express';
import {
  categoryCreateSchema,
  categoryUpdateSchema,
  uuidSchema,
} from '@farm2near/shared';
import { z } from 'zod';
import { getPrisma } from '../../config/prisma.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { noCache } from '../../middleware/noCache.js';
import { validate } from '../../middleware/validate.js';
import { AppError } from '../../utils/apiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

export const categoriesRouter = Router();

categoriesRouter.get(
  '/manage',
  requireAuth,
  requireRole('ADMIN'),
  noCache,
  asyncHandler(async (_req, res) => {
    const categories = await getPrisma().productCategory.findMany({
      where: { deletedAt: null },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
    res.status(200).json({ success: true, data: categories });
  }),
);

categoriesRouter.get(
  '/',
  noCache,
  asyncHandler(async (_req, res) => {
    const prisma = getPrisma();
    const categories = await prisma.productCategory.findMany({
      where: { isActive: true, deletedAt: null },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        slug: true,
        name: true,
        nameTa: true,
        nameHi: true,
        description: true,
        iconName: true,
        imageUrl: true,
        sortOrder: true,
        _count: {
          select: {
            products: {
              where: {
                status: 'ACTIVE',
                deletedAt: null,
                farmer: {
                  verificationStatus: 'APPROVED',
                  user: { accountStatus: 'ACTIVE', deletedAt: null },
                },
              },
            },
          },
        },
      },
    });
    res.status(200).json({
      success: true,
      data: categories.map((c) => ({
        ...c,
        activeProductCount: c._count.products,
        _count: undefined,
      })),
    });
  }),
);

categoriesRouter.post(
  '/',
  requireAuth,
  requireRole('ADMIN'),
  validate({ body: categoryCreateSchema }),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const existing = await prisma.productCategory.findUnique({ where: { slug: req.body.slug } });
    if (existing) {
      throw new AppError(409, 'SLUG_EXISTS', 'A category with this slug already exists');
    }
    const created = await prisma.productCategory.create({ data: req.body });
    res.status(201).json({ success: true, data: created });
  }),
);

categoriesRouter.patch(
  '/:id',
  requireAuth,
  requireRole('ADMIN'),
  validate({ params: z.object({ id: uuidSchema }), body: categoryUpdateSchema }),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const updated = await prisma.productCategory.update({
      where: { id: req.params.id },
      data: req.body,
    });
    res.status(200).json({ success: true, data: updated });
  }),
);

categoriesRouter.delete(
  '/:id',
  requireAuth,
  requireRole('ADMIN'),
  validate({ params: z.object({ id: uuidSchema }) }),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    await prisma.productCategory.update({
      where: { id: req.params.id },
      data: { isActive: false, deletedAt: new Date() },
    });
    res.status(200).json({ success: true, data: { deleted: true } });
  }),
);
