import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { Product } from '../src/modules/products/product.model.js';
import { connectTestDB, clearDB, closeTestDB } from './helpers/db.js';

const valid = () => ({
  name: 'Dell Sleek Laptop XY123',
  slug: 'dell-sleek-laptop-xy123',
  category: 'laptops',
  brand: 'Dell',
  price: 5499900,
  rating: 4.3,
  stock: 12,
});

describe('Product model', () => {
  beforeAll(connectTestDB);
  afterEach(clearDB);
  afterAll(closeTestDB);

  it('sets nameLower from name on save', async () => {
    const p = await Product.create(valid());
    expect(p.nameLower).toBe('dell sleek laptop xy123');
  });

  it('updates nameLower when the name changes', async () => {
    const p = await Product.create(valid());
    p.name = 'HP Shiny Laptop AB1';
    await p.save();
    expect(p.nameLower).toBe('hp shiny laptop ab1');
  });

  it('rejects a non-integer price (money is integer paise)', async () => {
    await expect(Product.create({ ...valid(), price: 54999.5 })).rejects.toThrow(/price/);
  });

  it('rejects negative stock', async () => {
    await expect(Product.create({ ...valid(), stock: -1 })).rejects.toThrow(/stock/);
  });

  it('rejects a rating above 5', async () => {
    await expect(Product.create({ ...valid(), rating: 5.1 })).rejects.toThrow(/rating/);
  });

  it('rejects a category not in the catalog config', async () => {
    await expect(Product.create({ ...valid(), category: 'spaceships' })).rejects.toThrow(
      /category/,
    );
  });

  it('requires name, slug, brand, price and stock', async () => {
    const err = await Product.create({ category: 'laptops' }).catch((e) => e);
    expect(Object.keys(err.errors).sort()).toEqual(['brand', 'name', 'price', 'slug', 'stock']);
  });

  it('enforces a unique slug', async () => {
    await Product.create(valid());
    await expect(Product.create(valid())).rejects.toThrow(/duplicate key/);
  });

  it('declares only the unique slug index in the schema', async () => {
    const names = (await Product.collection.indexes()).map((i) => i.name).sort();
    expect(names).toEqual(['_id_', 'slug_1']);
  });
});

describe('sanitizeFilter (second layer of NoSQL-injection defense)', () => {
  beforeAll(connectTestDB);
  afterAll(closeTestDB);

  it('neutralizes an untrusted operator object in a query filter', async () => {
    await Product.create(valid());
    // Without sanitizeFilter this would match every product.
    const attempt = Product.find({ name: { $ne: 'nothing' } }).lean();
    const result = await attempt.catch((e) => e);
    if (Array.isArray(result)) expect(result).toHaveLength(0);
    else expect(result.name).toBe('CastError');
  });
});
