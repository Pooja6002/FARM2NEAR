import { Router } from 'express';
import { boundingBox, CHENNAI_DEFAULT_CENTER, haversineKm } from '@farm2near/shared';
import { getPrisma } from '../../config/prisma.js';
import { optionalAuth, requireAuth, requireRole } from '../../middleware/auth.js';
import { noCache } from '../../middleware/noCache.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

export const insightsRouter = Router();

insightsRouter.get(
  '/farmer/kpis',
  requireAuth,
  requireRole('FARMER'),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const farmerId = req.user!.farmerProfileId!;

    const [products, inventoryAgg, orders, pendingNegotiations] = await Promise.all([
      prisma.product.count({ where: { farmerId, deletedAt: null } }),
      prisma.inventory.aggregate({
        where: { product: { farmerId, deletedAt: null } },
        _sum: { availableQty: true },
      }),
      prisma.order.findMany({
        where: { farmerId },
        select: {
          id: true,
          orderNumber: true,
          status: true,
          totalAmount: true,
          refundedAmount: true,
          createdAt: true,
          buyer: { select: { fullName: true, role: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.negotiation.count({
        where: { farmerId, status: { in: ['OPEN', 'COUNTER_BY_BUYER'] } },
      }),
    ]);

    const pendingOrders = orders.filter((o) =>
      ['ORDER_PLACED', 'FARMER_CONFIRMATION_PENDING', 'ACCEPTED', 'PREPARING_ORDER'].includes(o.status),
    ).length;
    const completedOrders = orders.filter((o) => o.status === 'COMPLETED' || o.status === 'DELIVERED').length;
    const totalRevenue = orders
      .filter((o) => o.status !== 'CANCELLED')
      .reduce((s, o) => s + Number(o.totalAmount) - Number(o.refundedAmount), 0);

    res.status(200).json({
      success: true,
      data: {
        totalProducts: products,
        availableStock: Number(inventoryAgg._sum.availableQty ?? 0),
        totalOrders: orders.length,
        pendingOrders,
        completedSales: completedOrders,
        totalRevenue: Math.round(totalRevenue * 100) / 100,
        pendingNegotiations,
        recentRequests: orders.slice(0, 6).map((o) => ({
          ...o,
          totalAmount: Number(o.totalAmount),
        })),
      },
    });
  }),
);

insightsRouter.get(
  '/wholesaler/kpis',
  requireAuth,
  requireRole('WHOLESALER'),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const userId = req.user!.id;
    const [nearbyFarmers, bulkProduceCount, orders, pendingNegotiations] = await Promise.all([
      prisma.farmerProfile.count({ where: { verificationStatus: 'APPROVED', deletedAt: null } }),
      prisma.product.count({
        where: {
          status: 'ACTIVE',
          deletedAt: null,
          listingMode: { in: ['B2B_ONLY', 'BOTH'] },
          farmer: { verificationStatus: 'APPROVED' },
        },
      }),
      prisma.order.findMany({
        where: { buyerId: userId },
        select: { id: true, orderNumber: true, status: true, totalAmount: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.negotiation.count({
        where: { buyerId: userId, status: { in: ['OPEN', 'COUNTER_BY_FARMER', 'COUNTER_BY_BUYER'] } },
      }),
    ]);

    const activeOrders = orders.filter(
      (o) => !['COMPLETED', 'CANCELLED'].includes(o.status),
    ).length;
    const totalExpenditure = orders
      .filter((o) => o.status !== 'CANCELLED')
      .reduce((s, o) => s + Number(o.totalAmount), 0);

    res.status(200).json({
      success: true,
      data: {
        nearbyFarmers,
        bulkProduceCount,
        activeOrders,
        pendingNegotiations,
        totalOrders: orders.length,
        totalExpenditure: Math.round(totalExpenditure * 100) / 100,
        recentOrders: orders.slice(0, 6).map((o) => ({ ...o, totalAmount: Number(o.totalAmount) })),
      },
    });
  }),
);

// Smart Price Comparison across nearby farmers
insightsRouter.get(
  '/compare',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const categoryId = typeof req.query.categoryId === 'string' ? req.query.categoryId : undefined;
    const lat = req.query.lat !== undefined ? Number(req.query.lat) : CHENNAI_DEFAULT_CENTER.lat;
    const lng = req.query.lng !== undefined ? Number(req.query.lng) : CHENNAI_DEFAULT_CENTER.lng;

    const products = await prisma.product.findMany({
      where: {
        status: 'ACTIVE',
        deletedAt: null,
        farmer: { verificationStatus: 'APPROVED', user: { accountStatus: 'ACTIVE' } },
        ...(categoryId ? { categoryId } : {}),
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: 'insensitive' } },
                { nameTa: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        farmer: {
          select: { id: true, farmName: true, locality: true, ratingAvg: true, farmLat: true, farmLng: true },
        },
        inventory: { select: { availableQty: true } },
        category: { select: { name: true, slug: true } },
      },
      orderBy: [{ wholesalePrice: 'asc' }, { retailPrice: 'asc' }],
      take: 30,
    });

    res.status(200).json({
      success: true,
      data: products.map((p) => ({
        id: p.id,
        name: p.name,
        nameTa: p.nameTa,
        unit: p.unit,
        retailPrice: p.retailPrice ? Number(p.retailPrice) : null,
        wholesalePrice: p.wholesalePrice ? Number(p.wholesalePrice) : null,
        minOrderQty: Number(p.minOrderQty),
        qualityGrade: p.qualityGrade,
        isOrganic: p.isOrganic,
        harvestDate: p.harvestDate,
        availableQty: Number(p.inventory?.availableQty ?? 0),
        distanceKm:
          Math.round(haversineKm(lat, lng, Number(p.farmer.farmLat), Number(p.farmer.farmLng)) * 10) / 10,
        farmer: {
          id: p.farmer.id,
          farmName: p.farmer.farmName,
          locality: p.farmer.locality,
          ratingAvg: Number(p.farmer.ratingAvg),
        },
        category: p.category,
      })),
    });
  }),
);

// Price Trends — STRICTLY distinguishes INDICATIVE_MARKET from CONFIRMED_ORDER
insightsRouter.get(
  '/price-trends',
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const cropKey = typeof req.query.cropKey === 'string' ? req.query.cropKey : undefined;

    const indicativeRows = await prisma.marketPriceHistory.findMany({
      where: {
        sourceType: 'INDICATIVE_MARKET',
        ...(cropKey ? { cropKey } : {}),
      },
      orderBy: { recordedDate: 'asc' },
      take: 90,
    });

    // Confirmed transactions aggregated strictly from DELIVERED/COMPLETED OrderItems
    const confirmedItems = await prisma.orderItem.findMany({
      where: {
        order: { status: { in: ['DELIVERED', 'COMPLETED'] } },
      },
      select: {
        unitPrice: true,
        orderedQty: true,
        productNameSnapshot: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'asc' },
      take: 500,
    });

    const confirmedByDate = new Map<string, { sum: number; count: number }>();
    for (const item of confirmedItems) {
      const date = item.createdAt.toISOString().slice(0, 10);
      const prev = confirmedByDate.get(date) ?? { sum: 0, count: 0 };
      prev.sum += Number(item.unitPrice);
      prev.count += 1;
      confirmedByDate.set(date, prev);
    }

    res.status(200).json({
      success: true,
      data: {
        disclaimer:
          'Indicative market prices are reference demo feeds; confirmed order prices reflect actual completed FARM2NEAR transactions only.',
        indicativeSeries: indicativeRows.map((r) => ({
          date: r.recordedDate.toISOString().slice(0, 10),
          cropKey: r.cropKey,
          unit: r.unit,
          minPrice: Number(r.minPrice),
          maxPrice: Number(r.maxPrice),
          avgPrice: Number(r.avgPrice),
          sourceType: 'INDICATIVE_MARKET',
          sourceLabel: r.sourceLabel,
          sampleSize: r.sampleSize,
        })),
        confirmedSeries: [...confirmedByDate.entries()].map(([date, agg]) => ({
          date,
          avgPrice: Math.round((agg.sum / agg.count) * 100) / 100,
          sourceType: 'CONFIRMED_ORDER',
          sampleSize: agg.count,
        })),
      },
    });
  }),
);

