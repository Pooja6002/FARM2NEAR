import crypto from 'node:crypto';
import { Router } from 'express';
import { currencyAmountSchema, quantitySchema, safeTextSchema, uuidSchema } from '@farm2near/shared';
import { z } from 'zod';
import { getPrisma } from '../../config/prisma.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { emitToRoom, emitToUser } from '../../realtime/socket.js';
import { createNotification } from '../../services/notification.service.js';
import { AppError } from '../../utils/apiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

export const negotiationsRouter = Router();
negotiationsRouter.use(requireAuth, requireRole('WHOLESALER', 'FARMER', 'ADMIN'));

const createRfqSchema = z.object({
  productId: uuidSchema,
  requestedQty: quantitySchema,
  proposedUnitPrice: currencyAmountSchema,
  deliveryPreference: z
    .enum(['FARM_PICKUP', 'LOCAL_DELIVERY', 'SELLER_TRANSPORT', 'BUYER_PICKUP_BULK'])
    .default('BUYER_PICKUP_BULK'),
  neededByDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  message: safeTextSchema(0, 500).optional(),
});

const respondRfqSchema = z.object({
  action: z.enum(['COUNTER', 'ACCEPT', 'REJECT', 'WITHDRAW']),
  proposedUnitPrice: currencyAmountSchema.optional(),
  proposedQty: quantitySchema.optional(),
  message: safeTextSchema(0, 500).optional(),
});

