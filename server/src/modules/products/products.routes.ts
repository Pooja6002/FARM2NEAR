import { Router } from 'express';
import type { Prisma } from '@prisma/client';
import {
  excessAlertSchema,
  haversineKm,
  boundingBox,
  productCreateSchema,
  productUpdateSchema,
  uuidSchema,
} from '@farm2near/shared';
import { z } from 'zod';
import { getPrisma } from '../../config/prisma.js';
import { optionalAuth, requireAuth, requireRole } from '../../middleware/auth.js';
import { noCache } from '../../middleware/noCache.js';
import { validate } from '../../middleware/validate.js';
import { deleteStoredFile } from '../../services/storage.service.js';
import { AppError } from '../../utils/apiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

export const productsRouter = Router();

const productImageAddSchema = z.object({
  cloudinaryPublicId: z.string().min(3).max(300),
  url: z.string().min(5).max(500),
  altText: z.string().max(200).optional(),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  bytes: z.coerce.number().int().min(1).max(5 * 1024 * 1024),
  width: z.coerce.number().int().positive().optional(),
  height: z.coerce.number().int().positive().optional(),
  isPrimary: z.boolean().optional().default(false),
});

function serializeProduct(p: {
  retailPrice: Prisma.Decimal | null;
  wholesalePrice: Prisma.Decimal | null;
  minOrderQty: Prisma.Decimal;
  retailMinQty: Prisma.Decimal;
  retailStepQty: Prisma.Decimal;
  maxOrderQty: Prisma.Decimal | null;
  originLat: Prisma.Decimal;
  originLng: Prisma.Decimal;
  ratingAvg: Prisma.Decimal;
  inventory?: { availableQty: Prisma.Decimal; reservedQty: Prisma.Decimal; lowStockThreshold: Prisma.Decimal } | null;
  farmer?: { farmLat: Prisma.Decimal; farmLng: Prisma.Decimal; ratingAvg: Prisma.Decimal } & Record<string, unknown>;
  excessProduceAlerts?: Array<{ discountedPrice: Prisma.Decimal; availableQty: Prisma.Decimal } & Record<string, unknown>>;
} & Record<string, unknown>, viewerLat?: number, viewerLng?: number) {
  const lat = Number(p.originLat);
  const lng = Number(p.originLng);
  const distanceKm =
    viewerLat !== undefined && viewerLng !== undefined && Number.isFinite(viewerLat) && Number.isFinite(viewerLng)
      ? Math.round(haversineKm(viewerLat, viewerLng, lat, lng) * 10) / 10
      : null;

  return {
    ...p,
    retailPrice: p.retailPrice !== null ? Number(p.retailPrice) : null,
    wholesalePrice: p.wholesalePrice !== null ? Number(p.wholesalePrice) : null,
    minOrderQty: Number(p.minOrderQty),
    retailMinQty: Number(p.retailMinQty),
    retailStepQty: Number(p.retailStepQty),
    maxOrderQty: p.maxOrderQty !== null ? Number(p.maxOrderQty) : null,
    originLat: lat,
    originLng: lng,
    ratingAvg: Number(p.ratingAvg),
    distanceKm,
    inventory: p.inventory
      ? {
          availableQty: Number(p.inventory.availableQty),
          reservedQty: Number(p.inventory.reservedQty),
          lowStockThreshold: Number(p.inventory.lowStockThreshold),
        }
      : null,
    farmer: p.farmer
      ? {
          ...p.farmer,
          farmLat: Number(p.farmer.farmLat),
          farmLng: Number(p.farmer.farmLng),
          ratingAvg: Number(p.farmer.ratingAvg),
        }
      : undefined,
    excessProduceAlerts: p.excessProduceAlerts?.map((a) => ({
      ...a,
      discountedPrice: Number(a.discountedPrice),
      availableQty: Number(a.availableQty),
    })),
  };
}

