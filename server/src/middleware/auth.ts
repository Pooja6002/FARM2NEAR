import type { Request, Response, NextFunction } from 'express';
import type { Role } from '@farm2near/shared';
import { getPrisma } from '../config/prisma.js';
import { AppError } from '../utils/apiError.js';
import { verifyAccessToken } from '../utils/jwt.js';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  accountStatus: string;
  preferredLanguage: string;
  tokenVersion: number;
  farmerProfileId: string | null;
  farmerVerificationStatus: string | null;
  buyerProfileId: string | null;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

async function loadAuthUser(userId: string, tokenVersion: number): Promise<AuthUser> {
  const prisma = getPrisma();
  const user = await prisma.user.findFirst({
    where: { id: userId, deletedAt: null },
    select: {
      id: true,
      email: true,
      fullName: true,
      role: true,
      accountStatus: true,
      preferredLanguage: true,
      tokenVersion: true,
      farmerProfile: { select: { id: true, verificationStatus: true } },
      buyerProfile: { select: { id: true } },
    },
  });

  if (!user) {
    throw new AppError(401, 'UNAUTHORIZED', 'Account no longer exists');
  }
  if (user.tokenVersion !== tokenVersion) {
    throw new AppError(401, 'TOKEN_REVOKED', 'Session has been invalidated. Please sign in again.');
  }
  if (user.accountStatus === 'SUSPENDED' || user.accountStatus === 'DEACTIVATED') {
    throw new AppError(
      403,
      'ACCOUNT_INACTIVE',
      `Your account is ${user.accountStatus.toLowerCase()}. Please contact support.`,
    );
  }

  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    accountStatus: user.accountStatus,
    preferredLanguage: user.preferredLanguage,
    tokenVersion: user.tokenVersion,
    farmerProfileId: user.farmerProfile?.id ?? null,
    farmerVerificationStatus: user.farmerProfile?.verificationStatus ?? null,
    buyerProfileId: user.buyerProfile?.id ?? null,
  };
}

export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
    }
    const payload = verifyAccessToken(token);
    req.user = await loadAuthUser(payload.sub, payload.tv);
    next();
  } catch (err) {
    next(err);
  }
}

export async function optionalAuth(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      next();
      return;
    }
    const payload = verifyAccessToken(token);
    req.user = await loadAuthUser(payload.sub, payload.tv);
    next();
  } catch {
    next();
  }
}

export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'));
      return;
    }
    if (!roles.includes(req.user.role)) {
      next(new AppError(403, 'FORBIDDEN', 'You do not have permission to perform this action'));
      return;
    }
    next();
  };
}
