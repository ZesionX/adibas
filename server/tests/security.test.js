// Cross-cutting security checks and route failure cases not covered elsewhere.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { connectTestDB, closeTestDB } from './helpers/db.js';
import { registerUser, createUserWithToken } from './helpers/auth.js';
import { createProduct, address } from './helpers/fixtures.js';

const app = createApp({ authRateLimit: 1000 });

describe('security', () => {
  beforeAll(connectTestDB);
  afterAll(closeTestDB);

  it('never returns passwordHash from auth or admin endpoints', async () => {
    const { res: reg, body, accessToken } = await registerUser(app);
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: body.email, password: body.password });
    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${accessToken}`);

    const p = await createProduct();
    await request(app)
      .put('/api/cart/items')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ productId: String(p._id), qty: 1 });
    await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ shippingAddress: address });

    const admin = await createUserWithToken('admin');
    const orders = await request(app)
      .get('/api/admin/orders')
      .set('Authorization', `Bearer ${admin.token}`);
    const stats = await request(app)
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${admin.token}`);

    for (const res of [reg, login, me, orders, stats]) {
      expect(res.status).toBe(200 + (res === reg ? 1 : 0));
      expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|\$2b\$/);
    }
    expect(orders.body.items[0].customer).toEqual({
      _id: expect.any(String),
      name: body.name,
      email: body.email,
    });
  });

  it('sets helmet headers and hides x-powered-by on API responses', async () => {
    const res = await request(app).get('/api/catalog/config');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toBeTruthy();
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('rejects oversized JSON bodies', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ email: 'a@b.co', password: 'x'.repeat(200_000) }));
    expect(res.status).toBe(413);
  });

  it('uses the real client IP from X-Forwarded-For (trust proxy 1) for rate limits', async () => {
    const limited = createApp({ authRateLimit: 2 });
    const hit = (ip) =>
      request(limited).post('/api/auth/login').set('X-Forwarded-For', ip).send({});
    expect((await hit('1.1.1.1')).status).toBe(400);
    expect((await hit('1.1.1.1')).status).toBe(400);
    expect((await hit('1.1.1.1')).status).toBe(429);
    // A different client behind the same proxy has its own budget.
    expect((await hit('2.2.2.2')).status).toBe(400);
  });

  // Failure cases for routes whose other tests only cover success.
  it('GET /api/catalog/config rejects unexpected query parameters', async () => {
    const res = await request(app).get('/api/catalog/config?category[$ne]=x');
    expect(res.status).toBe(400);
  });

  it('POST /api/auth/logout rejects unexpected query parameters', async () => {
    const res = await request(app).post('/api/auth/logout?token=abc');
    expect(res.status).toBe(400);
  });
});
