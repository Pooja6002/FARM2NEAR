import { Router } from 'express';
import {
  addressCreateSchema,
  addressUpdateSchema,
  uuidSchema,
} from '@farm2near/shared';
import { z } from 'zod';
import { getPrisma } from '../../config/prisma.js';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { AppError } from '../../utils/apiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

export const addressesRouter = Router();

addressesRouter.use(requireAuth);

addressesRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const addresses = await prisma.address.findMany({
      where: { userId: req.user!.id, deletedAt: null },
      orderBy: [{ isDefault: 'desc' }, { updatedAt: 'desc' }],
    });
    res.status(200).json({
      success: true,
      data: addresses.map((a) => ({
        ...a,
        latitude: Number(a.latitude),
        longitude: Number(a.longitude),
      })),
    });
  }),
);

addressesRouter.post(
  '/',
  validate({ body: addressCreateSchema }),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const userId = req.user!.id;
    const count = await prisma.address.count({ where: { userId, deletedAt: null } });
    const shouldBeDefault = req.body.isDefault || count === 0;

    const created = await prisma.$transaction(async (tx) => {
      if (shouldBeDefault) {
        await tx.address.updateMany({
          where: { userId, isDefault: true, deletedAt: null },
          data: { isDefault: false },
        });
      }
      const addr = await tx.address.create({
        data: {
          ...req.body,
          userId,
          isDefault: shouldBeDefault,
        },
      });
      if (shouldBeDefault && req.user!.buyerProfileId) {
        await tx.buyerProfile.update({
          where: { id: req.user!.buyerProfileId },
          data: { defaultAddressId: addr.id },
        });
      }
      return addr;
    });

    res.status(201).json({
      success: true,
      data: {
        ...created,
        latitude: Number(created.latitude),
        longitude: Number(created.longitude),
      },
    });
  }),
);

addressesRouter.patch(
  '/:id',
  validate({ params: z.object({ id: uuidSchema }), body: addressUpdateSchema }),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const userId = req.user!.id;
    const existing = await prisma.address.findFirst({
      where: { id: req.params.id, userId, deletedAt: null },
    });
    if (!existing) {
      throw new AppError(404, 'ADDRESS_NOT_FOUND', 'Address not found');
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (req.body.isDefault === true) {
        await tx.address.updateMany({
          where: { userId, isDefault: true, deletedAt: null, NOT: { id: existing.id } },
          data: { isDefault: false },
        });
      }
      const addr = await tx.address.update({
        where: { id: existing.id },
        data: req.body,
      });
      if (req.body.isDefault === true && req.user!.buyerProfileId) {
        await tx.buyerProfile.update({
          where: { id: req.user!.buyerProfileId },
          data: { defaultAddressId: addr.id },
        });
      }
      return addr;
    });

    res.status(200).json({
      success: true,
      data: {
        ...updated,
        latitude: Number(updated.latitude),
        longitude: Number(updated.longitude),
      },
    });
  }),
);

addressesRouter.patch(
  '/:id/default',
  validate({ params: z.object({ id: uuidSchema }) }),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const userId = req.user!.id;
    const existing = await prisma.address.findFirst({
      where: { id: req.params.id, userId, deletedAt: null },
    });
    if (!existing) {
      throw new AppError(404, 'ADDRESS_NOT_FOUND', 'Address not found');
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.address.updateMany({
        where: { userId, isDefault: true, deletedAt: null, NOT: { id: existing.id } },
        data: { isDefault: false },
      });
      const addr = await tx.address.update({
        where: { id: existing.id },
        data: { isDefault: true },
      });
      if (req.user!.buyerProfileId) {
        await tx.buyerProfile.update({
          where: { id: req.user!.buyerProfileId },
          data: { defaultAddressId: addr.id },
        });
      }
      return addr;
    });

    res.status(200).json({
      success: true,
      data: {
        ...updated,
        latitude: Number(updated.latitude),
        longitude: Number(updated.longitude),
      },
    });
  }),
);

addressesRouter.delete(
  '/:id',
  validate({ params: z.object({ id: uuidSchema }) }),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const userId = req.user!.id;
    const existing = await prisma.address.findFirst({
      where: { id: req.params.id, userId, deletedAt: null },
    });
    if (!existing) {
      throw new AppError(404, 'ADDRESS_NOT_FOUND', 'Address not found');
    }

    await prisma.address.update({
      where: { id: existing.id },
      data: { deletedAt: new Date(), isDefault: false },
    });

    res.status(200).json({ success: true, data: { deleted: true } });
  }),
);
