import './helpers/testDb.js';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { disconnectPrisma, getPrisma } from '../src/config/prisma.js';
import { resetTestData } from './helpers/testDb.js';

const app = createApp();

describe('Phase 1 Auth, RBAC, Profiles & Addresses (real PostgreSQL test DB)', () => {
  beforeAll(async () => {
    const prisma = getPrisma();
    await prisma.$queryRaw`SELECT 1`;
  });

  beforeEach(async () => {
    await resetTestData();
  });

  afterAll(async () => {
    await disconnectPrisma();
  });

  it('registers a farmer, logs in, rotates refresh cookie, and detects token reuse', async () => {
    const regRes = await request(app).post('/api/v1/auth/register').send({
      email: 'farmer1@test.local',
      password: 'Password123',
      fullName: 'Murugan Test',
      phone: '+919840101010',
      role: 'FARMER',
      farmName: 'Kaveri Test Farm',
      locality: 'Tiruvallur',
      district: 'Tiruvallur',
      pincode: '602003',
      farmLat: 13.1431,
      farmLng: 79.9089,
    });

    expect(regRes.status).toBe(201);
    expect(regRes.body.success).toBe(true);
    expect(regRes.body.data.user.role).toBe('FARMER');
    expect(regRes.body.data.user.farmerProfile.farmName).toBe('Kaveri Test Farm');
    expect(regRes.body.data.user.passwordHash).toBeUndefined();
    const accessToken1 = regRes.body.data.accessToken as string;
    const cookie1 = regRes.headers['set-cookie']?.[0];
    expect(cookie1).toContain('f2n_refresh=');
    expect(cookie1).toContain('HttpOnly');

    // /me succeeds with access token
    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken1}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.email).toBe('farmer1@test.local');

    // Refresh rotates token cleanly
    const refreshRes = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie1!);
    expect(refreshRes.status).toBe(200);
    const cookie2 = refreshRes.headers['set-cookie']?.[0];
    expect(cookie2).toContain('f2n_refresh=');
    expect(cookie2).not.toBe(cookie1);

    // Replaying revoked cookie1 triggers family reuse detection & revokes cookie2 too
    const replayRes = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie1!);
    expect(replayRes.status).toBe(401);
    expect(replayRes.body.error.code).toBe('REFRESH_REUSED');

    const afterReplayRes = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie2!);
    expect(afterReplayRes.status).toBe(401);

    // AuditLog recorded AUTH_REUSE_DETECTED
    const reuseLog = await getPrisma().auditLog.findFirst({
      where: { action: 'AUTH_REUSE_DETECTED' },
    });
    expect(reuseLog).not.toBeNull();
  });

  it('blocks public ADMIN registration and duplicate emails', async () => {
    const adminAttempt = await request(app).post('/api/v1/auth/register').send({
      email: 'hacker@test.local',
      password: 'Password123',
      fullName: 'Not Admin',
      role: 'ADMIN',
    });
    expect(adminAttempt.status).toBe(400);

    const consumerPayload = {
      email: 'buyer@test.local',
      password: 'Password123',
      fullName: 'Divya Test',
      role: 'CONSUMER',
    };
    const first = await request(app).post('/api/v1/auth/register').send(consumerPayload);
    expect(first.status).toBe(201);

    const dup = await request(app).post('/api/v1/auth/register').send(consumerPayload);
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('EMAIL_TAKEN');
  });

  it('enforces RBAC on farmer verification and supports profile + address CRUD with single default', async () => {
    const consumerReg = await request(app).post('/api/v1/auth/register').send({
      email: 'consumer1@test.local',
      password: 'Password123',
      fullName: 'Arun Test',
      role: 'CONSUMER',
    });
    const token = consumerReg.body.data.accessToken as string;

    // Consumer blocked from farmer-only endpoint
    const forbidden = await request(app)
      .get('/api/v1/users/farmer/verification')
      .set('Authorization', `Bearer ${token}`);
    expect(forbidden.status).toBe(403);

    // Update profile
    const patchRes = await request(app)
      .patch('/api/v1/users/me')
      .set('Authorization', `Bearer ${token}`)
      .send({
        fullName: 'Arun Updated',
        preferredLanguage: 'TA',
        buyerProfile: { preferredRadiusKm: 10 },
      });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.fullName).toBe('Arun Updated');
    expect(patchRes.body.data.preferredLanguage).toBe('TA');
    expect(patchRes.body.data.buyerProfile.preferredRadiusKm).toBe(10);

    // Create two addresses — second set as default replaces first cleanly
    const addr1 = await request(app)
      .post('/api/v1/addresses')
      .set('Authorization', `Bearer ${token}`)
      .send({
        label: 'Home',
        recipientName: 'Arun',
        phone: '+919840300099',
        line1: '10 Adyar Main Rd',
        locality: 'Adyar',
        city: 'Chennai',
        district: 'Chennai',
        pincode: '600020',
        latitude: 13.0012,
        longitude: 80.2565,
      });
    expect(addr1.status).toBe(201);
    expect(addr1.body.data.isDefault).toBe(true);

    const addr2 = await request(app)
      .post('/api/v1/addresses')
      .set('Authorization', `Bearer ${token}`)
      .send({
        label: 'Office',
        recipientName: 'Arun',
        phone: '+919840300099',
        line1: '50 Anna Salai',
        locality: 'Guindy',
        city: 'Chennai',
        district: 'Chennai',
        pincode: '600032',
        latitude: 13.0067,
        longitude: 80.2206,
        isDefault: true,
      });
    expect(addr2.status).toBe(201);
    expect(addr2.body.data.isDefault).toBe(true);

    const list = await request(app)
      .get('/api/v1/addresses')
      .set('Authorization', `Bearer ${token}`);
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(2);
    expect(list.body.data.filter((a: { isDefault: boolean }) => a.isDefault)).toHaveLength(1);
    expect(list.body.data[0].id).toBe(addr2.body.data.id);

    // Delete address
    const del = await request(app)
      .delete(`/api/v1/addresses/${addr1.body.data.id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(del.status).toBe(200);
  });

  it('prevents suspended user from authenticating or using existing tokens', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({
      email: 'suspend@test.local',
      password: 'Password123',
      fullName: 'Suspend Test',
      role: 'CONSUMER',
    });
    const token = reg.body.data.accessToken as string;
    const userId = reg.body.data.user.id as string;

    await getPrisma().user.update({
      where: { id: userId },
      data: { accountStatus: 'SUSPENDED', tokenVersion: { increment: 1 } },
    });

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(meRes.status).toBe(401);

    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'suspend@test.local',
      password: 'Password123',
    });
    expect(loginRes.status).toBe(403);
  });
});