// Public product listing with multilingual EN/TA/HI search, radius filtering, mode & sorting
productsRouter.get(
  '/',
  optionalAuth,
  noCache,
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const q = typeof req.query.q === 'string' ? req.query.q.normalize('NFC').trim() : '';
    const categorySlug = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const mode = typeof req.query.mode === 'string' ? req.query.mode.toUpperCase() : '';
    const organic = req.query.organic === 'true';
    const todayHarvest = req.query.todayHarvest === 'true';
    const wasteDeal = req.query.wasteDeal === 'true';
    const featured = req.query.featured === 'true';
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'newest';
    const page = Math.max(Number(req.query.page ?? 1) || 1, 1);
    const limit = Math.min(Math.max(Number(req.query.limit ?? 20) || 20, 1), 100);
    const lat = req.query.lat !== undefined ? Number(req.query.lat) : undefined;
    const lng = req.query.lng !== undefined ? Number(req.query.lng) : undefined;
    const radiusKm = req.query.radiusKm !== undefined ? Number(req.query.radiusKm) : undefined;
    const hasCoords =
      lat !== undefined && lng !== undefined && Number.isFinite(lat) && Number.isFinite(lng) &&
      lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;

    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

    const where: Prisma.ProductWhereInput = {
      status: 'ACTIVE',
      deletedAt: null,
      farmer: {
        deletedAt: null,
        verificationStatus: 'APPROVED',
        user: { accountStatus: 'ACTIVE', deletedAt: null },
      },
      ...(categorySlug ? { category: { slug: categorySlug } } : {}),
      ...(mode === 'BULK'
        ? { listingMode: { in: ['B2B_ONLY', 'BOTH'] } }
        : mode === 'RETAIL'
          ? { listingMode: { in: ['B2C_ONLY', 'BOTH'] } }
          : {}),
      ...(organic ? { isOrganic: true } : {}),
      ...(featured ? { isFeatured: true } : {}),
      ...(todayHarvest ? { harvestDate: { gte: today } } : {}),
      ...(wasteDeal
        ? { excessProduceAlerts: { some: { isActive: true, expiresAt: { gt: new Date() } } } }
        : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' } },
              { nameTa: { contains: q, mode: 'insensitive' } },
              { nameHi: { contains: q, mode: 'insensitive' } },
              { description: { contains: q, mode: 'insensitive' } },
              { originLocality: { contains: q, mode: 'insensitive' } },
              { category: { name: { contains: q, mode: 'insensitive' } } },
              { category: { nameTa: { contains: q, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    if (hasCoords && radiusKm && [5, 10, 20, 50].includes(radiusKm)) {
      const box = boundingBox(lat!, lng!, radiusKm);
      where.originLat = { gte: box.minLat, lte: box.maxLat };
      where.originLng = { gte: box.minLng, lte: box.maxLng };
    }

    const rawProducts = await prisma.product.findMany({
      where,
      include: {
        category: { select: { id: true, slug: true, name: true, nameTa: true, nameHi: true } },
        farmer: {
          select: {
            id: true,
            farmName: true,
            farmNameTa: true,
            locality: true,
            district: true,
            farmLat: true,
            farmLng: true,
            isOrganicCertified: true,
            verificationStatus: true,
            ratingAvg: true,
            ratingCount: true,
            offersPickup: true,
            offersDelivery: true,
          },
        },
        images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }], take: 5 },
        inventory: { select: { availableQty: true, reservedQty: true, lowStockThreshold: true } },
        excessProduceAlerts: {
          where: { isActive: true, expiresAt: { gt: new Date() } },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
      orderBy:
        sort === 'price_asc'
          ? { retailPrice: 'asc' }
          : sort === 'price_desc'
            ? { retailPrice: 'desc' }
            : sort === 'harvest_date'
              ? { harvestDate: 'desc' }
              : { createdAt: 'desc' },
    });

    let serialized = rawProducts.map((p) =>
      serializeProduct(p as never, hasCoords ? lat : undefined, hasCoords ? lng : undefined),
    );

    if (hasCoords && radiusKm && [5, 10, 20, 50].includes(radiusKm)) {
      serialized = serialized.filter((p) => p.distanceKm !== null && p.distanceKm <= radiusKm);
    }

    if (sort === 'distance' && hasCoords) {
      serialized.sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity));
    } else if (sort === 'availability') {
      serialized.sort(
        (a, b) => (b.inventory?.availableQty ?? 0) - (a.inventory?.availableQty ?? 0),
      );
    } else if (sort === 'wholesale_asc') {
      serialized.sort((a, b) => (a.wholesalePrice ?? Infinity) - (b.wholesalePrice ?? Infinity));
    }

    const total = serialized.length;
    const start = (page - 1) * limit;
    const paginated = serialized.slice(start, start + limit);

    res.status(200).json({
      success: true,
      data: paginated,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  }),
);

// Farmer's own listings (includes DRAFT, PAUSED, SOLD_OUT, etc.)
productsRouter.get(
  '/mine',
  requireAuth,
  requireRole('FARMER'),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const products = await prisma.product.findMany({
      where: { farmerId: req.user!.farmerProfileId!, deletedAt: null },
      include: {
        category: { select: { id: true, slug: true, name: true, nameTa: true, nameHi: true } },
        images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }] },
        inventory: { select: { availableQty: true, reservedQty: true, lowStockThreshold: true } },
        excessProduceAlerts: {
          where: { isActive: true, expiresAt: { gt: new Date() } },
          take: 1,
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    res.status(200).json({
      success: true,
      data: products.map((p) => serializeProduct(p as never)),
    });
  }),
);

// Product detail (public for ACTIVE+APPROVED, or owner/ADMIN)
productsRouter.get(
  '/:id',
  optionalAuth,
  noCache,
  validate({ params: z.object({ id: uuidSchema }) }),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const product = await prisma.product.findFirst({
      where: { id: req.params.id, deletedAt: null },
      include: {
        category: { select: { id: true, slug: true, name: true, nameTa: true, nameHi: true } },
        farmer: {
          select: {
            id: true,
            userId: true,
            farmName: true,
            farmNameTa: true,
            bio: true,
            locality: true,
            district: true,
            state: true,
            farmLat: true,
            farmLng: true,
            isOrganicCertified: true,
            verificationStatus: true,
            ratingAvg: true,
            ratingCount: true,
            completedOrderCount: true,
            offersPickup: true,
            offersDelivery: true,
          },
        },
        images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }] },
        inventory: { select: { availableQty: true, reservedQty: true, lowStockThreshold: true } },
        excessProduceAlerts: {
          where: { isActive: true, expiresAt: { gt: new Date() } },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
        reviews: {
          where: { isHidden: false },
          orderBy: { createdAt: 'desc' },
          take: 10,
          select: {
            id: true,
            rating: true,
            title: true,
            comment: true,
            isVerifiedPurchase: true,
            createdAt: true,
            reviewer: { select: { fullName: true } },
          },
        },
      },
    });

    if (!product) {
      throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
    }

    const isOwner = req.user?.farmerProfileId === product.farmerId;
    const isAdmin = req.user?.role === 'ADMIN';
    if (!isOwner && !isAdmin && (product.status !== 'ACTIVE' || product.farmer.verificationStatus !== 'APPROVED')) {
      throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
    }

    const lat = req.query.lat !== undefined ? Number(req.query.lat) : undefined;
    const lng = req.query.lng !== undefined ? Number(req.query.lng) : undefined;

    res.status(200).json({
      success: true,
      data: serializeProduct(product as never, lat, lng),
    });
  }),
);

