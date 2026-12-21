import crypto from 'node:crypto';
import { Router } from 'express';
import { boundingBox, CHENNAI_DEFAULT_CENTER, haversineKm } from '@farm2near/shared';
import { env } from '../../config/env.js';
import { getPrisma } from '../../config/prisma.js';
import { noCache } from '../../middleware/noCache.js';
import { geocodeRateLimiter } from '../../middleware/rateLimit.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

export const discoveryRouter = Router();

discoveryRouter.get(
  '/farmers',
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const lat = req.query.lat !== undefined ? Number(req.query.lat) : CHENNAI_DEFAULT_CENTER.lat;
    const lng = req.query.lng !== undefined ? Number(req.query.lng) : CHENNAI_DEFAULT_CENTER.lng;
    const radiusKm = Number(req.query.radiusKm ?? 50);
    const validRadius = [5, 10, 20, 50].includes(radiusKm) ? radiusKm : 50;
    const organicOnly = req.query.organic === 'true';

    const box = boundingBox(lat, lng, validRadius);
    const farmers = await prisma.farmerProfile.findMany({
      where: {
        deletedAt: null,
        verificationStatus: 'APPROVED',
        user: { accountStatus: 'ACTIVE', deletedAt: null },
        farmLat: { gte: box.minLat, lte: box.maxLat },
        farmLng: { gte: box.minLng, lte: box.maxLng },
        ...(organicOnly ? { isOrganicCertified: true } : {}),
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
        _count: {
          select: { products: { where: { status: 'ACTIVE', deletedAt: null } } },
        },
      },
    });

    const data = farmers
      .map((f) => {
        const fLat = Number(f.farmLat);
        const fLng = Number(f.farmLng);
        const distanceKm = Math.round(haversineKm(lat, lng, fLat, fLng) * 10) / 10;
        return {
          ...f,
          farmLat: fLat,
          farmLng: fLng,
          ratingAvg: Number(f.ratingAvg),
          distanceKm,
          activeProductCount: f._count.products,
          _count: undefined,
        };
      })
      .filter((f) => f.distanceKm <= validRadius)
      .sort((a, b) => a.distanceKm - b.distanceKm);

    res.status(200).json({ success: true, data });
  }),
);

discoveryRouter.get(
  '/nearby',
  noCache,
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const lat = req.query.lat !== undefined ? Number(req.query.lat) : CHENNAI_DEFAULT_CENTER.lat;
    const lng = req.query.lng !== undefined ? Number(req.query.lng) : CHENNAI_DEFAULT_CENTER.lng;
    const radiusKm = Number(req.query.radiusKm ?? 50);
    const validRadius = [5, 10, 20, 50].includes(radiusKm) ? radiusKm : 50;
    const limit = Math.min(Math.max(Number(req.query.limit ?? 12) || 12, 1), 50);
    const box = boundingBox(lat, lng, validRadius);

    const products = await prisma.product.findMany({
      where: {
        status: 'ACTIVE',
        deletedAt: null,
        originLat: { gte: box.minLat, lte: box.maxLat },
        originLng: { gte: box.minLng, lte: box.maxLng },
        farmer: {
          deletedAt: null,
          verificationStatus: 'APPROVED',
          user: { accountStatus: 'ACTIVE', deletedAt: null },
        },
      },
      include: {
        category: { select: { id: true, slug: true, name: true, nameTa: true, nameHi: true } },
        farmer: {
          select: {
            id: true,
            farmName: true,
            farmNameTa: true,
            locality: true,
            district: true,
            ratingAvg: true,
          },
        },
        images: { where: { isPrimary: true }, take: 1 },
        inventory: { select: { availableQty: true } },
        excessProduceAlerts: {
          where: { isActive: true, expiresAt: { gt: new Date() } },
          take: 1,
        },
      },
    });

    const data = products
      .map((p) => {
        const d = Math.round(haversineKm(lat, lng, Number(p.originLat), Number(p.originLng)) * 10) / 10;
        return {
          ...p,
          retailPrice: p.retailPrice ? Number(p.retailPrice) : null,
          wholesalePrice: p.wholesalePrice ? Number(p.wholesalePrice) : null,
          minOrderQty: Number(p.minOrderQty),
          originLat: Number(p.originLat),
          originLng: Number(p.originLng),
          distanceKm: d,
          inventory: p.inventory ? { availableQty: Number(p.inventory.availableQty) } : null,
          farmer: { ...p.farmer, ratingAvg: Number(p.farmer.ratingAvg) },
          excessProduceAlerts: p.excessProduceAlerts.map((a) => ({
            ...a,
            discountedPrice: Number(a.discountedPrice),
            availableQty: Number(a.availableQty),
          })),
        };
      })
      .filter((p) => p.distanceKm <= validRadius)
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, limit);

    res.status(200).json({ success: true, data });
  }),
);

