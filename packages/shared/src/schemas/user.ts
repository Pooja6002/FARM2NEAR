import { z } from 'zod';
import {
  BusinessType,
  Language,
  VerificationDocType,
} from '../enums.js';
import { latitudeSchema, longitudeSchema, safeTextSchema } from './common.js';
import { phoneSchema } from './auth.js';

export const updateProfileSchema = z.object({
  fullName: safeTextSchema(2, 120).optional(),
  phone: phoneSchema.nullable().optional(),
  preferredLanguage: z.nativeEnum(Language).optional(),
  avatarUrl: z.string().url().max(500).nullable().optional(),
  farmerProfile: z
    .object({
      farmName: safeTextSchema(2, 120).optional(),
      farmNameTa: safeTextSchema(1, 120).nullable().optional(),
      bio: safeTextSchema(0, 1000).nullable().optional(),
      farmType: safeTextSchema(0, 120).nullable().optional(),
      isOrganicCertified: z.boolean().optional(),
      certificationNo: safeTextSchema(0, 80).nullable().optional(),
      farmAddressLine: safeTextSchema(3, 240).optional(),
      locality: safeTextSchema(2, 100).optional(),
      district: safeTextSchema(2, 100).optional(),
      state: safeTextSchema(2, 80).optional(),
      pincode: z
        .string()
        .trim()
        .regex(/^\d{6}$/, 'Enter a valid 6-digit pincode')
        .optional(),
      farmLat: latitudeSchema.optional(),
      farmLng: longitudeSchema.optional(),
      deliveryRadiusKm: z.coerce.number().int().min(1).max(200).optional(),
      offersPickup: z.boolean().optional(),
      offersDelivery: z.boolean().optional(),
      upiId: z.string().trim().max(100).nullable().optional(),
    })
    .optional(),
  buyerProfile: z
    .object({
      businessName: safeTextSchema(2, 150).nullable().optional(),
      businessType: z
        .enum(['WHOLESALER', 'RETAIL_SHOP', 'RESTAURANT', 'CATERER', 'HOUSEHOLD'])
        .nullable()
        .optional(),
      gstNumber: z.string().trim().max(20).nullable().optional(),
      fssaiNumber: z.string().trim().max(20).nullable().optional(),
      preferredRadiusKm: z.coerce.number().int().min(1).max(200).optional(),
    })
    .optional(),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const addressCreateSchema = z.object({
  label: safeTextSchema(1, 60),
  recipientName: safeTextSchema(2, 120),
  phone: phoneSchema,
  line1: safeTextSchema(3, 200),
  line2: safeTextSchema(0, 200).optional(),
  landmark: safeTextSchema(0, 150).optional(),
  locality: safeTextSchema(2, 100),
  city: safeTextSchema(2, 100),
  district: safeTextSchema(2, 100),
  state: safeTextSchema(2, 80).default('Tamil Nadu'),
  pincode: z.string().trim().regex(/^\d{6}$/, 'Enter a valid 6-digit pincode'),
  latitude: latitudeSchema,
  longitude: longitudeSchema,
  isDefault: z.boolean().optional().default(false),
});

export type AddressCreateInput = z.infer<typeof addressCreateSchema>;

export const addressUpdateSchema = addressCreateSchema.partial();

export type AddressUpdateInput = z.infer<typeof addressUpdateSchema>;

export const verificationSubmitSchema = z.object({
  docType: z.enum([
    'AADHAAR_MASKED',
    'LAND_PATTA',
    'FSSAI',
    'ORGANIC_CERT',
    'FARM_PHOTO',
    'BANK_PROOF',
  ]),
  cloudinaryPublicId: safeTextSchema(3, 300),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  bytes: z.coerce.number().int().min(1).max(10 * 1024 * 1024),
});

export type VerificationSubmitInput = z.infer<typeof verificationSubmitSchema>;

// Unused enum references guard removed cleanly via explicit exports if needed
export { BusinessType, VerificationDocType };
