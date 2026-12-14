import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { Product } from '../src/modules/products/product.model.js';
import { Order } from '../src/modules/orders/order.model.js';
import { Cart } from '../src/modules/cart/cart.model.js';
import { connectTestDB, closeTestDB, clearDB } from './helpers/db.js';
import { createUserWithToken } from './helpers/auth.js';
import { createProduct, address } from './helpers/fixtures.js';

const app = createApp();
const as = (token) => ({
  put: (body) =>
    request(app).put('/api/cart/items').set('Authorization', `Bearer ${token}`).send(body),
  order: (body = { shippingAddress: address }) =>
    request(app).post('/api/orders').set('Authorization', `Bearer ${token}`).send(body),
  get: (path) => request(app).get(path).set('Authorization', `Bearer ${token}`),
});
const stockOf = async (p) => (await Product.findById(p._id).lean()).stock;

describe('orders API', () => {
  beforeAll(connectTestDB);
  afterAll(closeTestDB);
  beforeEach(clearDB);

  describe('POST /api/orders', () => {
    it('places an order: snapshots items, decrements stock, empties the cart', async () => {
      const { user, token } = await createUserWithToken();
      const a = await createProduct({ price: 120_000, stock: 5 });
      const b = await createProduct({ price: 30_000, stock: 5 });
      await as(token).put({ productId: String(a._id), qty: 2 });
      await as(token).put({ productId: String(b._id), qty: 1 });

      const res = await as(token).order();
      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        userId: String(user._id),
        subtotal: 270_000,
        status: 'placed',
        shippingAddress: address,
      });
      expect(res.body.items).toEqual([
        { productId: String(a._id), name: a.name, price: 120_000, qty: 2 },
        { productId: String(b._id), name: b.name, price: 30_000, qty: 1 },
      ]);
      expect(await stockOf(a)).toBe(3);
      expect(await stockOf(b)).toBe(4);
      expect((await Cart.findOne({ userId: user._id }).lean()).items).toEqual([]);
    });

    it('returns 400 CART_EMPTY for an empty cart', async () => {
      const { token } = await createUserWithToken();
      const res = await as(token).order();
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('CART_EMPTY');
    });

    it('returns 409 for more than the stock and changes nothing (multi-item rollback)', async () => {
      const { user, token } = await createUserWithToken();
      const a = await createProduct({ stock: 5 });
      const b = await createProduct({ stock: 5 });
      await as(token).put({ productId: String(a._id), qty: 2 }); // fine
      await as(token).put({ productId: String(b._id), qty: 4 });
      await Product.updateOne({ _id: b._id }, { $set: { stock: 3 } }); // now short

      const res = await as(token).order();
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('OUT_OF_STOCK');
      expect(res.body.error.details.productId).toBe(String(b._id));
      // a was decremented inside the transaction before b failed: rolled back.
      expect(await stockOf(a)).toBe(5);
      expect(await stockOf(b)).toBe(3);
      expect(await Order.countDocuments()).toBe(0);
      expect((await Cart.findOne({ userId: user._id }).lean()).items).toHaveLength(2);
    });

    it('ignores any price or subtotal sent by the client', async () => {
      const { token } = await createUserWithToken();
      const p = await createProduct({ price: 500_000 });
      await as(token).put({ productId: String(p._id), qty: 2 });
      const res = await as(token).order({
        shippingAddress: address,
        subtotal: 1,
        items: [{ productId: String(p._id), price: 1, qty: 2 }],
      });
      expect(res.status).toBe(201);
      expect(res.body.subtotal).toBe(1_000_000);
      expect(res.body.items[0].price).toBe(500_000);
    });

    it.each([
      [{}, 'missing address'],
      [{ shippingAddress: { ...address, pincode: '12345' } }, '5-digit pincode'],
      [{ shippingAddress: { ...address, pincode: '012345' } }, 'pincode starting with 0'],
      [{ shippingAddress: { ...address, city: '' } }, 'empty city'],
      [{ shippingAddress: { ...address, line1: { $ne: null } } }, 'operator object'],
    ])('returns 400 for %j (%s)', async (body) => {
      const { token } = await createUserWithToken();
      const res = await as(token).order(body);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('requires authentication', async () => {
      expect((await request(app).post('/api/orders').send({})).status).toBe(401);
    });

    it('concurrency: two buyers, one unit left -> exactly one 201, one 409, final stock 0', async () => {
      const buyer1 = await createUserWithToken();
      const buyer2 = await createUserWithToken();
      const p = await createProduct({ stock: 5 });
      await as(buyer1.token).put({ productId: String(p._id), qty: 1 });
      await as(buyer2.token).put({ productId: String(p._id), qty: 1 });
      await Product.updateOne({ _id: p._id }, { $set: { stock: 1 } });

      const results = await Promise.all([as(buyer1.token).order(), as(buyer2.token).order()]);
      const statuses = results.map((r) => r.status).sort();
      expect(statuses).toEqual([201, 409]);
      expect(results.find((r) => r.status === 409).body.error.code).toBe('OUT_OF_STOCK');
      expect(await stockOf(p)).toBe(0);
      expect(await Order.countDocuments()).toBe(1);
    });
  });

  describe('GET /api/orders/mine and /api/orders/:id', () => {
    async function placeOrders(token, count) {
      const p = await createProduct({ stock: 100 });
      const ids = [];
      for (let i = 0; i < count; i++) {
        await as(token).put({ productId: String(p._id), qty: 1 });
        ids.push((await as(token).order()).body._id);
      }
      return ids;
    }

    it('lists my orders newest first, paginated, and only mine', async () => {
      const me = await createUserWithToken();
      const other = await createUserWithToken();
      const ids = await placeOrders(me.token, 3);
      await placeOrders(other.token, 1);

      const res = await as(me.token).get('/api/orders/mine?pageSize=2');
      expect(res.status).toBe(200);
      expect(res.body.total).toBe(3);
      expect(res.body.items.map((o) => o._id)).toEqual([ids[2], ids[1]]);
      const page2 = await as(me.token).get('/api/orders/mine?pageSize=2&page=2');
      expect(page2.body.items.map((o) => o._id)).toEqual([ids[0]]);
    });

    it('returns 400 for invalid pagination', async () => {
      const { token } = await createUserWithToken();
      expect((await as(token).get('/api/orders/mine?pageSize=0')).status).toBe(400);
    });

    it('order detail: owner 200, another user 403, admin 200', async () => {
      const owner = await createUserWithToken();
      const stranger = await createUserWithToken();
      const admin = await createUserWithToken('admin');
      const [id] = await placeOrders(owner.token, 1);

      expect((await as(owner.token).get(`/api/orders/${id}`)).status).toBe(200);
      const forbidden = await as(stranger.token).get(`/api/orders/${id}`);
      expect(forbidden.status).toBe(403);
      expect(forbidden.body.error.code).toBe('FORBIDDEN');
      expect((await as(admin.token).get(`/api/orders/${id}`)).status).toBe(200);
    });

    it('order detail: 404 for unknown id, 400 for malformed id', async () => {
      const { token } = await createUserWithToken();
      expect((await as(token).get('/api/orders/507f1f77bcf86cd799439011')).status).toBe(404);
      expect((await as(token).get('/api/orders/not-an-id')).status).toBe(400);
    });
  });
});