// Waste Reduction Alerts (excess / soon-to-expire produce)
insightsRouter.get(
  '/waste-alerts',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const mine = req.query.mine === 'true' && req.user?.farmerProfileId;
    const lat = req.query.lat !== undefined ? Number(req.query.lat) : CHENNAI_DEFAULT_CENTER.lat;
    const lng = req.query.lng !== undefined ? Number(req.query.lng) : CHENNAI_DEFAULT_CENTER.lng;
    const radiusKm = Number(req.query.radiusKm ?? 50);

    const alerts = await prisma.excessProduceAlert.findMany({
      where: {
        isActive: true,
        expiresAt: { gt: new Date() },
        ...(mine
          ? { farmerId: req.user!.farmerProfileId! }
          : { product: { status: 'ACTIVE', deletedAt: null } }),
      },
      include: {
        product: {
          select: {
            id: true,
            name: true,
            nameTa: true,
            unit: true,
            retailPrice: true,
            wholesalePrice: true,
            originLat: true,
            originLng: true,
            expiryDate: true,
          },
        },
        farmer: { select: { id: true, farmName: true, locality: true } },
      },
      orderBy: { expiresAt: 'asc' },
      take: 20,
    });

    const data = alerts
      .map((a) => ({
        ...a,
        discountedPrice: Number(a.discountedPrice),
        availableQty: Number(a.availableQty),
        distanceKm:
          Math.round(
            haversineKm(lat, lng, Number(a.product.originLat), Number(a.product.originLng)) * 10,
          ) / 10,
        product: {
          ...a.product,
          retailPrice: a.product.retailPrice ? Number(a.product.retailPrice) : null,
          wholesalePrice: a.product.wholesalePrice ? Number(a.product.wholesalePrice) : null,
        },
      }))
      .filter((a) => mine || a.distanceKm <= radiusKm);

    res.status(200).json({ success: true, data });
  }),
);

