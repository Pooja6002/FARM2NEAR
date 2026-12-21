import crypto from 'node:crypto';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import pinoHttp from 'pino-http';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { errorHandler } from './middleware/errorHandler.js';
import { notFoundHandler } from './middleware/notFound.js';
import { apiRateLimiter } from './middleware/rateLimit.js';
import { addressesRouter } from './modules/addresses/addresses.routes.js';
import { adminRouter, disputesRouter, reportsRouter } from './modules/admin/admin.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { cartRouter } from './modules/cart/cart.routes.js';
import { categoriesRouter } from './modules/categories/categories.routes.js';
import { discoveryRouter } from './modules/discovery/discovery.routes.js';
import {
  deliveriesRouter,
  notificationsRouter,
  reviewsRouter,
} from './modules/engagement/engagement.routes.js';
import { healthRouter } from './modules/health/health.routes.js';
import { insightsRouter } from './modules/insights/insights.routes.js';
import { inventoryRouter } from './modules/inventory/inventory.routes.js';
import { negotiationsRouter } from './modules/negotiations/negotiations.routes.js';
import { ordersRouter } from './modules/orders/orders.routes.js';
import { paymentsRouter, razorpayWebhookHandler } from './modules/payments/payments.routes.js';
import { productsRouter } from './modules/products/products.routes.js';
import { contactRouter, wishlistsRouter } from './modules/social/misc.routes.js';
import { uploadsRouter } from './modules/uploads/uploads.routes.js';
import { usersRouter } from './modules/users/users.routes.js';
import { AppError } from './utils/apiError.js';

export function createApp(): Express {
  const app = express();

  app.disable('x-powered-by');
  if (env.isProd) {
    app.set('trust proxy', 1);
  }

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          callback(null, true);
          return;
        }
        if (env.allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new AppError(403, 'CORS_ORIGIN_DENIED', `Origin not allowed: ${origin}`));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key', 'X-Request-Id'],
    }),
  );

  app.use(
    pinoHttp({
      logger,
      genReqId: (req, res) => {
        const headerId = req.headers['x-request-id'];
        const id =
          typeof headerId === 'string' && headerId.trim().length > 0 && headerId.length <= 128
            ? headerId.trim()
            : crypto.randomUUID();
        res.setHeader('X-Request-Id', id);
        return id;
      },
      autoLogging: !env.isTest,
    }),
  );

  app.use(compression());
  app.use(cookieParser());

  // CRITICAL: Razorpay webhook MUST use express.raw() BEFORE express.json()
  // so HMAC-SHA256 verifies the exact raw request body.
  app.post(
    '/api/v1/payments/webhooks/razorpay',
    express.raw({ type: 'application/json', limit: '1mb' }),
    razorpayWebhookHandler,
  );

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  // Friendly root endpoint (API lives under /api/v1; React UI runs on Vite :5173 in dev).
  app.get('/', (_req, res) => {
    res.status(200).json({
      success: true,
      data: {
        service: 'FARM2NEAR API Server',
        tagline: 'Fresh From Nearby Farms. Directly To You.',
        apiBaseUrl: '/api/v1',
        healthCheck: '/api/v1/health',
        readinessCheck: '/api/v1/health/ready',
        ...(!env.isProd
          ? { frontendDevUrl: env.allowedOrigins[0] ?? 'http://localhost:5173' }
          : {}),
      },
    });
  });

  app.use('/api/v1/health', healthRouter);
  app.use('/api/v1', apiRateLimiter);
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/users', usersRouter);
  app.use('/api/v1/addresses', addressesRouter);
  app.use('/api/v1/categories', categoriesRouter);
  app.use('/api/v1/products', productsRouter);
  app.use('/api/v1/inventory', inventoryRouter);
  app.use('/api/v1/uploads', uploadsRouter);
  app.use('/api/v1/discovery', discoveryRouter);
  app.use('/api/v1/cart', cartRouter);
  app.use('/api/v1/wishlists', wishlistsRouter);
  app.use('/api/v1/contact', contactRouter);
  app.use('/api/v1/orders', ordersRouter);
  app.use('/api/v1/payments', paymentsRouter);
  app.use('/api/v1/negotiations', negotiationsRouter);
  app.use('/api/v1/deliveries', deliveriesRouter);
  app.use('/api/v1/reviews', reviewsRouter);
  app.use('/api/v1/notifications', notificationsRouter);
  app.use('/api/v1/insights', insightsRouter);
  app.use('/api/v1/disputes', disputesRouter);
  app.use('/api/v1/reports', reportsRouter);
  app.use('/api/v1/admin', adminRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
