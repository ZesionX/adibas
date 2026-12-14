import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { Product } from '../src/modules/products/product.model.js';
import { connectTestDB, closeTestDB, clearDB } from './helpers/db.js';
import { createUserWithToken } from './helpers/auth.js';
import { createProduct } from './helpers/fixtures.js';

const app = createApp();

describe('cart API', () => {
  let token;
  const auth = (req) => req.set('Authorization', `Bearer ${token}`);
  const put = (body) => auth(request(app).put('/api/cart/items')).send(body);

  beforeAll(connectTestDB);
  afterAll(closeTestDB);
  beforeEach(async () => {
    await clearDB();
    ({ token } = await createUserWithToken());
  });

  it('starts empty', async () => {
    const res = await auth(request(app).get('/api/cart'));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ items: [], subtotal: 0, itemCount: 0 });
  });

  it('adds an item, then sets its quantity (not increments)', async () => {
    const p = await createProduct({ price: 250_000 });
    let res = await put({ productId: String(p._id), qty: 2 });
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0]).toMatchObject({
      name: p.name,
      qty: 2,
      price: 250_000,
      lineTotal: 500_000,
    });
    res = await put({ productId: String(p._id), qty: 3 });
    expect(res.body.items[0].qty).toBe(3);
    expect(res.body.subtotal).toBe(750_000);
    expect(res.body.itemCount).toBe(3);
  });

  it('qty 0 removes the item', async () => {
    const p = await createProduct();
    await put({ productId: String(p._id), qty: 2 });
    const res = await put({ productId: String(p._id), qty: 0 });
    expect(res.body.items).toEqual([]);
  });

  it('reads prices live from products', async () => {
    const p = await createProduct({ price: 100_000 });
    await put({ productId: String(p._id), qty: 2 });
    await Product.updateOne({ _id: p._id }, { $set: { price: 150_000 } });
    const res = await auth(request(app).get('/api/cart'));
    expect(res.body.items[0].price).toBe(150_000);
    expect(res.body.subtotal).toBe(300_000);
  });

  it('drops products that were deleted', async () => {
    const p = await createProduct();
    await put({ productId: String(p._id), qty: 1 });
    await Product.deleteOne({ _id: p._id });
    const res = await auth(request(app).get('/api/cart'));
    expect(res.body.items).toEqual([]);
  });

  it.each([
    [{ qty: 11 }, 'qty above 10'],
    [{ qty: -1 }, 'negative qty'],
    [{ qty: 1.5 }, 'fractional qty'],
    [{ qty: '2' }, 'qty as string'],
    [{ productId: 'abc', qty: 1 }, 'bad id'],
    [{ productId: { $ne: null }, qty: 1 }, 'operator injection'],
  ])('returns 400 for %j (%s)', async (body) => {
    const p = await createProduct();
    const res = await put({ productId: String(p._id), ...body });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns 404 for a product that does not exist', async () => {
    const res = await put({ productId: '507f1f77bcf86cd799439011', qty: 1 });
    expect(res.status).toBe(404);
  });

  it('returns 409 OUT_OF_STOCK when asking for more than the stock', async () => {
    const p = await createProduct({ stock: 2 });
    const res = await put({ productId: String(p._id), qty: 3 });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('OUT_OF_STOCK');
  });

  it('DELETE empties the cart', async () => {
    const p = await createProduct();
    await put({ productId: String(p._id), qty: 1 });
    const res = await auth(request(app).delete('/api/cart'));
    expect(res.status).toBe(200);
    expect(res.body.items).toEqual([]);
  });

  it('requires authentication', async () => {
    expect((await request(app).get('/api/cart')).status).toBe(401);
    expect((await request(app).put('/api/cart/items').send({})).status).toBe(401);
    expect((await request(app).delete('/api/cart')).status).toBe(401);
  });
});
