import { Router } from 'express';
import {
  CHENNAI_DEFAULT_CENTER,
  RADIUS_PRESETS,
  SUPPORTED_LANGUAGES,
  type CapabilitiesResponse,
  type HealthStatusResponse,
  type ReadinessResponse,
} from '@farm2near/shared';
import { env } from '../../config/env.js';
import { getPrisma } from '../../config/prisma.js';

export const healthRouter = Router();

healthRouter.get('/', (_req, res) => {
  const data: HealthStatusResponse = {
    status: 'ok',
    service: 'farm2near-server',
    environment: env.NODE_ENV,
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
  };
  res.status(200).json({ success: true, data });
});

healthRouter.get('/ready', async (_req, res) => {
  const timestamp = new Date().toISOString();

  if (!env.DATABASE_URL) {
    const data: ReadinessResponse = {
      status: 'not_ready',
      database: 'not_configured',
      message: 'DATABASE_URL is not configured in server/.env',
      timestamp,
    };
    res.status(503).json({ success: true, data });
    return;
  }

  try {
    const prisma = getPrisma();
    await prisma.$queryRaw`SELECT 1`;
    const data: ReadinessResponse = {
      status: 'ready',
      database: 'connected',
      timestamp,
    };
    res.status(200).json({ success: true, data });
  } catch (err) {
    const message = env.isProd
      ? 'Database connectivity check failed'
      : err instanceof Error
        ? err.message
        : 'Database connectivity check failed';

    const data: ReadinessResponse = {
      status: 'not_ready',
      database: 'unreachable',
      message,
      timestamp,
    };
    res.status(503).json({ success: true, data });
  }
});

healthRouter.get('/capabilities', (_req, res) => {
  const data: CapabilitiesResponse = {
    razorpayConfigured: env.capabilities.razorpayConfigured,
    razorpayMode: env.capabilities.razorpayMode,
    cloudinaryConfigured: env.capabilities.cloudinaryConfigured,
    smtpConfigured: env.capabilities.smtpConfigured,
    geocodingEnabled: env.capabilities.geocodingEnabled,
    languages: SUPPORTED_LANGUAGES,
    defaultCenter: CHENNAI_DEFAULT_CENTER,
    radiusPresetsKm: RADIUS_PRESETS,
  };
  res.status(200).json({ success: true, data });
});
