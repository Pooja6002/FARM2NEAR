import './helpers/testDb.js';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { disconnectPrisma, getPrisma } from '../src/config/prisma.js';
import { hashPassword } from '../src/utils/password.js';
import { resetTestData } from './helpers/testDb.js';

const app = createApp();

async function seedTestContext() {
  const prisma = getPrisma();
  const cat = await prisma.productCategory.create({
    data: { slug: 'vegetables', name: 'Vegetables', nameTa: 'காய்கறிகள்', nameHi: 'सब्जियां', sortOrder: 1 },
  });

  const adminUser = await prisma.user.create({
    data: {
      email: 'admin@test.local',
      passwordHash: await hashPassword('AdminPass123'),
      fullName: 'Test Admin',
      role: 'ADMIN',
      accountStatus: 'ACTIVE',
    },
  });

  return { cat, adminUser };
}

describe('End-to-End Marketplace Workflows A-E (real PostgreSQL test DB)', () => {
  beforeAll(async () => {
    await getPrisma().$queryRaw`SELECT 1`;
  });

  beforeEach(async () => {
    await resetTestData();
  });

  afterAll(async () => {
    await disconnectPrisma();
  });

  it('restricts category management to admins and supports create, edit, deactivate, and reactivate', async () => {
    const { cat } = await seedTestContext();
    const adminLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'admin@test.local',
      password: 'AdminPass123',
    });
    const adminToken = adminLogin.body.data.accessToken as string;
    const consumerReg = await request(app).post('/api/v1/auth/register').send({
      email: 'categorybuyer@test.local',
      password: 'Password123',
      fullName: 'Category Buyer',
      role: 'CONSUMER',
    });
    const consumerToken = consumerReg.body.data.accessToken as string;

    expect((await request(app).get('/api/v1/categories/manage')).status).toBe(401);
    expect(
      (await request(app)
        .get('/api/v1/categories/manage')
        .set('Authorization', `Bearer ${consumerToken}`)).status,
    ).toBe(403);
    expect(
      (await request(app)
        .post('/api/v1/categories')
        .set('Authorization', `Bearer ${consumerToken}`)
        .send({
          slug: 'fruits',
          name: 'Fruits',
          nameTa: 'பழங்கள்',
          nameHi: 'फल',
        })).status,
    ).toBe(403);
    expect(
      (await request(app)
        .patch(`/api/v1/categories/${cat.id}`)
        .set('Authorization', `Bearer ${consumerToken}`)
        .send({ isActive: false })).status,
    ).toBe(403);
    expect(
      (await request(app)
        .delete(`/api/v1/categories/${cat.id}`)
        .set('Authorization', `Bearer ${consumerToken}`)).status,
    ).toBe(403);

    const created = await request(app)
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        slug: 'fruits',
        name: 'Fruits',
        nameTa: 'பழங்கள்',
        nameHi: 'फल',
        description: 'Seasonal fruit',
        sortOrder: 2,
      });
    expect(created.status).toBe(201);
    const categoryId = created.body.data.id as string;

    const update = await request(app)
      .patch(`/api/v1/categories/${categoryId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Fresh Fruits' });
    expect(update.status).toBe(200);
    expect(update.body.data.name).toBe('Fresh Fruits');

    const deactivate = await request(app)
      .patch(`/api/v1/categories/${categoryId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false });
    expect(deactivate.status).toBe(200);
    expect(deactivate.body.data.isActive).toBe(false);

    const managed = await request(app)
      .get('/api/v1/categories/manage')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(managed.status).toBe(200);
    expect(managed.body.data.find((category: { id: string }) => category.id === categoryId)).toMatchObject({
      name: 'Fresh Fruits',
      isActive: false,
    });

    const publicList = await request(app).get('/api/v1/categories');
    expect(publicList.body.data.map((category: { id: string }) => category.id)).toEqual([cat.id]);

    const reactivate = await request(app)
      .patch(`/api/v1/categories/${categoryId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: true });
    expect(reactivate.status).toBe(200);
    expect(reactivate.body.data.isActive).toBe(true);
  });

  it('prevents overselling under 10 concurrent checkouts competing for stock=3', async () => {
    const { cat, adminUser } = await seedTestContext();

    // Register & approve farmer
    const farmerReg = await request(app).post('/api/v1/auth/register').send({
      email: 'racefarmer@test.local',
      password: 'Password123',
      fullName: 'Race Farmer',
      role: 'FARMER',
      farmName: 'Race Farm',
      locality: 'Red Hills',
      district: 'Tiruvallur',
      pincode: '600052',
      farmLat: 13.1869,
      farmLng: 80.1932,
    });
    const farmerToken = farmerReg.body.data.accessToken as string;
    const farmerProfileId = farmerReg.body.data.user.farmerProfile.id as string;

    await getPrisma().farmerProfile.update({
      where: { id: farmerProfileId },
      data: { verificationStatus: 'APPROVED', verifiedAt: new Date() },
    });

    const prodRes = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${farmerToken}`)
      .send({
        categoryId: cat.id,
        name: 'Limited Country Tomato',
        nameTa: 'நாட்டு தக்காளி',
        description: 'Only 3 kg available for concurrency test',
        listingMode: 'BOTH',
        unit: 'KG',
        retailPrice: 40,
        wholesalePrice: 30,
        minOrderQty: 1,
        initialStock: 3,
        status: 'ACTIVE',
      });
    expect(prodRes.status).toBe(201);
    const productId = prodRes.body.data.id as string;

    // Create 10 independent buyers with addresses
    const buyers = await Promise.all(
      Array.from({ length: 10 }, async (_, idx) => {
        const reg = await request(app).post('/api/v1/auth/register').send({
          email: `buyer${idx}@test.local`,
          password: 'Password123',
          fullName: `Buyer ${idx}`,
          role: 'CONSUMER',
        });
        const tok = reg.body.data.accessToken as string;
        const addr = await request(app)
          .post('/api/v1/addresses')
          .set('Authorization', `Bearer ${tok}`)
          .send({
            label: 'Home',
            recipientName: `Buyer ${idx}`,
            phone: '+919840000010',
            line1: '10 Anna Nagar',
            locality: 'Anna Nagar',
            city: 'Chennai',
            district: 'Chennai',
            pincode: '600040',
            latitude: 13.085,
            longitude: 80.2101,
          });
        return { tok, addressId: addr.body.data.id as string };
      }),
    );

    // Fire 10 simultaneous orders requesting qty=1 against availableQty=3
    const results = await Promise.all(
      buyers.map(({ tok, addressId }) =>
        request(app)
          .post('/api/v1/orders')
          .set('Authorization', `Bearer ${tok}`)
          .send({
            deliveryAddressId: addressId,
            paymentMethod: 'COD',
            deliveryMethod: 'LOCAL_DELIVERY',
            fromCart: false,
            items: [{ productId, qty: 1 }],
          }),
      ),
    );

    const successes = results.filter((r) => r.status === 201);
    const conflicts = results.filter((r) => r.status === 409 && r.body.error.code === 'INSUFFICIENT_STOCK');
    expect(successes).toHaveLength(3);
    expect(conflicts).toHaveLength(7);

    const inv = await getPrisma().inventory.findUnique({ where: { productId } });
    expect(Number(inv?.availableQty)).toBe(0);
    expect(Number(inv?.reservedQty)).toBe(3);

    // Ensure admin user wasn't unused
    expect(adminUser.role).toBe('ADMIN');
  });

  it('completes full Journeys A-E: verify, list, geo search, Tamil search, RFQ, order lifecycle, PDF invoice, review & admin', async () => {
    const { cat } = await seedTestContext();

    // Admin login
    const adminLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'admin@test.local',
      password: 'AdminPass123',
    });
    expect(adminLogin.status).toBe(200);
    const adminToken = adminLogin.body.data.accessToken as string;

    // A: Farmer registers & submits verification; draft hidden until approved
    const fReg = await request(app).post('/api/v1/auth/register').send({
      email: 'murugan@test.local',
      password: 'Password123',
      fullName: 'Murugan',
      role: 'FARMER',
      farmName: 'Kaveri Green Acres',
      locality: 'Red Hills',
      district: 'Tiruvallur',
      pincode: '600052',
      farmLat: 13.1869,
      farmLng: 80.1932,
    });
    const farmerToken = fReg.body.data.accessToken as string;

    const vSubmit = await request(app)
      .post('/api/v1/users/farmer/verification')
      .set('Authorization', `Bearer ${farmerToken}`)
      .send({
        docType: 'LAND_PATTA',
        cloudinaryPublicId: 'dev-test/patta-doc',
        mimeType: 'application/pdf',
        bytes: 12000,
      });
    expect(vSubmit.status).toBe(201);

    // Farmer adds product while unverified -> forced DRAFT
    const draftProd = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${farmerToken}`)
      .send({
        categoryId: cat.id,
        name: 'Country Tomato',
        nameTa: 'நாட்டு தக்காளி',
        description: 'Fresh organic tomatoes from Red Hills',
        listingMode: 'BOTH',
        unit: 'KG',
        retailPrice: 38,
        wholesalePrice: 28,
        minOrderQty: 10,
        initialStock: 100,
        status: 'ACTIVE',
      });
    expect(draftProd.status).toBe(201);
    expect(draftProd.body.data.status).toBe('DRAFT');
    expect(draftProd.body.data.savedAsDraftBecauseUnverified).toBe(true);
    const productId = draftProd.body.data.id as string;

    // Public listing hides unverified farmer's draft
    const hiddenCheck = await request(app).get('/api/v1/products');
    expect(hiddenCheck.body.data).toHaveLength(0);

    // E: Admin approves farmer verification -> farmer publishes product & updates inventory
    const approveRes = await request(app)
      .patch(`/api/v1/admin/verifications/${vSubmit.body.data.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'APPROVED', adminNotes: 'Verified test docs' });
    expect(approveRes.status).toBe(200);

    const publishRes = await request(app)
      .patch(`/api/v1/products/${productId}`)
      .set('Authorization', `Bearer ${farmerToken}`)
      .send({ status: 'ACTIVE' });
    expect(publishRes.status).toBe(200);
    expect(publishRes.body.data.status).toBe('ACTIVE');

    const invUpdate = await request(app)
      .patch(`/api/v1/inventory/${productId}`)
      .set('Authorization', `Bearer ${farmerToken}`)
      .send({ availableQty: 120, reason: 'Morning restock' });
    expect(invUpdate.status).toBe(200);
    expect(invUpdate.body.data.availableQty).toBe(120);

    const listingQuery = {
      q: 'Country',
      category: 'vegetables',
      lat: 13.0827,
      lng: 80.2707,
      radiusKm: 20,
      page: 1,
      limit: 1,
    };
    const listing = await request(app).get('/api/v1/products').query(listingQuery);
    expect(listing.status).toBe(200);
    expect(listing.headers['cache-control']).toBe('no-store');
    expect(listing.body.data).toHaveLength(1);
    expect(listing.body.data[0].id).toBe(productId);
    expect(listing.body.meta).toMatchObject({ page: 1, limit: 1, total: 1, totalPages: 1 });

    const revalidatedListing = await request(app)
      .get('/api/v1/products')
      .query(listingQuery)
      .set('If-None-Match', listing.headers.etag);
    expect(revalidatedListing.status).toBe(200);
    expect(revalidatedListing.body.data).toHaveLength(1);

    const recommendations = await request(app).get('/api/v1/insights/recommendations');
    expect(recommendations.status).toBe(200);
    expect(recommendations.headers['cache-control']).toBe('no-store');
    expect(recommendations.body.data.map((p: { id: string }) => p.id)).toContain(productId);

    const revalidatedRecommendations = await request(app)
      .get('/api/v1/insights/recommendations')
      .set('If-None-Match', recommendations.headers.etag);
    expect(revalidatedRecommendations.status).toBe(200);
    expect(revalidatedRecommendations.body.data.map((p: { id: string }) => p.id)).toContain(productId);

    // Tamil script & radius search works
    const taSearch = await request(app).get('/api/v1/products').query({
      q: 'நாட்டு',
      lat: 13.0827,
      lng: 80.2707,
      radiusKm: 20,
      sort: 'distance',
    });
    expect(taSearch.status).toBe(200);
    expect(taSearch.body.data).toHaveLength(1);
    expect(taSearch.body.data[0].distanceKm).toBeGreaterThan(0);
    expect(taSearch.body.data[0].distanceKm).toBeLessThanOrEqual(20);

    // B: Consumer registers, adds address, adds to cart, checks out with Idempotency-Key
    const cReg = await request(app).post('/api/v1/auth/register').send({
      email: 'divya@test.local',
      password: 'Password123',
      fullName: 'Divya',
      role: 'CONSUMER',
    });
    const consumerToken = cReg.body.data.accessToken as string;

    const cAddr = await request(app)
      .post('/api/v1/addresses')
      .set('Authorization', `Bearer ${consumerToken}`)
      .send({
        label: 'Home',
        recipientName: 'Divya',
        phone: '+919840300001',
        line1: '12 Adyar Cross',
        locality: 'Adyar',
        city: 'Chennai',
        district: 'Chennai',
        pincode: '600020',
        latitude: 13.0012,
        longitude: 80.2565,
      });
    const addrId = cAddr.body.data.id as string;

    const cartAdd = await request(app)
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${consumerToken}`)
      .send({ productId, qty: 2 });
    expect(cartAdd.status).toBe(201);

    const idemKey = 'test-checkout-key-001';
    const order1 = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${consumerToken}`)
      .set('Idempotency-Key', idemKey)
      .send({
        deliveryAddressId: addrId,
        paymentMethod: 'COD',
        deliveryMethod: 'LOCAL_DELIVERY',
        fromCart: true,
      });
    expect(order1.status).toBe(201);
    const orderId = order1.body.data.orders[0].id as string;

    // Duplicate POST with same Idempotency-Key returns same order without double stock deduction
    const orderDup = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${consumerToken}`)
      .set('Idempotency-Key', idemKey)
      .send({
        deliveryAddressId: addrId,
        paymentMethod: 'COD',
        deliveryMethod: 'LOCAL_DELIVERY',
        fromCart: true,
      });
    expect(orderDup.status).toBe(201);
    expect(orderDup.body.data.orders[0].id).toBe(orderId);

    const afterOrderInv = await getPrisma().inventory.findUnique({ where: { productId } });
    expect(Number(afterOrderInv?.availableQty)).toBe(118);

    // C: Farmer advances order through lifecycle
    for (const status of ['ACCEPTED', 'PREPARING_ORDER', 'OUT_FOR_DELIVERY', 'DELIVERED']) {
      const st = await request(app)
        .patch(`/api/v1/orders/${orderId}/status`)
        .set('Authorization', `Bearer ${farmerToken}`)
        .send({ status });
      expect(st.status).toBe(200);
    }

    // D: Consumer confirms completion, downloads PDF invoice, submits review
    const comp = await request(app)
      .patch(`/api/v1/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${consumerToken}`)
      .send({ status: 'COMPLETED' });
    expect(comp.status).toBe(200);

    const pdfRes = await request(app)
      .get(`/api/v1/orders/${orderId}/invoice`)
      .set('Authorization', `Bearer ${consumerToken}`);
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');

    const revRes = await request(app)
      .post('/api/v1/reviews')
      .set('Authorization', `Bearer ${consumerToken}`)
      .send({ orderId, productId, rating: 5, comment: 'Very fresh tomatoes!' });
    expect(revRes.status).toBe(201);

    // Wholesaler RFQ negotiation -> convert to B2B order
    const wReg = await request(app).post('/api/v1/auth/register').send({
      email: 'koyambedu@test.local',
      password: 'Password123',
      fullName: 'Karthik',
      role: 'WHOLESALER',
      businessName: 'Koyambedu Traders',
    });
    const wToken = wReg.body.data.accessToken as string;
    const wAddr = await request(app)
      .post('/api/v1/addresses')
      .set('Authorization', `Bearer ${wToken}`)
      .send({
        label: 'Shop',
        recipientName: 'Karthik',
        phone: '+919840200001',
        line1: 'Shop 12 Koyambedu',
        locality: 'Koyambedu',
        city: 'Chennai',
        district: 'Chennai',
        pincode: '600107',
        latitude: 13.0694,
        longitude: 80.1948,
      });

    const rfq = await request(app)
      .post('/api/v1/negotiations')
      .set('Authorization', `Bearer ${wToken}`)
      .send({ productId, requestedQty: 20, proposedUnitPrice: 24 });
    expect(rfq.status).toBe(201);

    const acceptRfq = await request(app)
      .patch(`/api/v1/negotiations/${rfq.body.data.id}/respond`)
      .set('Authorization', `Bearer ${farmerToken}`)
      .send({ action: 'ACCEPT' });
    expect(acceptRfq.status).toBe(200);

    const conv = await request(app)
      .post(`/api/v1/negotiations/${rfq.body.data.id}/convert-order`)
      .set('Authorization', `Bearer ${wToken}`)
      .send({ deliveryAddressId: wAddr.body.data.id, paymentMethod: 'COD' });
    expect(conv.status).toBe(201);
    expect(Number(conv.body.data.totalAmount)).toBe(480);

    // Price trends strictly separates confirmed orders from indicative market rows
    const trends = await request(app).get('/api/v1/insights/price-trends');
    expect(trends.status).toBe(200);
    expect(trends.body.data.confirmedSeries.length).toBeGreaterThanOrEqual(1);
    expect(trends.body.data.indicativeSeries).toHaveLength(0);

    // Admin analytics & CSV export
    const analytics = await request(app)
      .get('/api/v1/admin/analytics/overview')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(analytics.status).toBe(200);
    expect(analytics.body.data.totalOrders).toBe(2);
    expect(analytics.body.data.totalFarmers).toBe(1);

    const csv = await request(app)
      .get('/api/v1/admin/export/orders')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(csv.status).toBe(200);
    expect(csv.headers['content-type']).toContain('text/csv');
  });
});
