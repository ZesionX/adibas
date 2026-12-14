import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { Product } from '../src/modules/products/product.model.js';
import { Order } from '../src/modules/orders/order.model.js';
import { connectTestDB, closeTestDB, clearDB } from './helpers/db.js';
import { createUserWithToken } from './helpers/auth.js';
import { createProduct, address } from './helpers/fixtures.js';

const app = createApp();
const as = (token) => {
  const h = (req) => req.set('Authorization', `Bearer ${token}`);
  return {
    get: (p) => h(request(app).get(p)),
    post: (p, b) => h(request(app).post(p)).send(b),
    patch: (p, b) => h(request(app).patch(p)).send(b),
    del: (p) => h(request(app).delete(p)),
    put: (p, b) => h(request(app).put(p)).send(b),
  };
};

async function placeOrder(token, items) {
  for (const [product, qty] of items) {
    await as(token).put('/api/cart/items', { productId: String(product._id), qty });
  }
  const res = await as(token).post('/api/orders', { shippingAddress: address });
  expect(res.status).toBe(201);
  return res.body;
}

const newProduct = {
  name: 'Admin Created Laptop',
  category: 'laptops',
  brand: 'Dell',
  price: 4_999_900,
  stock: 7,
  images: ['https://example.com/a.jpg'],
};