// Farmer create product (creates Inventory atomically)
productsRouter.post(
  '/',
  requireAuth,
  requireRole('FARMER'),
  validate({ body: productCreateSchema }),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const farmer = await prisma.farmerProfile.findUnique({
      where: { id: req.user!.farmerProfileId! },
      select: { id: true, verificationStatus: true, locality: true, farmLat: true, farmLng: true },
    });
    if (!farmer) {
      throw new AppError(404, 'FARMER_PROFILE_NOT_FOUND', 'Farmer profile missing');
    }

    const cat = await prisma.productCategory.findFirst({
      where: { id: req.body.categoryId, isActive: true, deletedAt: null },
      select: { id: true },
    });
    if (!cat) {
      throw new AppError(400, 'INVALID_CATEGORY', 'Selected category does not exist');
    }

    // Unverified farmers can create listings as DRAFT; live publishing awaits Admin verification.
    const effectiveStatus =
      farmer.verificationStatus === 'APPROVED' ? req.body.status : 'DRAFT';

    const { initialStock, lowStockThreshold, harvestDate, expiryDate, ...productData } = req.body;

    const created = await prisma.product.create({
      data: {
        ...productData,
        farmerId: farmer.id,
        status: effectiveStatus,
        harvestDate: harvestDate ? new Date(`${harvestDate}T00:00:00.000Z`) : null,
        expiryDate: expiryDate ? new Date(`${expiryDate}T00:00:00.000Z`) : null,
        originLocality: farmer.locality,
        originLat: farmer.farmLat,
        originLng: farmer.farmLng,
        inventory: {
          create: {
            availableQty: initialStock,
            reservedQty: 0,
            lowStockThreshold,
            lastRestockedAt: initialStock > 0 ? new Date() : null,
          },
        },
      },
      include: {
        category: { select: { id: true, slug: true, name: true, nameTa: true, nameHi: true } },
        inventory: true,
        images: true,
      },
    });

    res.status(201).json({
      success: true,
      data: {
        ...serializeProduct(created as never),
        savedAsDraftBecauseUnverified:
          req.body.status === 'ACTIVE' && effectiveStatus === 'DRAFT',
      },
    });
  }),
);

