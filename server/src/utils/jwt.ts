import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { Role } from '@farm2near/shared';
import { env } from '../config/env.js';
import { AppError } from './apiError.js';

export interface AccessTokenPayload {
  sub: string;
  role: Role;
  tv: number;
}

const DEV_FALLBACK_SECRET = 'farm2near-dev-only-jwt-access-secret-not-for-prod-use';

function getAccessSecret(): string {
  if (env.JWT_ACCESS_SECRET && env.JWT_ACCESS_SECRET.length >= 16) {
    return env.JWT_ACCESS_SECRET;
  }
  if (env.isProd) {
    throw new Error('JWT_ACCESS_SECRET must be set (>= 32 chars) in production');
  }
  return DEV_FALLBACK_SECRET;
}

export function signAccessToken(payload: AccessTokenPayload): string {
  return jwt.sign(payload, getAccessSecret(), {
    algorithm: 'HS256',
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  try {
    const decoded = jwt.verify(token, getAccessSecret(), { algorithms: ['HS256'] });
    if (
      typeof decoded === 'string' ||
      typeof decoded.sub !== 'string' ||
      typeof decoded.role !== 'string' ||
      typeof decoded.tv !== 'number'
    ) {
      throw new AppError(401, 'INVALID_TOKEN', 'Invalid authentication token');
    }
    return {
      sub: decoded.sub,
      role: decoded.role as Role,
      tv: decoded.tv,
    };
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(401, 'INVALID_TOKEN', 'Invalid or expired authentication token');
  }
}

export function generateOpaqueRefreshToken(): string {
  return crypto.randomBytes(48).toString('base64url');
}

export function hashRefreshToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export const REFRESH_COOKIE_NAME = 'f2n_refresh';

export function getRefreshCookieOptions() {
  return {
    httpOnly: true,
    secure: env.isProd,
    // Cross-site cookie support for split deployments (Vercel frontend <-> Render API).
    sameSite: (env.isProd ? 'none' : 'lax') as 'none' | 'lax',
    path: '/api/v1/auth',
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
  };
}

export function getClearRefreshCookieOptions() {
  return {
    httpOnly: true,
    secure: env.isProd,
    sameSite: (env.isProd ? 'none' : 'lax') as 'none' | 'lax',
    path: '/api/v1/auth',
  };
}
