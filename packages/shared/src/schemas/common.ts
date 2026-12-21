import { z } from 'zod';
import { RADIUS_PRESETS } from '../constants.js';

export const uuidSchema = z.string().uuid();

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export const latitudeSchema = z.coerce.number().finite().min(-90).max(90);
export const longitudeSchema = z.coerce.number().finite().min(-180).max(180);

export const coordinatesSchema = z.object({
  lat: latitudeSchema,
  lng: longitudeSchema,
});

export type Coordinates = z.infer<typeof coordinatesSchema>;

export const radiusKmSchema = z.coerce
  .number()
  .int()
  .refine((val): val is (typeof RADIUS_PRESETS)[number] =>
    (RADIUS_PRESETS as readonly number[]).includes(val),
  { message: `Radius must be one of: ${RADIUS_PRESETS.join(', ')} km` });

/**
 * Unicode-safe text schema preserving Tamil, Devanagari, and Latin scripts
 * while applying NFC normalization and trimming control characters.
 */
export function safeTextSchema(min: number, max: number) {
  return z
    .string()
    .transform((val) => val.normalize('NFC').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim())
    .pipe(z.string().min(min).max(max));
}

export const currencyAmountSchema = z.coerce
  .number()
  .finite()
  .positive()
  .refine((val) => Math.abs(val * 100 - Math.round(val * 100)) < 1e-6, {
    message: 'Amount supports at most 2 decimal places',
  });

export const quantitySchema = z.coerce
  .number()
  .finite()
  .positive()
  .refine((val) => Math.abs(val * 1000 - Math.round(val * 1000)) < 1e-6, {
    message: 'Quantity supports at most 3 decimal places',
  });

export const registerRoleSchema = z.enum(['FARMER', 'WHOLESALER', 'CONSUMER']);