// Farmer update product
productsRouter.patch(
  '/:id',
  requireAuth,
  requireRole('FARMER'),
  validate({ params: z.object({ id: uuidSchema }), body: productUpdateSchema }),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const existing = await prisma.product.findFirst({
      where: { id: req.params.id, farmerId: req.user!.farmerProfileId!, deletedAt: null },
    });
    if (!existing) {
      throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
    }

    if (req.body.status === 'ACTIVE' && req.user!.farmerVerificationStatus !== 'APPROVED') {
      throw new AppError(
        403,
        'FARMER_NOT_VERIFIED',
        'Your farmer account must be approved by an admin before publishing live products.',
      );
    }

    const { harvestDate, expiryDate, ...rest } = req.body;
    const updated = await prisma.product.update({
      where: { id: existing.id },
      data: {
        ...rest,
        ...(harvestDate !== undefined
          ? { harvestDate: harvestDate ? new Date(`${harvestDate}T00:00:00.000Z`) : null }
          : {}),
        ...(expiryDate !== undefined
          ? { expiryDate: expiryDate ? new Date(`${expiryDate}T00:00:00.000Z`) : null }
          : {}),
      },
      include: {
        category: { select: { id: true, slug: true, name: true, nameTa: true, nameHi: true } },
        inventory: true,
        images: true,
      },
    });

    res.status(200).json({ success: true, data: serializeProduct(updated as never) });
  }),
);

// Farmer soft-delete product
productsRouter.delete(
  '/:id',
  requireAuth,
  requireRole('FARMER'),
  validate({ params: z.object({ id: uuidSchema }) }),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const existing = await prisma.product.findFirst({
      where: { id: req.params.id, farmerId: req.user!.farmerProfileId!, deletedAt: null },
    });
    if (!existing) {
      throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
    }
    await prisma.product.update({
      where: { id: existing.id },
      data: { deletedAt: new Date(), status: 'PAUSED' },
    });
    res.status(200).json({ success: true, data: { deleted: true } });
  }),
);

// Attach uploaded image metadata to farmer product
productsRouter.post(
  '/:id/images',
  requireAuth,
  requireRole('FARMER'),
  validate({ params: z.object({ id: uuidSchema }), body: productImageAddSchema }),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const product = await prisma.product.findFirst({
      where: { id: req.params.id, farmerId: req.user!.farmerProfileId!, deletedAt: null },
    });
    if (!product) {
      throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
    }
    const existingCount = await prisma.productImage.count({ where: { productId: product.id } });
    const makePrimary = req.body.isPrimary || existingCount === 0;

    const img = await prisma.$transaction(async (tx) => {
      if (makePrimary) {
        await tx.productImage.updateMany({
          where: { productId: product.id, isPrimary: true },
          data: { isPrimary: false },
        });
      }
      return tx.productImage.create({
        data: {
          productId: product.id,
          cloudinaryPublicId: req.body.cloudinaryPublicId,
          url: req.body.url,
          altText: req.body.altText ?? product.name,
          mimeType: req.body.mimeType,
          bytes: req.body.bytes,
          width: req.body.width ?? null,
          height: req.body.height ?? null,
          isPrimary: makePrimary,
          sortOrder: existingCount,
        },
      });
    });

    res.status(201).json({ success: true, data: img });
  }),
);

productsRouter.delete(
  '/:id/images/:imageId',
  requireAuth,
  requireRole('FARMER'),
  validate({ params: z.object({ id: uuidSchema, imageId: uuidSchema }) }),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const img = await prisma.productImage.findFirst({
      where: {
        id: req.params.imageId,
        productId: req.params.id,
        product: { farmerId: req.user!.farmerProfileId! },
      },
    });
    if (!img) {
      throw new AppError(404, 'IMAGE_NOT_FOUND', 'Image not found');
    }
    await prisma.productImage.delete({ where: { id: img.id } });
    await deleteStoredFile(img.cloudinaryPublicId);
    res.status(200).json({ success: true, data: { deleted: true } });
  }),
);

// Farmer creates Waste Reduction / Excess Produce Alert
productsRouter.post(
  '/:id/excess-alert',
  requireAuth,
  requireRole('FARMER'),
  validate({ params: z.object({ id: uuidSchema }), body: excessAlertSchema }),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const product = await prisma.product.findFirst({
      where: { id: req.params.id, farmerId: req.user!.farmerProfileId!, deletedAt: null },
      include: { inventory: true },
    });
    if (!product) {
      throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
    }
    const expiresAt = new Date(Date.now() + req.body.hoursValid * 60 * 60 * 1000);
    const alert = await prisma.excessProduceAlert.create({
      data: {
        productId: product.id,
        farmerId: product.farmerId,
        discountedPrice: req.body.discountedPrice,
        availableQty: req.body.availableQty,
        expiresAt,
        reason: req.body.reason,
        isActive: true,
      },
    });
    res.status(201).json({
      success: true,
      data: {
        ...alert,
        discountedPrice: Number(alert.discountedPrice),
        availableQty: Number(alert.availableQty),
      },
    });
  }),
);
