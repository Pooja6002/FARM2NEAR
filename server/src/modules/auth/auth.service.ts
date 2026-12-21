import crypto from 'node:crypto';
import type { ChangePasswordInput, LoginInput, RegisterInput } from '@farm2near/shared';
import type { Request } from 'express';
import { env } from '../../config/env.js';
import { getPrisma } from '../../config/prisma.js';
import { AppError } from '../../utils/apiError.js';
import { writeAuditLog } from '../../utils/audit.js';
import {
  generateOpaqueRefreshToken,
  hashRefreshToken,
  signAccessToken,
} from '../../utils/jwt.js';
import { hashPassword, verifyPassword } from '../../utils/password.js';

export const SAFE_USER_SELECT = {
  id: true,
  email: true,
  phone: true,
  fullName: true,
  role: true,
  accountStatus: true,
  preferredLanguage: true,
  avatarUrl: true,
  emailVerifiedAt: true,
  phoneVerifiedAt: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
  farmerProfile: {
    select: {
      id: true,
      farmName: true,
      farmNameTa: true,
      bio: true,
      farmType: true,
      isOrganicCertified: true,
      certificationNo: true,
      verificationStatus: true,
      verifiedAt: true,
      farmAddressLine: true,
      locality: true,
      district: true,
      state: true,
      pincode: true,
      farmLat: true,
      farmLng: true,
      deliveryRadiusKm: true,
      offersPickup: true,
      offersDelivery: true,
      upiId: true,
      ratingAvg: true,
      ratingCount: true,
      completedOrderCount: true,
    },
  },
  buyerProfile: {
    select: {
      id: true,
      businessName: true,
      businessType: true,
      gstNumber: true,
      fssaiNumber: true,
      verificationStatus: true,
      defaultAddressId: true,
      preferredRadiusKm: true,
    },
  },
} as const;

function refreshExpiryDate(): Date {
  return new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);
}

async function issueSession(
  userId: string,
  role: 'FARMER' | 'WHOLESALER' | 'CONSUMER' | 'ADMIN',
  tokenVersion: number,
  req: Request,
  existingFamilyId?: string,
) {
  const prisma = getPrisma();
  const accessToken = signAccessToken({ sub: userId, role, tv: tokenVersion });
  const rawRefreshToken = generateOpaqueRefreshToken();
  const tokenHash = hashRefreshToken(rawRefreshToken);
  const familyId = existingFamilyId ?? crypto.randomUUID();

  const stored = await prisma.refreshToken.create({
    data: {
      userId,
      tokenHash,
      familyId,
      expiresAt: refreshExpiryDate(),
      userAgent: req.headers['user-agent']?.slice(0, 500) ?? null,
      ipAddress: req.ip ?? null,
    },
    select: { id: true },
  });

  return { accessToken, rawRefreshToken, refreshTokenId: stored.id, familyId };
}

export async function registerUser(input: RegisterInput, req: Request) {
  const prisma = getPrisma();

  const existing = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true },
  });
  if (existing) {
    throw new AppError(409, 'EMAIL_TAKEN', 'An account with this email already exists');
  }

  if (input.phone) {
    const existingPhone = await prisma.user.findUnique({
      where: { phone: input.phone },
      select: { id: true },
    });
    if (existingPhone) {
      throw new AppError(409, 'PHONE_TAKEN', 'An account with this phone number already exists');
    }
  }

  const passwordHash = await hashPassword(input.password);

  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        email: input.email,
        phone: input.phone ?? null,
        passwordHash,
        fullName: input.fullName,
        role: input.role,
        preferredLanguage: input.preferredLanguage,
        accountStatus: 'ACTIVE',
      },
      select: { id: true, role: true, tokenVersion: true },
    });

    if (input.role === 'FARMER') {
      await tx.farmerProfile.create({
        data: {
          userId: created.id,
          farmName: input.farmName!,
          farmNameTa: input.farmNameTa ?? null,
          farmAddressLine: input.farmAddressLine ?? input.locality!,
          locality: input.locality!,
          district: input.district!,
          state: 'Tamil Nadu',
          pincode: input.pincode!,
          farmLat: input.farmLat ?? 13.0827,
          farmLng: input.farmLng ?? 80.2707,
          deliveryRadiusKm: input.deliveryRadiusKm ?? 20,
          verificationStatus: 'UNVERIFIED',
        },
      });
    } else {
      await tx.buyerProfile.create({
        data: {
          userId: created.id,
          businessName: input.role === 'WHOLESALER' ? input.businessName! : null,
          businessType:
            input.role === 'WHOLESALER' ? (input.businessType ?? 'WHOLESALER') : 'HOUSEHOLD',
          gstNumber: input.gstNumber ?? null,
          fssaiNumber: input.fssaiNumber ?? null,
          verificationStatus: 'UNVERIFIED',
          preferredRadiusKm: 20,
        },
      });
    }

    await writeAuditLog(
      {
        actorId: created.id,
        actorRole: created.role,
        action: 'USER_REGISTERED',
        entityType: 'User',
        entityId: created.id,
        afterState: { role: created.role, email: input.email },
        req,
      },
      tx,
    );

    return created;
  });

  const session = await issueSession(user.id, user.role, user.tokenVersion, req);
  const fullUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: SAFE_USER_SELECT,
  });

  return { user: fullUser, accessToken: session.accessToken, refreshToken: session.rawRefreshToken };
}

