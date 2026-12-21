import crypto from 'node:crypto';
import { Router } from 'express';
import { safeTextSchema, uuidSchema } from '@farm2near/shared';
import { z } from 'zod';
import { getPrisma } from '../../config/prisma.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { createNotification } from '../../services/notification.service.js';
import { AppError } from '../../utils/apiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { writeAuditLog } from '../../utils/audit.js';

export const disputesRouter = Router();
disputesRouter.use(requireAuth);

disputesRouter.post(
  '/',
  validate({
    body: z.object({
      orderId: uuidSchema,
      reason: z.enum([
        'QUALITY_ISSUE',
        'SHORT_QUANTITY',
        'DAMAGED_GOODS',
        'LATE_DELIVERY',
        'NON_DELIVERY',
        'PRICE_MISMATCH',
        'OTHER',
      ]),
      description: safeTextSchema(10, 2000),
      requestedRefundAmount: z.coerce.number().positive().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const order = await prisma.order.findUnique({
      where: { id: req.body.orderId },
      include: { farmer: { select: { userId: true } } },
    });
    if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found');
    const isBuyer = order.buyerId === req.user!.id;
    const isFarmer = order.farmer.userId === req.user!.id;
    if (!isBuyer && !isFarmer) {
      throw new AppError(403, 'FORBIDDEN', 'Only order participants can open a dispute');
    }

    const ticketNumber = `DSP-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const againstUserId = isBuyer ? order.farmer.userId : order.buyerId;

    const dispute = await prisma.$transaction(async (tx) => {
      const created = await tx.dispute.create({
        data: {
          ticketNumber,
          orderId: order.id,
          openedById: req.user!.id,
          againstUserId,
          reason: req.body.reason,
          description: req.body.description,
          requestedRefundAmount: req.body.requestedRefundAmount ?? null,
          status: 'OPEN',
        },
      });
      await tx.order.update({ where: { id: order.id }, data: { status: 'DISPUTED' } });
      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          fromStatus: order.status,
          toStatus: 'DISPUTED',
          actorId: req.user!.id,
          actorRole: req.user!.role,
          reason: `Dispute opened: ${ticketNumber}`,
        },
      });
      return created;
    });

    res.status(201).json({ success: true, data: dispute });
  }),
);

disputesRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const where =
      req.user!.role === 'ADMIN'
        ? {}
        : { OR: [{ openedById: req.user!.id }, { againstUserId: req.user!.id }] };
    const rows = await prisma.dispute.findMany({
      where,
      include: {
        order: { select: { orderNumber: true, totalAmount: true, status: true } },
        openedBy: { select: { fullName: true, role: true } },
        againstUser: { select: { fullName: true, role: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.status(200).json({ success: true, data: rows });
  }),
);

export const reportsRouter = Router();
reportsRouter.use(requireAuth);

reportsRouter.post(
  '/',
  validate({
    body: z.object({
      targetType: z.enum(['USER', 'PRODUCT', 'REVIEW']),
      targetId: uuidSchema,
      reason: safeTextSchema(3, 120),
      details: safeTextSchema(5, 1000),
    }),
  }),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const report = await prisma.report.create({
      data: { ...req.body, reporterId: req.user!.id, status: 'OPEN' },
    });
    res.status(201).json({ success: true, data: report });
  }),
);

export const adminRouter = Router();
adminRouter.use(requireAuth, requireRole('ADMIN'));

function csvSafe(val: unknown): string {
  const s = String(val ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

adminRouter.get(
  '/analytics/overview',
  asyncHandler(async (_req, res) => {
    const prisma = getPrisma();
    const [farmers, wholesalers, consumers, products, orders, pendingVerifications, openDisputes] =
      await Promise.all([
        prisma.user.count({ where: { role: 'FARMER', deletedAt: null } }),
        prisma.user.count({ where: { role: 'WHOLESALER', deletedAt: null } }),
        prisma.user.count({ where: { role: 'CONSUMER', deletedAt: null } }),
        prisma.product.count({ where: { deletedAt: null } }),
        prisma.order.findMany({
          select: {
            totalAmount: true,
            status: true,
            createdAt: true,
            farmer: { select: { district: true } },
            items: { select: { productNameSnapshot: true, orderedQty: true } },
          },
        }),
        prisma.verificationRequest.count({ where: { status: 'PENDING' } }),
        prisma.dispute.count({ where: { status: { in: ['OPEN', 'UNDER_REVIEW'] } } }),
      ]);

    const totalTransactionValue = orders
      .filter((o) => o.status !== 'CANCELLED')
      .reduce((s, o) => s + Number(o.totalAmount), 0);

    const cropMap = new Map<string, number>();
    const locMap = new Map<string, number>();
    const monthMap = new Map<string, number>();

    for (const o of orders) {
      if (o.status === 'CANCELLED') continue;
      locMap.set(o.farmer.district, (locMap.get(o.farmer.district) ?? 0) + 1);
      const m = o.createdAt.toISOString().slice(0, 7);
      monthMap.set(m, Math.round(((monthMap.get(m) ?? 0) + Number(o.totalAmount)) * 100) / 100);
      for (const item of o.items) {
        cropMap.set(
          item.productNameSnapshot,
          (cropMap.get(item.productNameSnapshot) ?? 0) + Number(item.orderedQty),
        );
      }
    }

    res.status(200).json({
      success: true,
      data: {
        totalFarmers: farmers,
        totalWholesalers: wholesalers,
        totalConsumers: consumers,
        totalProducts: products,
        totalOrders: orders.length,
        totalTransactionValue: Math.round(totalTransactionValue * 100) / 100,
        pendingVerifications,
        openDisputes,
        popularCrops: [...cropMap.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 6)
          .map(([name, qty]) => ({ name, qty: Math.round(qty * 10) / 10 })),
        activeLocations: [...locMap.entries()]
          .sort((a, b) => b[1] - a[1])
          .map(([district, orderCount]) => ({ district, orderCount })),
        monthlySalesTrends: [...monthMap.entries()]
          .sort()
          .map(([month, value]) => ({ month, value })),
      },
    });
  }),
);

adminRouter.get(
  '/users',
  asyncHandler(async (_req, res) => {
    const prisma = getPrisma();
    const users = await prisma.user.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        role: true,
        accountStatus: true,
        createdAt: true,
        lastLoginAt: true,
        farmerProfile: { select: { id: true, farmName: true, verificationStatus: true, district: true } },
        buyerProfile: { select: { id: true, businessName: true, verificationStatus: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    res.status(200).json({ success: true, data: users });
  }),
);

adminRouter.patch(
  '/users/:id/status',
  validate({
    params: z.object({ id: uuidSchema }),
    body: z.object({
      accountStatus: z.enum(['ACTIVE', 'SUSPENDED', 'DEACTIVATED']),
      reason: safeTextSchema(3, 300),
    }),
  }),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const target = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!target) throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    if (target.id === req.user!.id) {
      throw new AppError(400, 'SELF_ACTION_BLOCKED', 'Admins cannot suspend their own account');
    }

    const updated = await prisma.$transaction(async (tx) => {
      const next = await tx.user.update({
        where: { id: target.id },
        data: {
          accountStatus: req.body.accountStatus,
          suspendedReason: req.body.accountStatus === 'ACTIVE' ? null : req.body.reason,
          suspendedAt: req.body.accountStatus === 'ACTIVE' ? null : new Date(),
          suspendedById: req.body.accountStatus === 'ACTIVE' ? null : req.user!.id,
          ...(req.body.accountStatus !== 'ACTIVE' ? { tokenVersion: { increment: 1 } } : {}),
        },
        select: { id: true, email: true, fullName: true, role: true, accountStatus: true },
      });
      await writeAuditLog(
        {
          actorId: req.user!.id,
          actorRole: 'ADMIN',
          action: `USER_${req.body.accountStatus}`,
          entityType: 'User',
          entityId: target.id,
          beforeState: { accountStatus: target.accountStatus },
          afterState: { accountStatus: req.body.accountStatus, reason: req.body.reason },
          req,
        },
        tx,
      );
      return next;
    });

    res.status(200).json({ success: true, data: updated });
  }),
);

adminRouter.get(
  '/verifications',
  asyncHandler(async (_req, res) => {
    const prisma = getPrisma();
    const rows = await prisma.verificationRequest.findMany({
      include: {
        farmerProfile: {
          include: { user: { select: { fullName: true, email: true, phone: true } } },
        },
      },
      orderBy: [{ status: 'asc' }, { submittedAt: 'desc' }],
    });
    res.status(200).json({ success: true, data: rows });
  }),
);

adminRouter.patch(
  '/verifications/:id',
  validate({
    params: z.object({ id: uuidSchema }),
    body: z.object({
      status: z.enum(['APPROVED', 'REJECTED']),
      rejectionReason: safeTextSchema(0, 300).optional(),
      adminNotes: safeTextSchema(0, 500).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const vReq = await prisma.verificationRequest.findUnique({
      where: { id: req.params.id },
      include: { farmerProfile: true },
    });
    if (!vReq) throw new AppError(404, 'VERIFICATION_NOT_FOUND', 'Verification request not found');

    const updated = await prisma.$transaction(async (tx) => {
      const next = await tx.verificationRequest.update({
        where: { id: vReq.id },
        data: {
          status: req.body.status,
          rejectionReason: req.body.rejectionReason ?? null,
          adminNotes: req.body.adminNotes ?? null,
          reviewedById: req.user!.id,
          reviewedAt: new Date(),
        },
      });
      await tx.farmerProfile.update({
        where: { id: vReq.farmerProfileId },
        data: {
          verificationStatus: req.body.status,
          verifiedAt: req.body.status === 'APPROVED' ? new Date() : null,
        },
      });
      await createNotification(
        {
          userId: vReq.farmerProfile.userId,
          type: 'VERIFICATION_UPDATE',
          title: `Verification ${req.body.status}`,
          body:
            req.body.status === 'APPROVED'
              ? 'Your farm account is approved! You can now publish live products.'
              : `Your verification was rejected: ${req.body.rejectionReason || 'Please re-submit clear documents.'}`,
          entityType: 'VerificationRequest',
          entityId: vReq.id,
          actionUrl: '/farmer/profile',
        },
        tx,
      );
      await writeAuditLog(
        {
          actorId: req.user!.id,
          actorRole: 'ADMIN',
          action: `FARMER_VERIFY_${req.body.status}`,
          entityType: 'FarmerProfile',
          entityId: vReq.farmerProfileId,
          beforeState: { status: vReq.status },
          afterState: { status: req.body.status, rejectionReason: req.body.rejectionReason ?? null },
          req,
        },
        tx,
      );
      return next;
    });

    res.status(200).json({ success: true, data: updated });
  }),
);

adminRouter.get(
  '/products',
  asyncHandler(async (_req, res) => {
    const prisma = getPrisma();
    const products = await prisma.product.findMany({
      where: { deletedAt: null },
      include: {
        farmer: { select: { farmName: true, locality: true, verificationStatus: true } },
        category: { select: { name: true } },
        inventory: { select: { availableQty: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    res.status(200).json({
      success: true,
      data: products.map((p) => ({
        ...p,
        retailPrice: p.retailPrice ? Number(p.retailPrice) : null,
        wholesalePrice: p.wholesalePrice ? Number(p.wholesalePrice) : null,
        availableQty: Number(p.inventory?.availableQty ?? 0),
      })),
    });
  }),
);

adminRouter.patch(
  '/products/:id/moderate',
  validate({
    params: z.object({ id: uuidSchema }),
    body: z.object({
      status: z.enum(['ACTIVE', 'PAUSED', 'REMOVED_BY_ADMIN']),
      reason: safeTextSchema(3, 300),
    }),
  }),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const product = await prisma.product.findUnique({ where: { id: req.params.id } });
    if (!product) throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
    const updated = await prisma.product.update({
      where: { id: product.id },
      data: { status: req.body.status },
    });
    await writeAuditLog({
      actorId: req.user!.id,
      actorRole: 'ADMIN',
      action: 'PRODUCT_MODERATED',
      entityType: 'Product',
      entityId: product.id,
      beforeState: { status: product.status },
      afterState: { status: req.body.status, reason: req.body.reason },
      req,
    });
    res.status(200).json({ success: true, data: updated });
  }),
);

adminRouter.get(
  '/disputes',
  asyncHandler(async (_req, res) => {
    const prisma = getPrisma();
    const disputes = await prisma.dispute.findMany({
      include: {
        order: { select: { orderNumber: true, totalAmount: true, status: true } },
        openedBy: { select: { fullName: true, email: true } },
        againstUser: { select: { fullName: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.status(200).json({ success: true, data: disputes });
  }),
);

adminRouter.patch(
  '/disputes/:id/resolve',
  validate({
    params: z.object({ id: uuidSchema }),
    body: z.object({
      status: z.enum(['UNDER_REVIEW', 'RESOLVED_REFUND', 'RESOLVED_PARTIAL_REFUND', 'RESOLVED_NO_ACTION', 'CLOSED']),
      resolutionNotes: safeTextSchema(5, 1000),
      resolvedRefundAmount: z.coerce.number().min(0).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const dispute = await prisma.dispute.findUnique({ where: { id: req.params.id } });
    if (!dispute) throw new AppError(404, 'DISPUTE_NOT_FOUND', 'Dispute not found');
    const updated = await prisma.dispute.update({
      where: { id: dispute.id },
      data: {
        status: req.body.status,
        resolutionNotes: req.body.resolutionNotes,
        resolvedRefundAmount: req.body.resolvedRefundAmount ?? null,
        assignedAdminId: req.user!.id,
        ...(req.body.status.startsWith('RESOLVED_') || req.body.status === 'CLOSED'
          ? { resolvedAt: new Date() }
          : {}),
      },
    });
    await writeAuditLog({
      actorId: req.user!.id,
      actorRole: 'ADMIN',
      action: 'DISPUTE_RESOLVED',
      entityType: 'Dispute',
      entityId: dispute.id,
      beforeState: { status: dispute.status },
      afterState: { status: req.body.status, resolutionNotes: req.body.resolutionNotes },
      req,
    });
    res.status(200).json({ success: true, data: updated });
  }),
);

adminRouter.get(
  '/reports',
  asyncHandler(async (_req, res) => {
    const prisma = getPrisma();
    const reports = await prisma.report.findMany({
      include: { reporter: { select: { fullName: true, email: true } } },
      orderBy: { createdAt: 'desc' },
    });
    res.status(200).json({ success: true, data: reports });
  }),
);

adminRouter.get(
  '/audit-logs',
  asyncHandler(async (_req, res) => {
    const prisma = getPrisma();
    const logs = await prisma.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.status(200).json({ success: true, data: logs });
  }),
);

adminRouter.get(
  '/export/:dataset',
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const dataset = req.params.dataset;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="farm2near-${dataset}.csv"`);

    if (dataset === 'orders') {
      const rows = await prisma.order.findMany({
        select: { orderNumber: true, orderType: true, status: true, totalAmount: true, paymentMethod: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
        take: 1000,
      });
      const csv = [
        'orderNumber,orderType,status,totalAmount,paymentMethod,createdAt',
        ...rows.map((r) =>
          [r.orderNumber, r.orderType, r.status, r.totalAmount, r.paymentMethod, r.createdAt.toISOString()]
            .map(csvSafe)
            .join(','),
        ),
      ].join('\n');
      res.send(csv);
      return;
    }

    const users = await prisma.user.findMany({
      select: { email: true, fullName: true, role: true, accountStatus: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
      take: 1000,
    });
    const csv = [
      'email,fullName,role,accountStatus,createdAt',
      ...users.map((u) => [u.email, u.fullName, u.role, u.accountStatus, u.createdAt.toISOString()].map(csvSafe).join(',')),
    ].join('\n');
    res.send(csv);
  }),
);