describe('admin API', () => {
  let admin;
  let user;

  beforeAll(connectTestDB);
  afterAll(closeTestDB);
  beforeEach(async () => {
    await clearDB();
    admin = await createUserWithToken('admin');
    user = await createUserWithToken('user');
  });

  describe('access control', () => {
    const routes = [
      ['get', '/api/admin/stats'],
      ['get', '/api/admin/products'],
      ['post', '/api/admin/products'],
      ['patch', '/api/admin/products/507f1f77bcf86cd799439011'],
      ['del', '/api/admin/products/507f1f77bcf86cd799439011'],
      ['get', '/api/admin/orders'],
      ['patch', '/api/admin/orders/507f1f77bcf86cd799439011/status'],
    ];

    it.each(routes)('%s %s returns 403 for a normal user', async (method, path) => {
      const res = await as(user.token)[method](path, {});
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it.each(routes)('%s %s returns 401 without a token', async (method, path) => {
      const fn = method === 'del' ? 'delete' : method;
      const res = await request(app)[fn](path);
      expect(res.status).toBe(401);
    });
  });

  describe('stats', () => {
    it('reports revenue, orders by status and top products, excluding cancelled orders', async () => {
      const a = await createProduct({ price: 100_000, stock: 50 });
      const b = await createProduct({ price: 50_000, stock: 50 });
      await placeOrder(user.token, [
        [a, 3],
        [b, 1],
      ]); // 350,000
      await placeOrder(user.token, [[b, 2]]); // 100,000
      const toCancel = await placeOrder(user.token, [[b, 5]]); // cancelled: excluded
      await as(admin.token).patch(`/api/admin/orders/${toCancel._id}/status`, {
        status: 'cancelled',
      });

      const res = await as(admin.token).get('/api/admin/stats');
      expect(res.status).toBe(200);
      expect(res.body.revenue).toBe(450_000);
      expect(res.body.orderCount).toBe(3);
      expect(res.body.ordersByStatus).toEqual({
        placed: 2,
        shipped: 0,
        delivered: 0,
        cancelled: 1,
      });
      expect(res.body.topProducts.map((p) => [p.name, p.qtySold, p.revenue])).toEqual([
        [a.name, 3, 300_000],
        [b.name, 3, 150_000],
      ]);
      expect(res.body.productCount).toBe(2);
      expect(res.body.userCount).toBe(1);
    });

    it('returns zeros for an empty store', async () => {
      const res = await as(admin.token).get('/api/admin/stats');
      expect(res.body).toMatchObject({ revenue: 0, orderCount: 0, topProducts: [] });
    });
  });

  describe('products', () => {
    it('creates a product with a generated slug and nameLower', async () => {
      const res = await as(admin.token).post('/api/admin/products', newProduct);
      expect(res.status).toBe(201);
      expect(res.body.slug).toMatch(/^admin-created-laptop-[a-f0-9]{6}$/);
      expect(res.body.nameLower).toBe('admin created laptop');
      expect(res.body.rating).toBe(0);
      // Visible in the storefront.
      const pub = await request(app).get(`/api/products/${res.body.slug}`);
      expect(pub.status).toBe(200);
    });

    it.each([
      [{ ...newProduct, brand: 'Nike' }, 'brand not in category'],
      [{ ...newProduct, price: 49999.5 }, 'fractional paise'],
      [{ ...newProduct, stock: -1 }, 'negative stock'],
      [{ ...newProduct, category: 'cars' }, 'unknown category'],
      [{ ...newProduct, images: ['not a url'] }, 'bad image url'],
      [{ ...newProduct, slug: 'my-slug' }, 'slug is not client-settable'],
      [{ name: 'x' }, 'missing fields'],
    ])('rejects %j with 400 (%s)', async (body) => {
      const res = await as(admin.token).post('/api/admin/products', body);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('lists newest first with prefix name search and pagination', async () => {
      await createProduct({ name: 'Alpha One' });
      await createProduct({ name: 'Beta Two' });
      await createProduct({ name: 'Alpha Three' });
      const all = await as(admin.token).get('/api/admin/products?pageSize=2');
      expect(all.body.total).toBe(3);
      expect(all.body.items.map((p) => p.name)).toEqual(['Alpha Three', 'Beta Two']);
      const search = await as(admin.token).get('/api/admin/products?q=ALPHA');
      expect(search.body.items.map((p) => p.name).sort()).toEqual(['Alpha One', 'Alpha Three']);
      expect(search.body.total).toBe(2);
      const regexy = await as(admin.token).get('/api/admin/products?q=.*');
      expect(regexy.body.items).toEqual([]);
    });

    it('updates fields, keeps the slug, refreshes nameLower', async () => {
      const p = await createProduct({ name: 'Old Name', stock: 3 });
      const res = await as(admin.token).patch(`/api/admin/products/${p._id}`, {
        name: 'New Name',
        stock: 9,
        price: 123_400,
      });
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        name: 'New Name',
        nameLower: 'new name',
        stock: 9,
        price: 123_400,
        slug: p.slug,
      });
    });

    it('rejects a brand that does not match the stored category', async () => {
      const p = await createProduct({ category: 'laptops', brand: 'Dell' });
      const res = await as(admin.token).patch(`/api/admin/products/${p._id}`, { brand: 'Nike' });
      expect(res.status).toBe(400);
      const empty = await as(admin.token).patch(`/api/admin/products/${p._id}`, {});
      expect(empty.status).toBe(400);
    });

    it('returns 404 for updating or deleting an unknown product', async () => {
      const id = '507f1f77bcf86cd799439011';
      expect((await as(admin.token).patch(`/api/admin/products/${id}`, { stock: 1 })).status).toBe(
        404,
      );
      expect((await as(admin.token).del(`/api/admin/products/${id}`)).status).toBe(404);
    });

    it('hard-deletes a product; existing orders keep their snapshot', async () => {
      const p = await createProduct({ stock: 5 });
      const order = await placeOrder(user.token, [[p, 1]]);
      const res = await as(admin.token).del(`/api/admin/products/${p._id}`);
      expect(res.status).toBe(204);
      expect(await Product.exists({ _id: p._id })).toBeNull();
      const detail = await as(user.token).get(`/api/orders/${order._id}`);
      expect(detail.body.items[0].name).toBe(p.name);
    });
  });

  describe('orders', () => {
    it('lists orders with customer info, filterable by status', async () => {
      const p = await createProduct({ stock: 20 });
      const o1 = await placeOrder(user.token, [[p, 1]]);
      await placeOrder(user.token, [[p, 1]]);
      await as(admin.token).patch(`/api/admin/orders/${o1._id}/status`, { status: 'shipped' });

      const all = await as(admin.token).get('/api/admin/orders');
      expect(all.body.total).toBe(2);
      expect(all.body.items[0].customer).toMatchObject({
        name: user.user.name,
        email: user.user.email,
      });
      const shipped = await as(admin.token).get('/api/admin/orders?status=shipped');
      expect(shipped.body.items.map((o) => o._id)).toEqual([o1._id]);
      expect((await as(admin.token).get('/api/admin/orders?status=lost')).status).toBe(400);
    });

    it('moves placed -> shipped -> delivered', async () => {
      const p = await createProduct();
      const o = await placeOrder(user.token, [[p, 1]]);
      const s1 = await as(admin.token).patch(`/api/admin/orders/${o._id}/status`, {
        status: 'shipped',
      });
      expect(s1.body.status).toBe('shipped');
      const s2 = await as(admin.token).patch(`/api/admin/orders/${o._id}/status`, {
        status: 'delivered',
      });
      expect(s2.body.status).toBe('delivered');
    });

    it.each([
      [[], 'delivered', 'placed -> delivered skips a step'],
      [['shipped'], 'cancelled', 'shipped -> cancelled'],
      [['shipped'], 'placed', 'backwards'],
      [['shipped', 'delivered'], 'shipped', 'delivered is final'],
      [['cancelled'], 'shipped', 'cancelled is final'],
      [[], 'placed', 'no-op'],
    ])('returns 409 INVALID_STATUS_CHANGE after %j -> %s (%s)', async (path, target) => {
      const p = await createProduct();
      const o = await placeOrder(user.token, [[p, 1]]);
      for (const step of path) {
        await as(admin.token).patch(`/api/admin/orders/${o._id}/status`, { status: step });
      }
      const res = await as(admin.token).patch(`/api/admin/orders/${o._id}/status`, {
        status: target,
      });
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('INVALID_STATUS_CHANGE');
    });

    it('cancel restores stock for every item', async () => {
      const a = await createProduct({ stock: 10 });
      const b = await createProduct({ stock: 10 });
      const o = await placeOrder(user.token, [
        [a, 3],
        [b, 2],
      ]);
      expect((await Product.findById(a._id)).stock).toBe(7);
      const res = await as(admin.token).patch(`/api/admin/orders/${o._id}/status`, {
        status: 'cancelled',
      });
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('cancelled');
      expect((await Product.findById(a._id)).stock).toBe(10);
      expect((await Product.findById(b._id)).stock).toBe(10);
    });

    it('cancelling twice concurrently restocks only once', async () => {
      const p = await createProduct({ stock: 10 });
      const o = await placeOrder(user.token, [[p, 4]]);
      const results = await Promise.all([
        as(admin.token).patch(`/api/admin/orders/${o._id}/status`, { status: 'cancelled' }),
        as(admin.token).patch(`/api/admin/orders/${o._id}/status`, { status: 'cancelled' }),
      ]);
      expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
      expect((await Product.findById(p._id)).stock).toBe(10);
    });

    it('cancel tolerates a product deleted since the order', async () => {
      const p = await createProduct({ stock: 10 });
      const o = await placeOrder(user.token, [[p, 1]]);
      await Product.deleteOne({ _id: p._id });
      const res = await as(admin.token).patch(`/api/admin/orders/${o._id}/status`, {
        status: 'cancelled',
      });
      expect(res.status).toBe(200);
    });

    it('returns 404 for an unknown order and 400 for a bad status', async () => {
      const id = '507f1f77bcf86cd799439011';
      expect(
        (await as(admin.token).patch(`/api/admin/orders/${id}/status`, { status: 'shipped' }))
          .status,
      ).toBe(404);
      const p = await createProduct();
      const o = await placeOrder(user.token, [[p, 1]]);
      expect(
        (await as(admin.token).patch(`/api/admin/orders/${o._id}/status`, { status: 'lost' }))
          .status,
      ).toBe(400);
      expect(await Order.countDocuments({ status: 'placed' })).toBe(1);
    });
  });
});