discoveryRouter.get(
  '/stats',
  asyncHandler(async (_req, res) => {
    const prisma = getPrisma();
    const [farmers, products, orders, categories] = await Promise.all([
      prisma.farmerProfile.count({ where: { verificationStatus: 'APPROVED', deletedAt: null } }),
      prisma.product.count({ where: { status: 'ACTIVE', deletedAt: null } }),
      prisma.order.count(),
      prisma.productCategory.count({ where: { isActive: true, deletedAt: null } }),
    ]);
    res.status(200).json({ success: true, data: { farmers, products, orders, categories } });
  }),
);

// Rate-limited, DB-cached OSM Nominatim forward geocoding proxy
discoveryRouter.get(
  '/geocode',
  geocodeRateLimiter,
  asyncHandler(async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (q.length < 2) {
      res.status(200).json({ success: true, data: [] });
      return;
    }

    const prisma = getPrisma();
    const normalized = q.toLowerCase();
    const cacheKey = crypto.createHash('sha256').update(`fwd:${normalized}`).digest('hex');
    const cached = await prisma.geocodeCache.findUnique({ where: { cacheKey } });
    if (cached && cached.expiresAt > new Date()) {
      await prisma.geocodeCache.update({
        where: { id: cached.id },
        data: { hitCount: { increment: 1 } },
      });
      res.status(200).json({
        success: true,
        data: [
          {
            displayName: cached.displayName,
            lat: Number(cached.latitude),
            lng: Number(cached.longitude),
            locality: cached.locality,
            city: cached.city,
            district: cached.district,
            state: cached.state,
            pincode: cached.pincode,
            cached: true,
          },
        ],
      });
      return;
    }

    try {
      const url = new URL('/search', env.GEOCODING_PROVIDER_URL);
      url.searchParams.set('q', q);
      url.searchParams.set('format', 'json');
      url.searchParams.set('limit', '5');
      url.searchParams.set('countrycodes', 'in');
      url.searchParams.set('addressdetails', '1');

      const response = await fetch(url.toString(), {
        headers: { 'User-Agent': env.GEOCODING_USER_AGENT },
        signal: AbortSignal.timeout(6000),
      });
      if (!response.ok) {
        res.status(200).json({ success: true, data: [] });
        return;
      }
      const rows = (await response.json()) as Array<{
        lat: string;
        lon: string;
        display_name: string;
        address?: Record<string, string>;
      }>;
      if (rows.length > 0) {
        const first = rows[0];
        const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
        await prisma.geocodeCache.upsert({
          where: { cacheKey },
          update: { hitCount: { increment: 1 }, expiresAt },
          create: {
            cacheKey,
            queryType: 'FORWARD',
            rawQuery: q,
            latitude: Number(first.lat),
            longitude: Number(first.lon),
            displayName: first.display_name,
            locality: first.address?.suburb || first.address?.neighbourhood || first.address?.village || null,
            city: first.address?.city || first.address?.town || null,
            district: first.address?.state_district || first.address?.county || null,
            state: first.address?.state || null,
            pincode: first.address?.postcode || null,
            rawResponse: first as never,
            expiresAt,
          },
        });
      }
      res.status(200).json({
        success: true,
        data: rows.map((r) => ({
          displayName: r.display_name,
          lat: Number(r.lat),
          lng: Number(r.lon),
          locality: r.address?.suburb || r.address?.neighbourhood || r.address?.village || null,
          city: r.address?.city || r.address?.town || null,
          pincode: r.address?.postcode || null,
          cached: false,
        })),
      });
    } catch {
      res.status(200).json({ success: true, data: [] });
    }
  }),
);
