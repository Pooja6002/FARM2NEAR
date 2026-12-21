import { Router } from 'express';
import {
  updateProfileSchema,
  uuidSchema,
  verificationSubmitSchema,
} from '@farm2near/shared';
import { z } from 'zod';
import { getPrisma } from '../../config/prisma.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { AppError } from '../../utils/apiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { SAFE_USER_SELECT } from '../auth/auth.service.js';

export const usersRouter = Router();

usersRouter.get(
  '/farmers/featured',
  asyncHandler(async (req, res) => {
    const limit = Math.min(Math.max(Number(req.query.limit ?? 6) || 6, 1), 24);
    const prisma = getPrisma();
    const farmers = await prisma.farmerProfile.findMany({
      where: {
        deletedAt: null,
        verificationStatus: 'APPROVED',
        user: { accountStatus: 'ACTIVE', deletedAt: null },
      },
      orderBy: [{ ratingAvg: 'desc' }, { completedOrderCount: 'desc' }],
      take: limit,
      select: {
        id: true,
        farmName: true,
        farmNameTa: true,
        bio: true,
        farmType: true,
        isOrganicCertified: true,
        verificationStatus: true,
        locality: true,
        district: true,
        state: true,
        farmLat: true,
        farmLng: true,
        deliveryRadiusKm: true,
        offersPickup: true,
        offersDelivery: true,
        ratingAvg: true,
        ratingCount: true,
        completedOrderCount: true,
        user: { select: { fullName: true, avatarUrl: true } },
        _count: {
          select: { products: { where: { status: 'ACTIVE', deletedAt: null } } },
        },
      },
    });

    res.status(200).json({
      success: true,
      data: farmers.map((f) => ({
        ...f,
        farmLat: Number(f.farmLat),
        farmLng: Number(f.farmLng),
        ratingAvg: Number(f.ratingAvg),
        activeProductCount: f._count.products,
        _count: undefined,
      })),
    });
  }),
);

usersRouter.get(
  '/farmers/:id',
  validate({ params: z.object({ id: uuidSchema }) }),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const farmer = await prisma.farmerProfile.findFirst({
      where: {
        id: req.params.id,
        deletedAt: null,
        verificationStatus: 'APPROVED',
        user: { accountStatus: 'ACTIVE', deletedAt: null },
      },
      select: {
        id: true,
        farmName: true,
        farmNameTa: true,
        bio: true,
        farmType: true,
        isOrganicCertified: true,
        verificationStatus: true,
        locality: true,
        district: true,
        state: true,
        farmLat: true,
        farmLng: true,
        deliveryRadiusKm: true,
        offersPickup: true,
        offersDelivery: true,
        ratingAvg: true,
        ratingCount: true,
        completedOrderCount: true,
        user: { select: { fullName: true, avatarUrl: true } },
        products: {
          where: { status: 'ACTIVE', deletedAt: null },
          take: 20,
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            name: true,
            nameTa: true,
            nameHi: true,
            unit: true,
            retailPrice: true,
            wholesalePrice: true,
            minOrderQty: true,
            listingMode: true,
            qualityGrade: true,
            isOrganic: true,
            harvestDate: true,
            images: { where: { isPrimary: true }, take: 1, select: { url: true, altText: true } },
            inventory: { select: { availableQty: true } },
            category: { select: { id: true, slug: true, name: true, nameTa: true, nameHi: true } },
          },
        },
      },
    });

    if (!farmer) {
      throw new AppError(404, 'FARMER_NOT_FOUND', 'Farmer profile not found');
    }

    res.status(200).json({
      success: true,
      data: {
        ...farmer,
        farmLat: Number(farmer.farmLat),
        farmLng: Number(farmer.farmLng),
        ratingAvg: Number(farmer.ratingAvg),
      },
    });
  }),
);

usersRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const user = await prisma.user.findFirst({
      where: { id: req.user!.id, deletedAt: null },
      select: SAFE_USER_SELECT,
    });
    res.status(200).json({ success: true, data: user });
  }),
);

usersRouter.patch(
  '/me',
  requireAuth,
  validate({ body: updateProfileSchema }),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const userId = req.user!.id;
    const { fullName, phone, preferredLanguage, avatarUrl, farmerProfile, buyerProfile } = req.body;

    if (phone) {
      const taken = await prisma.user.findFirst({
        where: { phone, NOT: { id: userId } },
        select: { id: true },
      });
      if (taken) {
        throw new AppError(409, 'PHONE_TAKEN', 'This phone number is already in use');
      }
    }

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: {
          ...(fullName !== undefined ? { fullName } : {}),
          ...(phone !== undefined ? { phone } : {}),
          ...(preferredLanguage !== undefined ? { preferredLanguage } : {}),
          ...(avatarUrl !== undefined ? { avatarUrl } : {}),
        },
      });

      if (farmerProfile && req.user!.role === 'FARMER' && req.user!.farmerProfileId) {
        await tx.farmerProfile.update({
          where: { id: req.user!.farmerProfileId },
          data: farmerProfile,
        });
      }

      if (
        buyerProfile &&
        (req.user!.role === 'WHOLESALER' || req.user!.role === 'CONSUMER') &&
        req.user!.buyerProfileId
      ) {
        await tx.buyerProfile.update({
          where: { id: req.user!.buyerProfileId },
          data: buyerProfile,
        });
      }
    });

    const updated = await prisma.user.findUnique({
      where: { id: userId },
      select: SAFE_USER_SELECT,
    });

    res.status(200).json({ success: true, data: updated });
  }),
);

usersRouter.get(
  '/farmer/verification',
  requireAuth,
  requireRole('FARMER'),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const requests = await prisma.verificationRequest.findMany({
      where: { farmerProfileId: req.user!.farmerProfileId! },
      orderBy: { submittedAt: 'desc' },
    });
    res.status(200).json({
      success: true,
      data: {
        verificationStatus: req.user!.farmerVerificationStatus,
        requests,
      },
    });
  }),
);

usersRouter.post(
  '/farmer/verification',
  requireAuth,
  requireRole('FARMER'),
  validate({ body: verificationSubmitSchema }),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const farmerProfileId = req.user!.farmerProfileId!;

    const request = await prisma.$transaction(async (tx) => {
      const created = await tx.verificationRequest.create({
        data: {
          farmerProfileId,
          docType: req.body.docType,
          cloudinaryPublicId: req.body.cloudinaryPublicId,
          mimeType: req.body.mimeType,
          bytes: req.body.bytes,
          status: 'PENDING',
        },
      });
      await tx.farmerProfile.update({
        where: { id: farmerProfileId },
        data: { verificationStatus: 'PENDING' },
      });
      return created;
    });

    res.status(201).json({ success: true, data: request });
  }),
);
