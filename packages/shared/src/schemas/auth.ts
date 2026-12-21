import { z } from 'zod';
import { Language } from '../enums.js';
import { latitudeSchema, longitudeSchema, registerRoleSchema, safeTextSchema } from './common.js';

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters')
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), {
    message: 'Password must contain at least one letter and one number',
  });

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Enter a valid email address')
  .max(254);

export const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+?[0-9\s-]{10,15}$/, 'Enter a valid phone number')
  .transform((v) => v.replace(/[\s-]/g, ''));

export const registerSchema = z
  .object({
    email: emailSchema,
    password: passwordSchema,
    fullName: safeTextSchema(2, 120),
    phone: phoneSchema.optional(),
    role: registerRoleSchema,
    preferredLanguage: z.nativeEnum(Language).default(Language.EN),
    // Optional farmer onboarding fields (required if role === FARMER)
    farmName: safeTextSchema(2, 120).optional(),
    farmNameTa: safeTextSchema(1, 120).optional(),
    farmAddressLine: safeTextSchema(3, 240).optional(),
    locality: safeTextSchema(2, 100).optional(),
    district: safeTextSchema(2, 100).optional(),
    pincode: z
      .string()
      .trim()
      .regex(/^\d{6}$/, 'Enter a valid 6-digit pincode')
      .optional(),
    farmLat: latitudeSchema.optional(),
    farmLng: longitudeSchema.optional(),
    deliveryRadiusKm: z.coerce.number().int().min(1).max(200).optional(),
    // Optional wholesaler onboarding fields (businessName required if role === WHOLESALER)
    businessName: safeTextSchema(2, 150).optional(),
    businessType: z
      .enum(['WHOLESALER', 'RETAIL_SHOP', 'RESTAURANT', 'CATERER', 'HOUSEHOLD'])
      .optional(),
    gstNumber: z.string().trim().max(20).optional(),
    fssaiNumber: z.string().trim().max(20).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.role === 'FARMER') {
      if (!data.farmName) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['farmName'],
          message: 'Farm name is required for farmer registration',
        });
      }
      if (!data.locality) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['locality'],
          message: 'Locality is required for farmer registration',
        });
      }
      if (!data.district) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['district'],
          message: 'District is required for farmer registration',
        });
      }
      if (!data.pincode) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['pincode'],
          message: '6-digit pincode is required for farmer registration',
        });
      }
    }
    if (data.role === 'WHOLESALER' && !data.businessName) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['businessName'],
        message: 'Business name is required for wholesaler registration',
      });
    }
  });

export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required').max(128),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required').max(128),
  newPassword: passwordSchema,
});

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
