import crypto from 'node:crypto';
import Razorpay from 'razorpay';
import { env } from '../config/env.js';
import { AppError } from '../utils/apiError.js';

let client: Razorpay | null = null;

function getClient(): Razorpay {
  if (!env.capabilities.razorpayConfigured || !env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) {
    throw new AppError(
      503,
      'RAZORPAY_NOT_CONFIGURED',
      'Online payments are not configured yet. Please choose Cash on Delivery or configure RAZORPAY_* keys.',
    );
  }
  if (!client) {
    client = new Razorpay({
      key_id: env.RAZORPAY_KEY_ID,
      key_secret: env.RAZORPAY_KEY_SECRET,
    });
  }
  return client;
}

export async function createRazorpayOrder(amountInr: number, receipt: string) {
  const rz = getClient();
  const amountPaise = Math.round(amountInr * 100);
  if (amountPaise <= 0) {
    throw new AppError(400, 'INVALID_AMOUNT', 'Payment amount must be positive');
  }
  const order = await rz.orders.create({
    amount: amountPaise,
    currency: 'INR',
    receipt: receipt.slice(0, 40),
  });
  return {
    id: order.id,
    amount: order.amount,
    currency: order.currency,
    keyId: env.RAZORPAY_KEY_ID!,
    mode: env.capabilities.razorpayMode,
  };
}

export function verifyRazorpayCheckoutSignature(
  razorpayOrderId: string,
  razorpayPaymentId: string,
  signature: string,
): boolean {
  if (!env.RAZORPAY_KEY_SECRET) return false;
  const expected = crypto
    .createHmac('sha256', env.RAZORPAY_KEY_SECRET)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signature, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function verifyRazorpayWebhookSignature(rawBody: Buffer, signatureHeader: string): boolean {
  if (!env.RAZORPAY_WEBHOOK_SECRET || !signatureHeader) return false;
  const expected = crypto
    .createHmac('sha256', env.RAZORPAY_WEBHOOK_SECRET)
    .update(rawBody)
    .digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signatureHeader, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
