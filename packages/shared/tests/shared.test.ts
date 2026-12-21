import { describe, expect, it } from 'vitest';
import {
  CHENNAI_DEFAULT_CENTER,
  ORDER_STATUS_TRANSITIONS,
  OrderStatus,
  PRODUCT_CATEGORIES,
  RADIUS_PRESETS,
  Role,
  boundingBox,
  canTransitionOrderStatus,
  formatDistanceKm,
  formatINR,
  haversineKm,
  radiusKmSchema,
  safeTextSchema,
} from '../src/index.js';

describe('@farm2near/shared', () => {
  it('computes Chennai to Koyambedu distance accurately', () => {
    const dist = haversineKm(
      CHENNAI_DEFAULT_CENTER.lat,
      CHENNAI_DEFAULT_CENTER.lng,
      13.0694,
      80.1948,
    );
    expect(dist).toBeGreaterThan(7);
    expect(dist).toBeLessThan(10);
  });

  it('computes bounding box containing center and radius endpoints', () => {
    const box = boundingBox(CHENNAI_DEFAULT_CENTER.lat, CHENNAI_DEFAULT_CENTER.lng, 20);
    expect(box.minLat).toBeLessThan(CHENNAI_DEFAULT_CENTER.lat);
    expect(box.maxLat).toBeGreaterThan(CHENNAI_DEFAULT_CENTER.lat);
    expect(box.minLng).toBeLessThan(CHENNAI_DEFAULT_CENTER.lng);
    expect(box.maxLng).toBeGreaterThan(CHENNAI_DEFAULT_CENTER.lng);
  });

  it('formats INR amounts and distances', () => {
    expect(formatINR(1250.5)).toBe('₹1,250.50');
    expect(formatINR('42')).toBe('₹42.00');
    expect(formatDistanceKm(0.65)).toBe('650 m');
    expect(formatDistanceKm(12.34)).toBe('12.3 km');
  });

  it('contains all 8 categories with Tamil and Hindi labels', () => {
    expect(PRODUCT_CATEGORIES).toHaveLength(8);
    for (const cat of PRODUCT_CATEGORIES) {
      expect(cat.name.length).toBeGreaterThan(0);
      expect(cat.nameTa.length).toBeGreaterThan(0);
      expect(cat.nameHi.length).toBeGreaterThan(0);
    }
  });

  it('validates radius presets allow-list', () => {
    for (const preset of RADIUS_PRESETS) {
      expect(radiusKmSchema.parse(preset)).toBe(preset);
    }
    expect(() => radiusKmSchema.parse(15)).toThrow();
  });

  it('enforces all 10 order statuses in transition matrix', () => {
    expect(Object.keys(ORDER_STATUS_TRANSITIONS)).toHaveLength(10);
    expect(canTransitionOrderStatus(OrderStatus.ORDER_PLACED, OrderStatus.ACCEPTED, Role.FARMER)).toBe(true);
    expect(canTransitionOrderStatus(OrderStatus.ORDER_PLACED, OrderStatus.ACCEPTED, Role.CONSUMER)).toBe(false);
    expect(canTransitionOrderStatus(OrderStatus.CANCELLED, OrderStatus.COMPLETED, Role.ADMIN)).toBe(false);
    expect(canTransitionOrderStatus(OrderStatus.DELIVERED, OrderStatus.DISPUTED, Role.WHOLESALER)).toBe(true);
  });

  it('normalizes Tamil and Devanagari text safely', () => {
    const schema = safeTextSchema(1, 50);
    expect(schema.parse('  தக்காளி  ')).toBe('தக்காளி');
    expect(schema.parse('टमाटर')).toBe('टमाटर');
  });
});