function genRfqNumber() {
  return `RFQ-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

function serializeNeg(n: Record<string, unknown>) {
  return {
    ...n,
    requestedQty: Number(n.requestedQty),
    listedWholesalePrice: Number(n.listedWholesalePrice),
    proposedUnitPrice: Number(n.proposedUnitPrice),
    currentUnitPrice: Number(n.currentUnitPrice),
    agreedUnitPrice: n.agreedUnitPrice !== null && n.agreedUnitPrice !== undefined ? Number(n.agreedUnitPrice) : null,
  };
}

negotiationsRouter.post(
  '/',
  requireRole('WHOLESALER'),
  validate({ body: createRfqSchema }),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const product = await prisma.product.findFirst({
      where: {
        id: req.body.productId,
        status: 'ACTIVE',
        deletedAt: null,
        listingMode: { in: ['B2B_ONLY', 'BOTH'] },
        farmer: { verificationStatus: 'APPROVED' },
      },
      include: { farmer: { select: { id: true, userId: true, farmName: true } } },
    });
    if (!product) {
      throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Bulk product not available for negotiation');
    }

    const neg = await prisma.$transaction(async (tx) => {
      const created = await tx.negotiation.create({
        data: {
          rfqNumber: genRfqNumber(),
          productId: product.id,
          buyerId: req.user!.id,
          farmerId: product.farmerId,
          requestedQty: req.body.requestedQty,
          unit: product.unit,
          listedWholesalePrice: product.wholesalePrice ?? product.retailPrice ?? req.body.proposedUnitPrice,
          proposedUnitPrice: req.body.proposedUnitPrice,
          currentUnitPrice: req.body.proposedUnitPrice,
          lastOfferByRole: 'WHOLESALER',
          deliveryPreference: req.body.deliveryPreference,
          neededByDate: req.body.neededByDate ? new Date(`${req.body.neededByDate}T00:00:00.000Z`) : null,
          status: 'OPEN',
          expiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000),
          messages: {
            create: {
              senderId: req.user!.id,
              senderRole: 'WHOLESALER',
              proposedUnitPrice: req.body.proposedUnitPrice,
              proposedQty: req.body.requestedQty,
              message: req.body.message ?? `Requested ${req.body.requestedQty} ${product.unit} at ₹${req.body.proposedUnitPrice}/${product.unit}.`,
            },
          },
        },
        include: { messages: true, product: { select: { name: true, nameTa: true, unit: true } } },
      });

      await createNotification(
        {
          userId: product.farmer.userId,
          type: 'PRICE_NEGOTIATION',
          title: `New RFQ ${created.rfqNumber}`,
          body: `${req.user!.fullName} offered ₹${req.body.proposedUnitPrice}/${product.unit} for ${req.body.requestedQty} ${product.unit} of ${product.name}.`,
          entityType: 'Negotiation',
          entityId: created.id,
          actionUrl: '/farmer/orders',
        },
        tx,
      );

      return created;
    });

    res.status(201).json({ success: true, data: serializeNeg(neg as never) });
  }),
);

negotiationsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const statusParam = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const statuses = statusParam ? statusParam.split(',').map((s) => s.trim()).filter(Boolean) : undefined;

    const where =
      req.user!.role === 'ADMIN'
        ? {}
        : req.user!.role === 'FARMER'
          ? { farmerId: req.user!.farmerProfileId ?? '__none__' }
          : { buyerId: req.user!.id };

    const rows = await prisma.negotiation.findMany({
      where: {
        ...where,
        ...(statuses && statuses.length > 0 ? { status: { in: statuses as never } } : {}),
      },
      include: {
        product: { select: { id: true, name: true, nameTa: true, unit: true, wholesalePrice: true } },
        farmer: { select: { id: true, farmName: true, locality: true, userId: true } },
        buyer: { select: { id: true, fullName: true, buyerProfile: { select: { businessName: true } } } },
        messages: { orderBy: { createdAt: 'asc' } },
      },
      orderBy: { updatedAt: 'desc' },
    });

    res.status(200).json({ success: true, data: rows.map((r) => serializeNeg(r as never)) });
  }),
);

negotiationsRouter.patch(
  '/:id/respond',
  validate({ params: z.object({ id: uuidSchema }), body: respondRfqSchema }),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const neg = await prisma.negotiation.findUnique({
      where: { id: req.params.id },
      include: { farmer: { select: { userId: true } }, product: { select: { name: true } } },
    });
    if (!neg) throw new AppError(404, 'NEGOTIATION_NOT_FOUND', 'Negotiation not found');

    const isBuyer = neg.buyerId === req.user!.id;
    const isFarmer = neg.farmer.userId === req.user!.id;
    if (!isBuyer && !isFarmer && req.user!.role !== 'ADMIN') {
      throw new AppError(403, 'FORBIDDEN', 'Not a participant in this negotiation');
    }

    if (['REJECTED', 'EXPIRED', 'WITHDRAWN', 'CONVERTED_TO_ORDER'].includes(neg.status)) {
      throw new AppError(409, 'NEGOTIATION_CLOSED', `Negotiation is already ${neg.status}`);
    }

    const { action, proposedUnitPrice, proposedQty, message } = req.body;
    let nextStatus = neg.status;
    let agreedUnitPrice = neg.agreedUnitPrice;
    let currentUnitPrice = Number(neg.currentUnitPrice);
    let reqQty = Number(neg.requestedQty);

    if (action === 'COUNTER') {
      if (!proposedUnitPrice) {
        throw new AppError(400, 'PRICE_REQUIRED', 'Counter-offer requires a proposed unit price');
      }
      nextStatus = isFarmer ? 'COUNTER_BY_FARMER' : 'COUNTER_BY_BUYER';
      currentUnitPrice = proposedUnitPrice;
      if (proposedQty) reqQty = proposedQty;
    } else if (action === 'ACCEPT') {
      nextStatus = 'ACCEPTED';
      agreedUnitPrice = neg.currentUnitPrice;
    } else if (action === 'REJECT') {
      nextStatus = 'REJECTED';
    } else if (action === 'WITHDRAW') {
      if (!isBuyer) throw new AppError(403, 'FORBIDDEN', 'Only the buyer can withdraw an RFQ');
      nextStatus = 'WITHDRAWN';
    }

    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.negotiation.update({
        where: { id: neg.id },
        data: {
          status: nextStatus,
          currentUnitPrice,
          requestedQty: reqQty,
          agreedUnitPrice,
          lastOfferByRole: req.user!.role,
          ...(action === 'ACCEPT' ? { acceptedAt: new Date() } : {}),
          ...(action === 'REJECT' || action === 'WITHDRAW' ? { closedAt: new Date() } : {}),
          messages: {
            create: {
              senderId: req.user!.id,
              senderRole: req.user!.role,
              proposedUnitPrice: proposedUnitPrice ?? null,
              proposedQty: proposedQty ?? null,
              message: message ?? `${action} offer${proposedUnitPrice ? ` at ₹${proposedUnitPrice}` : ''}`,
            },
          },
        },
        include: { messages: { orderBy: { createdAt: 'asc' } } },
      });

      const targetId = isBuyer ? neg.farmer.userId : neg.buyerId;
      await createNotification(
        {
          userId: targetId,
          type: 'PRICE_NEGOTIATION',
          title: `RFQ ${neg.rfqNumber}: ${nextStatus.replace(/_/g, ' ')}`,
          body: message || `${req.user!.fullName} responded (${action}) on ${neg.product.name}.`,
          entityType: 'Negotiation',
          entityId: neg.id,
          actionUrl: targetId === neg.buyerId ? '/wholesaler/negotiations' : '/farmer/orders',
        },
        tx,
      );

      emitToRoom(`negotiation:${neg.id}`, 'negotiation:updated', {
        negotiationId: neg.id,
        status: nextStatus,
        currentUnitPrice,
      });
      emitToUser(targetId, 'negotiation:updated', {
        negotiationId: neg.id,
        status: nextStatus,
        currentUnitPrice,
      });

      return saved;
    });

    res.status(200).json({ success: true, data: serializeNeg(updated as never) });
  }),
);

// Convert ACCEPTED negotiation into a real B2B Order with atomic stock decrement
negotiationsRouter.post(
  '/:id/convert-order',
  requireRole('WHOLESALER'),
  validate({
    params: z.object({ id: uuidSchema }),
    body: z.object({
      deliveryAddressId: uuidSchema,
      paymentMethod: z.enum(['RAZORPAY', 'COD']).default('COD'),
    }),
  }),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const neg = await prisma.negotiation.findFirst({
      where: { id: req.params.id, buyerId: req.user!.id },
      include: { product: { include: { farmer: true } } },
    });
    if (!neg) throw new AppError(404, 'NEGOTIATION_NOT_FOUND', 'Negotiation not found');
    if (neg.status !== 'ACCEPTED' || !neg.agreedUnitPrice) {
      throw new AppError(409, 'NOT_ACCEPTED', 'Only accepted negotiations can be converted to an order');
    }

    const address = await prisma.address.findFirst({
      where: { id: req.body.deliveryAddressId, userId: req.user!.id, deletedAt: null },
    });
    if (!address) throw new AppError(404, 'ADDRESS_NOT_FOUND', 'Delivery address not found');

    const qty = Number(neg.requestedQty);
    const unitPrice = Number(neg.agreedUnitPrice);
    const subtotal = Math.round(qty * unitPrice * 100) / 100;
    const orderNumber = `F2N-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const invoiceNumber = `INV-${new Date().toISOString().slice(0, 7).replace(/-/g, '')}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    const order = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT id FROM "Inventory" WHERE "productId" = ${neg.productId}::uuid FOR UPDATE
      `;
      const updatedRows = await tx.$executeRaw`
        UPDATE "Inventory"
        SET "availableQty" = "availableQty" - ${qty},
            "reservedQty" = "reservedQty" + ${qty},
            "version" = "version" + 1
        WHERE "productId" = ${neg.productId}::uuid AND "availableQty" >= ${qty}
      `;
      if (Number(updatedRows) !== 1) {
        throw new AppError(409, 'INSUFFICIENT_STOCK', 'Insufficient stock to convert this quote');
      }

      const created = await tx.order.create({
        data: {
          orderNumber,
          orderType: 'B2B_BULK',
          buyerId: req.user!.id,
          farmerId: neg.farmerId,
          negotiationId: neg.id,
          deliveryAddressId: address.id,
          addressSnapshot: {
            label: address.label,
            recipientName: address.recipientName,
            line1: address.line1,
            locality: address.locality,
            city: address.city,
            pincode: address.pincode,
          },
          status: 'ACCEPTED',
          confirmedAt: new Date(),
          paymentMethod: req.body.paymentMethod,
          paymentStatus: req.body.paymentMethod === 'COD' ? 'COD_PENDING' : 'PENDING',
          subtotal,
          deliveryFee: 0,
          totalAmount: subtotal,
          items: {
            create: {
              productId: neg.productId,
              productNameSnapshot: neg.product.name,
              productNameTaSnapshot: neg.product.nameTa,
              unitSnapshot: neg.unit,
              gradeSnapshot: neg.product.qualityGrade,
              orderedQty: qty,
              unitPrice,
              lineSubtotal: subtotal,
              status: 'CONFIRMED',
            },
          },
          payments: {
            create: {
              userId: req.user!.id,
              method: req.body.paymentMethod,
              status: req.body.paymentMethod === 'COD' ? 'COD_PENDING' : 'PENDING',
              amount: subtotal,
            },
          },
          delivery: { create: { method: neg.deliveryPreference, status: 'SCHEDULED' } },
          statusHistory: {
            create: {
              fromStatus: null,
              toStatus: 'ACCEPTED',
              actorId: req.user!.id,
              actorRole: 'WHOLESALER',
              reason: `Converted from accepted RFQ ${neg.rfqNumber}`,
            },
          },
          invoice: {
            create: {
              invoiceNumber,
              subtotal,
              deliveryFee: 0,
              totalAmount: subtotal,
              sellerSnapshot: { farmName: neg.product.farmer.farmName, locality: neg.product.farmer.locality },
              buyerSnapshot: { fullName: req.user!.fullName, email: req.user!.email },
              lineItemsSnapshot: [{ name: neg.product.name, qty, unitPrice, lineSubtotal: subtotal }],
            },
          },
        },
        include: { items: true, invoice: true },
      });

      await tx.negotiation.update({
        where: { id: neg.id },
        data: { status: 'CONVERTED_TO_ORDER', closedAt: new Date() },
      });

      return created;
    });

    res.status(201).json({ success: true, data: order });
  }),
);
