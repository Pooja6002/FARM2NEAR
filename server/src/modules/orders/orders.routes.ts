import crypto from 'node:crypto';
import { Router } from 'express';
import type { Prisma } from '@prisma/client';
import {
  canTransitionOrderStatus,
  haversineKm,
  OrderStatus,
  quantitySchema,
  safeTextSchema,
  uuidSchema,
} from '@farm2near/shared';
import PDFDocument from 'pdfkit';
import { z } from 'zod';
import { getPrisma } from '../../config/prisma.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { emitToRoom, emitToUser } from '../../realtime/socket.js';
import { createNotification } from '../../services/notification.service.js';
import { AppError } from '../../utils/apiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { writeAuditLog } from '../../utils/audit.js';

export const ordersRouter = Router();
ordersRouter.use(requireAuth);

const createOrderSchema = z.object({
  deliveryAddressId: uuidSchema,
  paymentMethod: z.enum(['RAZORPAY', 'COD']),
  deliveryMethod: z
    .enum(['FARM_PICKUP', 'LOCAL_DELIVERY', 'SELLER_TRANSPORT', 'BUYER_PICKUP_BULK'])
    .default('LOCAL_DELIVERY'),
  buyerNotes: safeTextSchema(0, 500).optional(),
  fromCart: z.boolean().default(true),
  items: z
    .array(z.object({ productId: uuidSchema, qty: quantitySchema }))
    .min(1)
    .max(50)
    .optional(),
});

const statusUpdateSchema = z.object({
  status: z.enum([
    'ORDER_PLACED',
    'FARMER_CONFIRMATION_PENDING',
    'ACCEPTED',
    'PREPARING_ORDER',
    'READY_FOR_PICKUP',
    'OUT_FOR_DELIVERY',
    'DELIVERED',
    'COMPLETED',
    'CANCELLED',
    'DISPUTED',
  ]),
  reason: safeTextSchema(0, 300).optional(),
});

const fulfillItemsSchema = z.object({
  items: z
    .array(
      z.object({
        orderItemId: uuidSchema,
        fulfilledQty: z.coerce.number().finite().min(0),
      }),
    )
    .min(1),
});

