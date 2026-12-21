import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

const envPath = path.resolve(process.cwd(), '.env');
if (fs.existsSync(envPath)) {
  const parsed = dotenv.parse(fs.readFileSync(envPath, 'utf8'));
  if (!parsed.TEST_DATABASE_URL) {
    throw new Error('TEST_DATABASE_URL is required for integration tests');
  }
  if (parsed.DATABASE_URL && parsed.TEST_DATABASE_URL === parsed.DATABASE_URL) {
    throw new Error('SAFETY ABORT: TEST_DATABASE_URL must not equal DATABASE_URL');
  }
  if (!parsed.TEST_DATABASE_URL.toLowerCase().includes('test')) {
    throw new Error('SAFETY ABORT: TEST_DATABASE_URL must target a dedicated test database');
  }
  process.env.DATABASE_URL = parsed.TEST_DATABASE_URL;
}

process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'test-jwt-secret-minimum-32-characters-long';

export async function resetTestData(): Promise<void> {
  if (!process.env.DATABASE_URL?.toLowerCase().includes('test')) {
    throw new Error('SAFETY ABORT: Refusing to clean non-test database');
  }
  const { getPrisma } = await import('../../src/config/prisma.js');
  const prisma = getPrisma();
  await prisma.$executeRawUnsafe(`
    TRUNCATE TABLE
      "WebhookEventLog",
      "GeocodeCache",
      "ContactMessage",
      "Report",
      "ExcessProduceAlert",
      "Invoice",
      "NegotiationMessage",
      "OrderStatusHistory",
      "Refund",
      "IdempotencyKey",
      "AuditLog",
      "VerificationRequest",
      "MarketPriceHistory",
      "CartItem",
      "Cart",
      "RefreshToken",
      "Wishlist",
      "Dispute",
      "Notification",
      "Review",
      "Delivery",
      "Payment",
      "Negotiation",
      "OrderItem",
      "Order",
      "Inventory",
      "ProductImage",
      "Product",
      "ProductCategory",
      "Address",
      "BuyerProfile",
      "FarmerProfile",
      "User"
    CASCADE;
  `);
}
