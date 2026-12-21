import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';

const app = createApp();

describe('Health & Core Middleware', () => {
  it('GET / returns friendly API info without breaking 404 handling', async () => {
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.service).toBe('FARM2NEAR API Server');
    expect(res.body.data.apiBaseUrl).toBe('/api/v1');
    expect(res.body.data.healthCheck).toBe('/api/v1/health');
  });

  it('GET /api/v1/health returns liveness payload', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
    expect(res.body.data.service).toBe('farm2near-server');
    expect(res.headers['x-request-id']).toBeTruthy();
  });

  it('GET /api/v1/health/capabilities exposes honest unconfigured state', async () => {
    const res = await request(app).get('/api/v1/health/capabilities');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.languages).toEqual(['en', 'ta', 'hi']);
    expect(res.body.data.radiusPresetsKm).toEqual([5, 10, 20, 50]);
    expect(res.body.data.defaultCenter.city).toBe('Chennai');
    expect(typeof res.body.data.razorpayConfigured).toBe('boolean');
    expect(typeof res.body.data.cloudinaryConfigured).toBe('boolean');
  });

  it('returns consistent 404 envelope for unknown routes', async () => {
    const res = await request(app).get('/api/v1/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('ROUTE_NOT_FOUND');
    expect(res.body.requestId).toBeTruthy();
  });

  it('allows configured CORS origin and rejects unknown origin', async () => {
    const allowed = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'http://localhost:5173');
    expect(allowed.status).toBe(200);
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(allowed.headers['access-control-allow-credentials']).toBe('true');

    const denied = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'https://evil.example.com');
    expect(denied.status).toBe(403);
    expect(denied.body.success).toBe(false);
    expect(denied.body.error.code).toBe('CORS_ORIGIN_DENIED');
  });

  it('allows credentialed login preflight with the required request headers', async () => {
    const preflight = await request(app)
      .options('/api/v1/auth/login')
      .set('Origin', 'http://localhost:5173')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type');

    expect(preflight.status).toBe(204);
    expect(preflight.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(preflight.headers['access-control-allow-credentials']).toBe('true');
    expect(preflight.headers['access-control-allow-methods']).toContain('POST');
    expect(preflight.headers['access-control-allow-headers']).toMatch(/content-type/i);
  });
});