function genCode(prefix: string): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${datePart}-${rand}`;
}

export function serializeOrder(o: Record<string, unknown>) {
  const num = (v: unknown) => (v !== null && v !== undefined ? Number(v) : 0);
  const items = Array.isArray(o.items)
    ? o.items.map((it: Record<string, unknown>) => ({
        ...it,
        orderedQty: num(it.orderedQty),
        fulfilledQty: num(it.fulfilledQty),
        refundedQty: num(it.refundedQty),
        unitPrice: num(it.unitPrice),
        lineSubtotal: num(it.lineSubtotal),
        refundedAmount: num(it.refundedAmount),
      }))
    : undefined;
  return {
    ...o,
    subtotal: num(o.subtotal),
    discountAmount: num(o.discountAmount),
    deliveryFee: num(o.deliveryFee),
    taxAmount: num(o.taxAmount),
    totalAmount: num(o.totalAmount),
    refundedAmount: num(o.refundedAmount),
    ...(items ? { items } : {}),
  };
}

// Create order(s) atomically: split per farmer, FOR UPDATE stock lock, idempotency key supported.
ordersRouter.post(
  '/',
  requireRole('CONSUMER', 'WHOLESALER'),
  validate({ body: createOrderSchema }),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const userId = req.user!.id;
    const idempotencyKey =
      typeof req.headers['idempotency-key'] === 'string'
        ? req.headers['idempotency-key'].trim()
        : undefined;

    const requestHash = crypto
      .createHash('sha256')
      .update(JSON.stringify(req.body))
      .digest('hex');

    if (idempotencyKey) {
      const existingKey = await prisma.idempotencyKey.findUnique({
        where: {
          userId_route_key: { userId, route: 'POST /orders', key: idempotencyKey },
        },
      });
      if (existingKey && existingKey.responseBody) {
        res.status(existingKey.responseStatus ?? 201).json(existingKey.responseBody);
        return;
      }
    }

    const address = await prisma.address.findFirst({
      where: { id: req.body.deliveryAddressId, userId, deletedAt: null },
    });
    if (!address) {
      throw new AppError(404, 'ADDRESS_NOT_FOUND', 'Delivery address not found');
    }

    let requestedItems: Array<{ productId: string; qty: number }>;
    if (req.body.fromCart) {
      const cart = await prisma.cart.findUnique({
        where: { userId },
        include: { items: true },
      });
      if (!cart || cart.items.length === 0) {
        throw new AppError(400, 'CART_EMPTY', 'Your cart is empty');
      }
      requestedItems = cart.items.map((i) => ({ productId: i.productId, qty: Number(i.qty) }));
    } else if (req.body.items && req.body.items.length > 0) {
      requestedItems = req.body.items;
    } else {
      throw new AppError(400, 'ITEMS_REQUIRED', 'No items provided for checkout');
    }

    // Merge duplicate productIds and sort ASC to avoid deadlocks under concurrent checkouts.
    const qtyMap = new Map<string, number>();
    for (const item of requestedItems) {
      qtyMap.set(item.productId, (qtyMap.get(item.productId) ?? 0) + item.qty);
    }
    const sortedProductIds = [...qtyMap.keys()].sort();
    const isBulk = req.user!.role === 'WHOLESALER';
    const checkoutGroupId = crypto.randomUUID();

    const createdOrders = await prisma.$transaction(async (tx) => {
      const products = await tx.product.findMany({
        where: {
          id: { in: sortedProductIds },
          deletedAt: null,
          status: 'ACTIVE',
          farmer: { verificationStatus: 'APPROVED', user: { accountStatus: 'ACTIVE' } },
        },
        include: {
          farmer: {
            select: {
              id: true,
              userId: true,
              farmName: true,
              farmAddressLine: true,
              locality: true,
              district: true,
              pincode: true,
              farmLat: true,
              farmLng: true,
            },
          },
          inventory: true,
        },
      });

      if (products.length !== sortedProductIds.length) {
        throw new AppError(
          409,
          'PRODUCT_UNAVAILABLE',
          'One or more products in your order are no longer available',
        );
      }

      const productById = new Map(products.map((p) => [p.id, p]));

      // Lock & atomically decrement inventory in deterministic sorted order.
      for (const productId of sortedProductIds) {
        const qty = qtyMap.get(productId)!;
        const product = productById.get(productId)!;

        if (isBulk && qty < Number(product.minOrderQty)) {
          throw new AppError(
            400,
            'BELOW_MOQ',
            `${product.name} requires a minimum bulk order of ${Number(product.minOrderQty)} ${product.unit}`,
          );
        }

        await tx.$queryRaw`
          SELECT id FROM "Inventory" WHERE "productId" = ${productId}::uuid FOR UPDATE
        `;
        const updatedRows = await tx.$executeRaw`
          UPDATE "Inventory"
          SET "availableQty" = "availableQty" - ${qty},
              "reservedQty" = "reservedQty" + ${qty},
              "version" = "version" + 1,
              "updatedAt" = NOW()
          WHERE "productId" = ${productId}::uuid
            AND "availableQty" >= ${qty}
        `;
        if (Number(updatedRows) !== 1) {
          throw new AppError(
            409,
            'INSUFFICIENT_STOCK',
            `Insufficient stock for ${product.name}`,
          );
        }
      }

      // Group items by farmerId so every farmer owns their independent order & invoice.
      const byFarmer = new Map<string, typeof products>();
      for (const pid of sortedProductIds) {
        const p = productById.get(pid)!;
        const list = byFarmer.get(p.farmerId) ?? [];
        list.push(p);
        byFarmer.set(p.farmerId, list);
      }

      const results = [];
      for (const [farmerId, farmerProducts] of byFarmer.entries()) {
        const farmer = farmerProducts[0].farmer;
        const lineData = farmerProducts.map((p) => {
          const qty = qtyMap.get(p.id)!;
          const unitPrice = Number(
            isBulk ? (p.wholesalePrice ?? p.retailPrice) : (p.retailPrice ?? p.wholesalePrice),
          );
          const lineSubtotal = Math.round(unitPrice * qty * 100) / 100;
          return { p, qty, unitPrice, lineSubtotal };
        });

        const subtotal = Math.round(lineData.reduce((s, l) => s + l.lineSubtotal, 0) * 100) / 100;
        const distanceKm =
          Math.round(
            haversineKm(
              Number(address.latitude),
              Number(address.longitude),
              Number(farmer.farmLat),
              Number(farmer.farmLng),
            ) * 10,
          ) / 10;
        const deliveryFee =
          req.body.deliveryMethod === 'FARM_PICKUP' || req.body.deliveryMethod === 'BUYER_PICKUP_BULK'
            ? 0
            : Math.min(150, Math.max(20, Math.round(distanceKm * 3)));
        const totalAmount = Math.round((subtotal + deliveryFee) * 100) / 100;
        const orderNumber = genCode('F2N');
        const invoiceNumber = genCode('INV');

        const order = await tx.order.create({
          data: {
            orderNumber,
            checkoutGroupId,
            orderType: isBulk ? 'B2B_BULK' : 'B2C_RETAIL',
            buyerId: userId,
            farmerId,
            deliveryAddressId: address.id,
            addressSnapshot: {
              label: address.label,
              recipientName: address.recipientName,
              phone: address.phone,
              line1: address.line1,
              locality: address.locality,
              city: address.city,
              district: address.district,
              state: address.state,
              pincode: address.pincode,
            },
            status: 'ORDER_PLACED',
            paymentMethod: req.body.paymentMethod,
            paymentStatus: req.body.paymentMethod === 'COD' ? 'COD_PENDING' : 'PENDING',
            subtotal,
            deliveryFee,
            totalAmount,
            buyerNotes: req.body.buyerNotes ?? null,
            reservationExpiresAt:
              req.body.paymentMethod === 'RAZORPAY'
                ? new Date(Date.now() + 30 * 60 * 1000)
                : null,
            items: {
              create: lineData.map(({ p, qty, unitPrice, lineSubtotal }) => ({
                productId: p.id,
                productNameSnapshot: p.name,
                productNameTaSnapshot: p.nameTa,
                unitSnapshot: p.unit,
                gradeSnapshot: p.qualityGrade,
                orderedQty: qty,
                unitPrice,
                lineSubtotal,
                status: 'PENDING',
              })),
            },
            payments: {
              create: {
                userId,
                method: req.body.paymentMethod,
                status: req.body.paymentMethod === 'COD' ? 'COD_PENDING' : 'PENDING',
                amount: totalAmount,
              },
            },
            delivery: {
              create: {
                method: req.body.deliveryMethod,
                status: 'PENDING',
                distanceKm,
                pickupAddressSnapshot: {
                  farmName: farmer.farmName,
                  address: farmer.farmAddressLine,
                  locality: farmer.locality,
                  district: farmer.district,
                  pincode: farmer.pincode,
                },
                dropAddressSnapshot: {
                  recipientName: address.recipientName,
                  line1: address.line1,
                  locality: address.locality,
                  city: address.city,
                  pincode: address.pincode,
                },
              },
            },
            statusHistory: {
              create: {
                fromStatus: null,
                toStatus: 'ORDER_PLACED',
                actorId: userId,
                actorRole: req.user!.role,
                reason: 'Order placed by buyer',
              },
            },
            invoice: {
              create: {
                invoiceNumber,
                subtotal,
                deliveryFee,
                totalAmount,
                sellerSnapshot: {
                  farmName: farmer.farmName,
                  locality: farmer.locality,
                  district: farmer.district,
                  pincode: farmer.pincode,
                },
                buyerSnapshot: {
                  fullName: req.user!.fullName,
                  email: req.user!.email,
                  address: `${address.line1}, ${address.locality}, ${address.city} - ${address.pincode}`,
                },
                lineItemsSnapshot: lineData.map(({ p, qty, unitPrice, lineSubtotal }) => ({
                  name: p.name,
                  unit: p.unit,
                  qty,
                  unitPrice,
                  lineSubtotal,
                })),
              },
            },
          },
          include: {
            items: true,
            payments: true,
            delivery: true,
            invoice: true,
            farmer: { select: { id: true, userId: true, farmName: true, locality: true } },
          },
        });

        await createNotification(
          {
            userId: farmer.userId,
            type: 'NEW_ORDER',
            title: `New order ${orderNumber}`,
            body: `${req.user!.fullName} placed an order totaling ₹${totalAmount.toFixed(2)}.`,
            entityType: 'Order',
            entityId: order.id,
            actionUrl: '/farmer/orders',
          },
          tx,
        );

        emitToUser(farmer.userId, 'order:created', {
          orderId: order.id,
          orderNumber,
          totalAmount,
          status: order.status,
        });

        results.push(order);
      }

      if (req.body.fromCart) {
        const cart = await tx.cart.findUnique({ where: { userId } });
        if (cart) {
          await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
        }
      }

      return results;
    });

    const responsePayload = {
      success: true,
      data: {
        checkoutGroupId,
        orders: createdOrders.map((o) => serializeOrder(o as never)),
      },
    };

    if (idempotencyKey) {
      await prisma.idempotencyKey.upsert({
        where: {
          userId_route_key: { userId, route: 'POST /orders', key: idempotencyKey },
        },
        update: {
          responseStatus: 201,
          responseBody: responsePayload as Prisma.InputJsonValue,
        },
        create: {
          key: idempotencyKey,
          userId,
          route: 'POST /orders',
          requestHash,
          responseStatus: 201,
          responseBody: responsePayload as Prisma.InputJsonValue,
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        },
      });
    }

    res.status(201).json(responsePayload);
  }),
);

// List orders scoped strictly by role
ordersRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const roleFilter = req.query.role;
    const where: Prisma.OrderWhereInput =
      req.user!.role === 'ADMIN'
        ? {}
        : req.user!.role === 'FARMER' || roleFilter === 'seller'
          ? { farmerId: req.user!.farmerProfileId ?? '__none__' }
          : { buyerId: req.user!.id };

    const orders = await prisma.order.findMany({
      where,
      include: {
        items: true,
        payments: true,
        delivery: true,
        invoice: { select: { id: true, invoiceNumber: true, issuedAt: true, totalAmount: true } },
        farmer: { select: { id: true, farmName: true, locality: true, userId: true } },
        buyer: { select: { id: true, fullName: true, email: true, role: true } },
        statusHistory: { orderBy: { createdAt: 'asc' } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    res.status(200).json({
      success: true,
      data: orders.map((o) => serializeOrder(o as never)),
    });
  }),
);

ordersRouter.get(
  '/:id',
  validate({ params: z.object({ id: uuidSchema }) }),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const order = await prisma.order.findUnique({
      where: { id: req.params.id },
      include: {
        items: true,
        payments: true,
        refunds: true,
        delivery: true,
        invoice: true,
        farmer: { select: { id: true, farmName: true, locality: true, userId: true } },
        buyer: { select: { id: true, fullName: true, email: true, role: true } },
        statusHistory: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!order) {
      throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found');
    }
    const isBuyer = order.buyerId === req.user!.id;
    const isFarmer = order.farmer.userId === req.user!.id;
    const isAdmin = req.user!.role === 'ADMIN';
    if (!isBuyer && !isFarmer && !isAdmin) {
      throw new AppError(403, 'FORBIDDEN', 'You cannot view this order');
    }
    res.status(200).json({ success: true, data: serializeOrder(order as never) });
  }),
);

// Update order status enforcing the 10-status role transition matrix
ordersRouter.patch(
  '/:id/status',
  validate({ params: z.object({ id: uuidSchema }), body: statusUpdateSchema }),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const order = await prisma.order.findUnique({
      where: { id: req.params.id },
      include: { items: true, farmer: { select: { id: true, userId: true } } },
    });
    if (!order) {
      throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found');
    }
    const isBuyer = order.buyerId === req.user!.id;
    const isFarmer = order.farmer.userId === req.user!.id;
    const isAdmin = req.user!.role === 'ADMIN';
    if (!isBuyer && !isFarmer && !isAdmin) {
      throw new AppError(403, 'FORBIDDEN', 'You cannot modify this order');
    }

    const from = order.status as OrderStatus;
    const to = req.body.status as OrderStatus;
    if (!canTransitionOrderStatus(from, to, req.user!.role)) {
      throw new AppError(
        409,
        'INVALID_STATUS_TRANSITION',
        `Role ${req.user!.role} cannot move order from ${from} to ${to}`,
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      const next = await tx.order.update({
        where: { id: order.id },
        data: {
          status: to,
          ...(to === 'ACCEPTED' ? { confirmedAt: new Date() } : {}),
          ...(to === 'DELIVERED' ? { deliveredAt: new Date() } : {}),
          ...(to === 'COMPLETED' ? { completedAt: new Date() } : {}),
          ...(to === 'CANCELLED'
            ? {
                cancelledAt: new Date(),
                cancelledById: req.user!.id,
                cancelReason: req.body.reason ?? 'Cancelled',
              }
            : {}),
        },
        include: { items: true, delivery: true },
      });

      // Release reserved stock on cancellation
      if (to === 'CANCELLED') {
        for (const item of order.items) {
          const qty = Number(item.orderedQty) - Number(item.fulfilledQty);
          if (qty > 0) {
            await tx.$executeRaw`
              UPDATE "Inventory"
              SET "availableQty" = "availableQty" + ${qty},
                  "reservedQty" = GREATEST(0, "reservedQty" - ${qty}),
                  "version" = "version" + 1
              WHERE "productId" = ${item.productId}::uuid
            `;
          }
          await tx.orderItem.update({
            where: { id: item.id },
            data: { status: 'CANCELLED' },
          });
        }
      }

      // On completion, release reserved counter (stock already deducted) & update farmer completed count
      if (to === 'COMPLETED') {
        for (const item of order.items) {
          const unfulfilled = Math.max(0, Number(item.orderedQty) - Number(item.fulfilledQty));
          await tx.$executeRaw`
            UPDATE "Inventory"
            SET "reservedQty" = GREATEST(0, "reservedQty" - ${Number(item.orderedQty)}),
                "availableQty" = "availableQty" + ${unfulfilled}
            WHERE "productId" = ${item.productId}::uuid
          `;
          if (item.status !== 'PARTIALLY_FULFILLED' && item.status !== 'CANCELLED') {
            await tx.orderItem.update({
              where: { id: item.id },
              data: { status: 'FULFILLED', fulfilledQty: item.orderedQty },
            });
          }
        }
        await tx.farmerProfile.update({
          where: { id: order.farmerId },
          data: { completedOrderCount: { increment: 1 } },
        });
      }

      // Sync Delivery status cleanly
      const deliveryMap: Record<string, string> = {
        PREPARING_ORDER: 'PACKED',
        READY_FOR_PICKUP: 'READY_FOR_PICKUP',
        OUT_FOR_DELIVERY: 'OUT_FOR_DELIVERY',
        DELIVERED: 'DELIVERED',
      };
      if (deliveryMap[to] && order.id) {
        await tx.delivery.updateMany({
          where: { orderId: order.id },
          data: {
            status: deliveryMap[to] as never,
            ...(to === 'OUT_FOR_DELIVERY' ? { dispatchedAt: new Date() } : {}),
            ...(to === 'DELIVERED' ? { deliveredAt: new Date() } : {}),
          },
        });
      }

      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          fromStatus: from,
          toStatus: to,
          actorId: req.user!.id,
          actorRole: req.user!.role,
          reason: req.body.reason ?? null,
        },
      });

      const targetUserId = req.user!.id === order.buyerId ? order.farmer.userId : order.buyerId;
      await createNotification(
        {
          userId: targetUserId,
          type: 'ORDER_STATUS',
          title: `Order ${order.orderNumber}: ${to.replace(/_/g, ' ')}`,
          body: req.body.reason || `Order status updated to ${to.replace(/_/g, ' ')}.`,
          entityType: 'Order',
          entityId: order.id,
          actionUrl: targetUserId === order.buyerId ? '/consumer/orders' : '/farmer/orders',
        },
        tx,
      );

      if (isAdmin) {
        await writeAuditLog(
          {
            actorId: req.user!.id,
            actorRole: req.user!.role,
            action: 'ORDER_STATUS_OVERRIDE',
            entityType: 'Order',
            entityId: order.id,
            beforeState: { status: from },
            afterState: { status: to, reason: req.body.reason ?? null },
            req,
          },
          tx,
        );
      }

      return next;
    });

    emitToRoom(`order:${order.id}`, 'order:status_changed', {
      orderId: order.id,
      orderNumber: order.orderNumber,
      prevStatus: from,
      nextStatus: to,
    });
    emitToUser(order.buyerId, 'order:status_changed', {
      orderId: order.id,
      orderNumber: order.orderNumber,
      prevStatus: from,
      nextStatus: to,
    });
    emitToUser(order.farmer.userId, 'order:status_changed', {
      orderId: order.id,
      orderNumber: order.orderNumber,
      prevStatus: from,
      nextStatus: to,
    });

    res.status(200).json({ success: true, data: serializeOrder(updated as never) });
  }),
);

// Farmer partial fulfillment per item
ordersRouter.patch(
  '/:id/items/fulfill',
  requireRole('FARMER', 'ADMIN'),
  validate({ params: z.object({ id: uuidSchema }), body: fulfillItemsSchema }),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const order = await prisma.order.findUnique({
      where: { id: req.params.id },
      include: { items: true, farmer: { select: { userId: true } } },
    });
    if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found');
    if (req.user!.role === 'FARMER' && order.farmer.userId !== req.user!.id) {
      throw new AppError(403, 'FORBIDDEN', 'Not your order');
    }

    await prisma.$transaction(async (tx) => {
      for (const reqItem of req.body.items) {
        const line = order.items.find((i) => i.id === reqItem.orderItemId);
        if (!line) throw new AppError(404, 'ORDER_ITEM_NOT_FOUND', 'Order item not found');
        const ordered = Number(line.orderedQty);
        if (reqItem.fulfilledQty > ordered) {
          throw new AppError(400, 'INVALID_FULFILL_QTY', 'Fulfilled quantity cannot exceed ordered quantity');
        }
        const status =
          reqItem.fulfilledQty === ordered
            ? 'FULFILLED'
            : reqItem.fulfilledQty === 0
              ? 'CANCELLED'
              : 'PARTIALLY_FULFILLED';
        await tx.orderItem.update({
          where: { id: line.id },
          data: { fulfilledQty: reqItem.fulfilledQty, status },
        });
      }
    });

    const refreshed = await prisma.order.findUnique({
      where: { id: order.id },
      include: { items: true },
    });
    res.status(200).json({ success: true, data: serializeOrder(refreshed as never) });
  }),
);

// Digital invoice (JSON or streamed PDF via pdfkit)
ordersRouter.get(
  '/:id/invoice',
  validate({ params: z.object({ id: uuidSchema }) }),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const order = await prisma.order.findUnique({
      where: { id: req.params.id },
      include: {
        invoice: true,
        items: true,
        farmer: { select: { farmName: true, locality: true, district: true, userId: true } },
        buyer: { select: { fullName: true, email: true } },
      },
    });
    if (!order || !order.invoice) {
      throw new AppError(404, 'INVOICE_NOT_FOUND', 'Invoice not found');
    }
    if (
      order.buyerId !== req.user!.id &&
      order.farmer.userId !== req.user!.id &&
      req.user!.role !== 'ADMIN'
    ) {
      throw new AppError(403, 'FORBIDDEN', 'You cannot download this invoice');
    }

    if (req.query.format === 'json') {
      res.status(200).json({
        success: true,
        data: {
          ...order.invoice,
          orderNumber: order.orderNumber,
          subtotal: Number(order.invoice.subtotal),
          deliveryFee: Number(order.invoice.deliveryFee),
          discountAmount: Number(order.invoice.discountAmount),
          taxAmount: Number(order.invoice.taxAmount),
          totalAmount: Number(order.invoice.totalAmount),
        },
      });
      return;
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${order.invoice.invoiceNumber}.pdf"`);

    const doc = new PDFDocument({ margin: 50, size: 'A4' });
    doc.pipe(res);
    doc.fontSize(20).fillColor('#2E7D32').text('FARM2NEAR', { align: 'left' });
    doc.fontSize(10).fillColor('#555555').text('Fresh From Nearby Farms. Directly To You.');
    doc.moveDown();
    doc.fontSize(14).fillColor('#111111').text(`Invoice: ${order.invoice.invoiceNumber}`);
    doc.fontSize(10).text(`Order Number: ${order.orderNumber}`);
    doc.text(`Issued: ${order.invoice.issuedAt.toISOString().slice(0, 10)}`);
    doc.text(`Payment Method: ${order.paymentMethod} (${order.paymentStatus})`);
    doc.moveDown();
    doc.fontSize(11).fillColor('#2E7D32').text('Seller');
    doc.fontSize(10).fillColor('#111111').text(`${order.farmer.farmName} — ${order.farmer.locality}, ${order.farmer.district}`);
    doc.moveDown(0.5);
    doc.fontSize(11).fillColor('#2E7D32').text('Buyer');
    doc.fontSize(10).fillColor('#111111').text(`${order.buyer.fullName} (${order.buyer.email})`);
    doc.moveDown();
    doc.fontSize(11).fillColor('#2E7D32').text('Line Items');
    doc.moveTo(50, doc.y + 2).lineTo(545, doc.y + 2).stroke('#CCCCCC');
    doc.moveDown(0.5);
    for (const item of order.items) {
      doc
        .fontSize(10)
        .fillColor('#111111')
        .text(
          `${item.productNameSnapshot}  |  ${Number(item.orderedQty)} ${item.unitSnapshot}  x  INR ${Number(item.unitPrice).toFixed(2)}  =  INR ${Number(item.lineSubtotal).toFixed(2)}`,
        );
    }
    doc.moveDown();
    doc.fontSize(10).text(`Subtotal: INR ${Number(order.subtotal).toFixed(2)}`, { align: 'right' });
    doc.text(`Delivery Fee: INR ${Number(order.deliveryFee).toFixed(2)}`, { align: 'right' });
    doc.fontSize(12).fillColor('#2E7D32').text(`Total: INR ${Number(order.totalAmount).toFixed(2)}`, { align: 'right' });
    doc.end();
  }),
);