export async function loginUser(input: LoginInput, req: Request) {
  const prisma = getPrisma();

  const user = await prisma.user.findFirst({
    where: { email: input.email, deletedAt: null },
    select: {
      id: true,
      passwordHash: true,
      role: true,
      accountStatus: true,
      tokenVersion: true,
    },
  });

  if (!user) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  const valid = await verifyPassword(input.password, user.passwordHash);
  if (!valid) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  if (user.accountStatus === 'SUSPENDED' || user.accountStatus === 'DEACTIVATED') {
    throw new AppError(
      403,
      'ACCOUNT_INACTIVE',
      `Your account is ${user.accountStatus.toLowerCase()}. Please contact support.`,
    );
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  const session = await issueSession(user.id, user.role, user.tokenVersion, req);
  const fullUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: SAFE_USER_SELECT,
  });

  return { user: fullUser, accessToken: session.accessToken, refreshToken: session.rawRefreshToken };
}

export async function refreshSession(rawToken: string | undefined, req: Request) {
  if (!rawToken) {
    throw new AppError(401, 'REFRESH_MISSING', 'Refresh token missing');
  }

  const prisma = getPrisma();
  const tokenHash = hashRefreshToken(rawToken);
  const existing = await prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: {
      user: {
        select: {
          id: true,
          role: true,
          accountStatus: true,
          tokenVersion: true,
          deletedAt: true,
        },
      },
    },
  });

  if (!existing) {
    throw new AppError(401, 'REFRESH_INVALID', 'Invalid refresh token');
  }

  // Rotation reuse detection: revoke the entire family if a revoked token is replayed.
  if (existing.revokedAt) {
    await prisma.refreshToken.updateMany({
      where: { familyId: existing.familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await writeAuditLog({
      actorId: existing.userId,
      actorRole: existing.user.role,
      action: 'AUTH_REUSE_DETECTED',
      entityType: 'RefreshToken',
      entityId: existing.familyId,
      afterState: { reusedTokenId: existing.id },
      req,
    });
    throw new AppError(401, 'REFRESH_REUSED', 'Session compromised. Please sign in again.');
  }

  if (existing.expiresAt < new Date()) {
    await prisma.refreshToken.update({
      where: { id: existing.id },
      data: { revokedAt: new Date() },
    });
    throw new AppError(401, 'REFRESH_EXPIRED', 'Refresh token expired. Please sign in again.');
  }

  if (
    existing.user.deletedAt ||
    existing.user.accountStatus === 'SUSPENDED' ||
    existing.user.accountStatus === 'DEACTIVATED'
  ) {
    await prisma.refreshToken.updateMany({
      where: { userId: existing.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    throw new AppError(403, 'ACCOUNT_INACTIVE', 'Your account is no longer active.');
  }

  const session = await issueSession(
    existing.user.id,
    existing.user.role,
    existing.user.tokenVersion,
    req,
    existing.familyId,
  );

  await prisma.refreshToken.update({
    where: { id: existing.id },
    data: { revokedAt: new Date(), replacedByTokenId: session.refreshTokenId },
  });

  const fullUser = await prisma.user.findUnique({
    where: { id: existing.user.id },
    select: SAFE_USER_SELECT,
  });

  return { user: fullUser, accessToken: session.accessToken, refreshToken: session.rawRefreshToken };
}

export async function logoutSession(rawToken: string | undefined) {
  if (!rawToken) return;
  const prisma = getPrisma();
  const tokenHash = hashRefreshToken(rawToken);
  await prisma.refreshToken.updateMany({
    where: { tokenHash, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function getMe(userId: string) {
  const prisma = getPrisma();
  const user = await prisma.user.findFirst({
    where: { id: userId, deletedAt: null },
    select: SAFE_USER_SELECT,
  });
  if (!user) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
  }
  return user;
}

export async function changePassword(userId: string, input: ChangePasswordInput, req: Request) {
  const prisma = getPrisma();
  const user = await prisma.user.findFirst({
    where: { id: userId, deletedAt: null },
    select: { id: true, passwordHash: true, role: true },
  });
  if (!user) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
  }
  const ok = await verifyPassword(input.currentPassword, user.passwordHash);
  if (!ok) {
    throw new AppError(400, 'INVALID_CURRENT_PASSWORD', 'Current password is incorrect');
  }

  const newHash = await hashPassword(input.newPassword);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: { passwordHash: newHash, tokenVersion: { increment: 1 } },
    });
    await tx.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await writeAuditLog(
      {
        actorId: userId,
        actorRole: user.role,
        action: 'PASSWORD_CHANGED',
        entityType: 'User',
        entityId: userId,
        req,
      },
      tx,
    );
  });
}