// Demand & Supply insights by category
insightsRouter.get(
  '/demand-supply',
  asyncHandler(async (_req, res) => {
    const prisma = getPrisma();
    const categories = await prisma.productCategory.findMany({
      where: { isActive: true, deletedAt: null },
      select: {
        id: true,
        name: true,
        nameTa: true,
        slug: true,
        products: {
          where: { status: 'ACTIVE', deletedAt: null },
          select: {
            inventory: { select: { availableQty: true } },
            orderItems: { select: { orderedQty: true } },
          },
        },
      },
      orderBy: { sortOrder: 'asc' },
    });

    res.status(200).json({
      success: true,
      data: categories.map((c) => {
        const supplyQty = c.products.reduce(
          (s, p) => s + Number(p.inventory?.availableQty ?? 0),
          0,
        );
        const demandQty = c.products.reduce(
          (s, p) => s + p.orderItems.reduce((os, i) => os + Number(i.orderedQty), 0),
          0,
        );
        return {
          categoryId: c.id,
          name: c.name,
          nameTa: c.nameTa,
          slug: c.slug,
          activeListings: c.products.length,
          supplyQty: Math.round(supplyQty * 10) / 10,
          demandQty: Math.round(demandQty * 10) / 10,
        };
      }),
    });
  }),
);

// Smart Recommendations (nearby + organic/fresh/rated)
insightsRouter.get(
  '/recommendations',
  optionalAuth,
  noCache,
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const lat = req.query.lat !== undefined ? Number(req.query.lat) : CHENNAI_DEFAULT_CENTER.lat;
    const lng = req.query.lng !== undefined ? Number(req.query.lng) : CHENNAI_DEFAULT_CENTER.lng;
    const box = boundingBox(lat, lng, 50);

    const products = await prisma.product.findMany({
      where: {
        status: 'ACTIVE',
        deletedAt: null,
        originLat: { gte: box.minLat, lte: box.maxLat },
        originLng: { gte: box.minLng, lte: box.maxLng },
        farmer: { verificationStatus: 'APPROVED', user: { accountStatus: 'ACTIVE' } },
      },
      include: {
        farmer: { select: { id: true, farmName: true, locality: true, ratingAvg: true } },
        inventory: { select: { availableQty: true } },
        category: { select: { name: true, slug: true } },
      },
      orderBy: [{ isFeatured: 'desc' }, { ratingAvg: 'desc' }, { harvestDate: 'desc' }],
      take: 8,
    });

    res.status(200).json({
      success: true,
      data: products.map((p) => ({
        ...p,
        retailPrice: p.retailPrice ? Number(p.retailPrice) : null,
        wholesalePrice: p.wholesalePrice ? Number(p.wholesalePrice) : null,
        distanceKm:
          Math.round(haversineKm(lat, lng, Number(p.originLat), Number(p.originLng)) * 10) / 10,
        availableQty: Number(p.inventory?.availableQty ?? 0),
        farmer: { ...p.farmer, ratingAvg: Number(p.farmer.ratingAvg) },
      })),
    });
  }),
);
