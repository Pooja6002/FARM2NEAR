import 'dotenv/config';
import { z } from 'zod';

const optionalString = z.preprocess(
  (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
  z.string().optional(),
);

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('debug'),

  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),

  DATABASE_URL: optionalString,
  TEST_DATABASE_URL: optionalString,

  JWT_ACCESS_SECRET: optionalString,
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(7),
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),

  CLOUDINARY_CLOUD_NAME: optionalString,
  CLOUDINARY_API_KEY: optionalString,
  CLOUDINARY_API_SECRET: optionalString,

  RAZORPAY_KEY_ID: optionalString,
  RAZORPAY_KEY_SECRET: optionalString,
  RAZORPAY_WEBHOOK_SECRET: optionalString,

  GEOCODING_PROVIDER_URL: z.string().url().default('https://nominatim.openstreetmap.org'),
  GEOCODING_USER_AGENT: z.string().min(3).default('FARM2NEAR/0.1 (contact@farm2near.local)'),

  SMTP_HOST: optionalString,
  SMTP_PORT: z.coerce.number().int().positive().optional(),
  SMTP_USER: optionalString,
  SMTP_PASS: optionalString,
  EMAIL_FROM: optionalString,

  SENTRY_DSN: optionalString,
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid server environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const raw = parsed.data;

if (raw.NODE_ENV === 'production') {
  const missing: string[] = [];
  if (!raw.DATABASE_URL) missing.push('DATABASE_URL');
  if (!raw.JWT_ACCESS_SECRET || raw.JWT_ACCESS_SECRET.length < 32) {
    missing.push('JWT_ACCESS_SECRET (>= 32 chars)');
  }
  if (!raw.CLIENT_ORIGIN || raw.CLIENT_ORIGIN.includes('*')) {
    missing.push('CLIENT_ORIGIN (explicit origin allow-list)');
  }
  if (missing.length > 0) {
    throw new Error(`Missing required production environment variables: ${missing.join(', ')}`);
  }
}

export const allowedOrigins: string[] = raw.CLIENT_ORIGIN.split(',')
  .map((o) => o.trim())
  .filter(Boolean);

const razorpayConfigured = Boolean(raw.RAZORPAY_KEY_ID && raw.RAZORPAY_KEY_SECRET);
const razorpayMode: 'test' | 'live' | 'unconfigured' = !razorpayConfigured
  ? 'unconfigured'
  : raw.RAZORPAY_KEY_ID?.startsWith('rzp_live_')
    ? 'live'
    : 'test';

const cloudinaryConfigured = Boolean(
  raw.CLOUDINARY_CLOUD_NAME && raw.CLOUDINARY_API_KEY && raw.CLOUDINARY_API_SECRET,
);

const smtpConfigured = Boolean(raw.SMTP_HOST && raw.SMTP_PORT && raw.EMAIL_FROM);

export const env = {
  ...raw,
  isProd: raw.NODE_ENV === 'production',
  isDev: raw.NODE_ENV === 'development',
  isTest: raw.NODE_ENV === 'test',
  allowedOrigins,
  capabilities: {
    razorpayConfigured,
    razorpayMode,
    cloudinaryConfigured,
    smtpConfigured,
    geocodingEnabled: Boolean(raw.GEOCODING_PROVIDER_URL),
  },
} as const;
