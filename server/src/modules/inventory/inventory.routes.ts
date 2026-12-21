import { Router } from 'express';
import { inventoryUpdateSchema, uuidSchema } from '@farm2near/shared';
import { z } from 'zod';
import { getPrisma } from '../../config/prisma.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { AppError } from '../../utils/apiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { writeAuditLog } from '../../utils/audit.js';

export const inventoryRouter = Router();

inventoryRouter.use(requireAuth, requireRole('FARMER'));

inventoryRouter.get(
  '/mine',
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const items = await prisma.inventory.findMany({
      where: {
        product: { farmerId: req.user!.farmerProfileId!, deletedAt: null },
      },
      include: {
        product: {
          select: {
            id: true,
            name: true,
            nameTa: true,
            unit: true,
            status: true,
            retailPrice: true,
            wholesalePrice: true,
            expiryDate: true,
            harvestDate: true,
            category: { select: { name: true, slug: true } },
          },
        },
      },
      orderBy: { availableQty: 'asc' },
    });

    res.status(200).json({
      success: true,
      data: items.map((i) => ({
        id: i.id,
        productId: i.productId,
        availableQty: Number(i.availableQty),
        reservedQty: Number(i.reservedQty),
        lowStockThreshold: Number(i.lowStockThreshold),
        isLowStock: Number(i.availableQty) <= Number(i.lowStockThreshold),
        version: i.version,
        lastRestockedAt: i.lastRestockedAt,
        updatedAt: i.updatedAt,
        product: {
          ...i.product,
          retailPrice: i.product.retailPrice ? Number(i.product.retailPrice) : null,
          wholesalePrice: i.product.wholesalePrice ? Number(i.product.wholesalePrice) : null,
        },
      })),
    });
  }),
);

inventoryRouter.patch(
  '/:productId',
  validate({ params: z.object({ productId: uuidSchema }), body: inventoryUpdateSchema }),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const product = await prisma.product.findFirst({
      where: { id: req.params.productId, farmerId: req.user!.farmerProfileId!, deletedAt: null },
      include: { inventory: true },
    });
    if (!product || !product.inventory) {
      throw new AppError(404, 'INVENTORY_NOT_FOUND', 'Inventory record not found for your product');
    }

    const beforeQty = Number(product.inventory.availableQty);
    const updated = await prisma.$transaction(async (tx) => {
      const inv = await tx.inventory.update({
        where: { productId: product.id },
        data: {
          availableQty: req.body.availableQty,
          ...(req.body.lowStockThreshold !== undefined
            ? { lowStockThreshold: req.body.lowStockThreshold }
            : {}),
          ...(req.body.availableQty > beforeQty ? { lastRestockedAt: new Date() } : {}),
          version: { increment: 1 },
        },
      });

      if (req.body.availableQty === 0 && product.status === 'ACTIVE') {
        await tx.product.update({
          where: { id: product.id },
          data: { status: 'SOLD_OUT' },
        });
      } else if (
        req.body.availableQty > 0 &&
        product.status === 'SOLD_OUT' &&
        req.user!.farmerVerificationStatus === 'APPROVED'
      ) {
        await tx.product.update({
          where: { id: product.id },
          data: { status: 'ACTIVE' },
        });
      }

      await writeAuditLog(
        {
          actorId: req.user!.id,
          actorRole: req.user!.role,
          action: 'INVENTORY_UPDATED',
          entityType: 'Inventory',
          entityId: inv.id,
          beforeState: { availableQty: beforeQty },
          afterState: { availableQty: req.body.availableQty, reason: req.body.reason ?? null },
          req,
        },
        tx,
      );

      return inv;
    });

    res.status(200).json({
      success: true,
      data: {
        ...updated,
        availableQty: Number(updated.availableQty),
        reservedQty: Number(updated.reservedQty),
        lowStockThreshold: Number(updated.lowStockThreshold),
      },
    });
  }),
);
