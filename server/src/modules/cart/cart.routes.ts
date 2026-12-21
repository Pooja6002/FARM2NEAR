import { Router } from 'express';
import { quantitySchema, uuidSchema } from '@farm2near/shared';
import { z } from 'zod';
import { getPrisma } from '../../config/prisma.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { AppError } from '../../utils/apiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

export const cartRouter = Router();
cartRouter.use(requireAuth, requireRole('CONSUMER', 'WHOLESALER'));

async function getOrCreateCart(userId: string) {
  const prisma = getPrisma();
  return prisma.cart.upsert({
    where: { userId },
    update: {},
    create: { userId },
  });
}

cartRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const cart = await getOrCreateCart(req.user!.id);
    const items = await prisma.cartItem.findMany({
      where: { cartId: cart.id },
      include: {
        product: {
          include: {
            farmer: { select: { id: true, farmName: true, locality: true, offersPickup: true, offersDelivery: true } },
            images: { where: { isPrimary: true }, take: 1 },
            inventory: { select: { availableQty: true } },
            category: { select: { name: true, slug: true } },
          },
        },
      },
      orderBy: { addedAt: 'desc' },
    });

    const isBulk = req.user!.role === 'WHOLESALER';
    const mapped = items.map((item) => {
      const unitPrice = Number(
        isBulk
          ? (item.product.wholesalePrice ?? item.product.retailPrice ?? 0)
          : (item.product.retailPrice ?? item.product.wholesalePrice ?? 0),
      );
      const qty = Number(item.qty);
      const availableQty = Number(item.product.inventory?.availableQty ?? 0);
      return {
        id: item.id,
        productId: item.productId,
        qty,
        unitPrice,
        lineSubtotal: Math.round(unitPrice * qty * 100) / 100,
        availableQty,
        stockWarning: availableQty < qty || item.product.status !== 'ACTIVE',
        product: {
          id: item.product.id,
          name: item.product.name,
          nameTa: item.product.nameTa,
          unit: item.product.unit,
          status: item.product.status,
          minOrderQty: Number(item.product.minOrderQty),
          retailMinQty: Number(item.product.retailMinQty),
          retailStepQty: Number(item.product.retailStepQty),
          image: item.product.images[0]?.url ?? null,
          farmer: item.product.farmer,
          category: item.product.category,
        },
      };
    });

    const subtotal = Math.round(mapped.reduce((acc, i) => acc + i.lineSubtotal, 0) * 100) / 100;
    res.status(200).json({ success: true, data: { id: cart.id, items: mapped, subtotal } });
  }),
);

cartRouter.post(
  '/items',
  validate({ body: z.object({ productId: uuidSchema, qty: quantitySchema }) }),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const product = await prisma.product.findFirst({
      where: {
        id: req.body.productId,
        status: 'ACTIVE',
        deletedAt: null,
        farmer: { verificationStatus: 'APPROVED', user: { accountStatus: 'ACTIVE' } },
      },
      include: { inventory: true },
    });
    if (!product || !product.inventory) {
      throw new AppError(404, 'PRODUCT_NOT_AVAILABLE', 'This product is currently unavailable');
    }
    if (Number(product.inventory.availableQty) < req.body.qty) {
      throw new AppError(409, 'INSUFFICIENT_STOCK', `Only ${Number(product.inventory.availableQty)} ${product.unit} available`);
    }

    const cart = await getOrCreateCart(req.user!.id);
    const existing = await prisma.cartItem.findUnique({
      where: { cartId_productId: { cartId: cart.id, productId: product.id } },
    });

    const nextQty = existing ? Number(existing.qty) + req.body.qty : req.body.qty;
    if (Number(product.inventory.availableQty) < nextQty) {
      throw new AppError(409, 'INSUFFICIENT_STOCK', `Only ${Number(product.inventory.availableQty)} ${product.unit} available`);
    }

    const saved = await prisma.cartItem.upsert({
      where: { cartId_productId: { cartId: cart.id, productId: product.id } },
      update: { qty: nextQty },
      create: { cartId: cart.id, productId: product.id, qty: req.body.qty },
    });

    res.status(201).json({ success: true, data: { ...saved, qty: Number(saved.qty) } });
  }),
);

cartRouter.patch(
  '/items/:itemId',
  validate({ params: z.object({ itemId: uuidSchema }), body: z.object({ qty: quantitySchema }) }),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const item = await prisma.cartItem.findFirst({
      where: { id: req.params.itemId, cart: { userId: req.user!.id } },
      include: { product: { include: { inventory: true } } },
    });
    if (!item) {
      throw new AppError(404, 'CART_ITEM_NOT_FOUND', 'Cart item not found');
    }
    const avail = Number(item.product.inventory?.availableQty ?? 0);
    if (req.body.qty > avail) {
      throw new AppError(409, 'INSUFFICIENT_STOCK', `Only ${avail} ${item.product.unit} available`);
    }
    const updated = await prisma.cartItem.update({
      where: { id: item.id },
      data: { qty: req.body.qty },
    });
    res.status(200).json({ success: true, data: { ...updated, qty: Number(updated.qty) } });
  }),
);

cartRouter.delete(
  '/items/:itemId',
  validate({ params: z.object({ itemId: uuidSchema }) }),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const item = await prisma.cartItem.findFirst({
      where: { id: req.params.itemId, cart: { userId: req.user!.id } },
    });
    if (!item) {
      throw new AppError(404, 'CART_ITEM_NOT_FOUND', 'Cart item not found');
    }
    await prisma.cartItem.delete({ where: { id: item.id } });
    res.status(200).json({ success: true, data: { deleted: true } });
  }),
);

cartRouter.delete(
  '/',
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const cart = await prisma.cart.findUnique({ where: { userId: req.user!.id } });
    if (cart) {
      await prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
    }
    res.status(200).json({ success: true, data: { cleared: true } });
  }),
);
