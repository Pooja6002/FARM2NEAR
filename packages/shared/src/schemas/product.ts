import { z } from 'zod';
import { ListingMode, ProductStatus, QualityGrade, Unit } from '../enums.js';
import { currencyAmountSchema, quantitySchema, safeTextSchema, uuidSchema } from './common.js';

export const categoryCreateSchema = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+$/, 'Slug must be lowercase letters, numbers, or hyphens')
    .min(2)
    .max(60),
  name: safeTextSchema(2, 80),
  nameTa: safeTextSchema(1, 80),
  nameHi: safeTextSchema(1, 80),
  description: safeTextSchema(0, 300).optional(),
  iconName: safeTextSchema(0, 40).optional(),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
});

export const categoryUpdateSchema = categoryCreateSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const productCreateSchema = z
  .object({
    categoryId: uuidSchema,
    sku: safeTextSchema(0, 60).optional(),
    name: safeTextSchema(2, 140),
    nameTa: safeTextSchema(0, 140).optional(),
    nameHi: safeTextSchema(0, 140).optional(),
    description: safeTextSchema(5, 2000),
    descriptionTa: safeTextSchema(0, 2000).optional(),
    descriptionHi: safeTextSchema(0, 2000).optional(),
    listingMode: z.nativeEnum(ListingMode).default(ListingMode.BOTH),
    unit: z.nativeEnum(Unit),
    retailPrice: currencyAmountSchema.nullable().optional(),
    wholesalePrice: currencyAmountSchema.nullable().optional(),
    minOrderQty: quantitySchema.default(1),
    retailMinQty: quantitySchema.default(0.5),
    retailStepQty: quantitySchema.default(0.5),
    maxOrderQty: quantitySchema.nullable().optional(),
    qualityGrade: z.nativeEnum(QualityGrade).default(QualityGrade.STANDARD),
    isOrganic: z.boolean().default(false),
    harvestDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    shelfLifeDays: z.coerce.number().int().min(1).max(365).optional(),
    expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    initialStock: z.coerce.number().finite().min(0).max(1_000_000).default(0),
    lowStockThreshold: z.coerce.number().finite().min(0).max(100_000).default(5),
    status: z.enum([ProductStatus.DRAFT, ProductStatus.ACTIVE]).default(ProductStatus.ACTIVE),
  })
  .superRefine((data, ctx) => {
    if ((data.listingMode === 'B2C_ONLY' || data.listingMode === 'BOTH') && !data.retailPrice) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['retailPrice'],
        message: 'Retail price is required for B2C or BOTH listings',
      });
    }
    if ((data.listingMode === 'B2B_ONLY' || data.listingMode === 'BOTH') && !data.wholesalePrice) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['wholesalePrice'],
        message: 'Wholesale price is required for B2B or BOTH listings',
      });
    }
    if (data.maxOrderQty !== null && data.maxOrderQty !== undefined && data.maxOrderQty < data.minOrderQty) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['maxOrderQty'],
        message: 'Max order quantity must be >= minimum order quantity',
      });
    }
  });

export type ProductCreateInput = z.infer<typeof productCreateSchema>;

export const productUpdateSchema = z.object({
  categoryId: uuidSchema.optional(),
  name: safeTextSchema(2, 140).optional(),
  nameTa: safeTextSchema(0, 140).nullable().optional(),
  nameHi: safeTextSchema(0, 140).nullable().optional(),
  description: safeTextSchema(5, 2000).optional(),
  descriptionTa: safeTextSchema(0, 2000).nullable().optional(),
  descriptionHi: safeTextSchema(0, 2000).nullable().optional(),
  listingMode: z.nativeEnum(ListingMode).optional(),
  unit: z.nativeEnum(Unit).optional(),
  retailPrice: currencyAmountSchema.nullable().optional(),
  wholesalePrice: currencyAmountSchema.nullable().optional(),
  minOrderQty: quantitySchema.optional(),
  retailMinQty: quantitySchema.optional(),
  retailStepQty: quantitySchema.optional(),
  maxOrderQty: quantitySchema.nullable().optional(),
  qualityGrade: z.nativeEnum(QualityGrade).optional(),
  isOrganic: z.boolean().optional(),
  harvestDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  shelfLifeDays: z.coerce.number().int().min(1).max(365).nullable().optional(),
  expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  status: z.enum([ProductStatus.DRAFT, ProductStatus.ACTIVE, ProductStatus.PAUSED, ProductStatus.SOLD_OUT]).optional(),
});

export type ProductUpdateInput = z.infer<typeof productUpdateSchema>;

export const inventoryUpdateSchema = z.object({
  availableQty: z.coerce.number().finite().min(0).max(1_000_000),
  lowStockThreshold: z.coerce.number().finite().min(0).max(100_000).optional(),
  reason: safeTextSchema(0, 200).optional(),
});

export type InventoryUpdateInput = z.infer<typeof inventoryUpdateSchema>;

export const excessAlertSchema = z.object({
  discountedPrice: currencyAmountSchema,
  availableQty: quantitySchema,
  hoursValid: z.coerce.number().int().min(4).max(168).default(48),
  reason: safeTextSchema(3, 200),
});
