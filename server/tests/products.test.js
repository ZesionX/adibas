import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { Product } from '../src/modules/products/product.model.js';
import { connectTestDB, closeTestDB } from './helpers/db.js';

const app = createApp();
const R = (rupees) => rupees * 100;

// Laptops price boundaries (catalog config): 0, 40k, 60k, 90k, 150k, open.
const fixtures = [
  { name: 'Dell Alpha Laptop', brand: 'Dell', price: R(30000), rating: 4.5 },
  { name: 'Dell Beta Laptop', brand: 'Dell', price: R(50000), rating: 3.5 },
  { name: 'Dell Gamma Laptop', brand: 'Dell', price: R(70000), rating: 4.2 },
  { name: 'HP Delta Laptop', brand: 'HP', price: R(45000), rating: 4.0 },
  { name: 'HP Epsilon Laptop', brand: 'HP', price: R(100000), rating: 2.5 },
  { name: 'Lenovo Zeta Laptop', brand: 'Lenovo', price: R(65000), rating: 4.8 },
].map((p) => ({ ...p, category: 'laptops' }));

const get = (query) => request(app).get('/api/products').query(query);
const brandCounts = (res) =>
  Object.fromEntries(res.body.facets.brands.map((b) => [b.value, b.count]));

describe('catalog API', () => {
  beforeAll(async () => {
    await connectTestDB();
    for (const [i, f] of fixtures.entries()) {
      await Product.create({ ...f, slug: `laptop-${i}`, stock: 5 });
    }
    await Product.create({
      name: 'Samsung Phone',
      slug: 'samsung-phone',
      category: 'smartphones',
      brand: 'Samsung',
      price: R(20000),
      rating: 4.9,
      stock: 5,
    });
  });
  afterAll(closeTestDB);

  describe('GET /api/products', () => {
    it('lists a category sorted by rating by default, with facets', async () => {
      const res = await get({ category: 'laptops' });
      expect(res.status).toBe(200);
      expect(res.body.total).toBe(6);
      expect(res.body.page).toBe(1);
      expect(res.body.pageSize).toBe(24);
      expect(res.body.items.map((p) => p.rating)).toEqual([4.8, 4.5, 4.2, 4.0, 3.5, 2.5]);
      expect(Object.keys(res.body.items[0]).sort()).toEqual(
        ['_id', 'brand', 'images', 'name', 'price', 'rating', 'slug', 'stock'].sort(),
      );
      expect(brandCounts(res)).toEqual({ Dell: 3, HP: 2, Lenovo: 1 });
      expect(res.body.facets.ratings).toEqual([
        { min: 4, count: 4 },
        { min: 3, count: 5 },
      ]);
    });

    it('selecting a brand filters items but leaves other brands in facets.brands', async () => {
      const res = await get({ category: 'laptops', brand: 'Dell' });
      expect(res.body.total).toBe(3);
      expect(res.body.items.every((p) => p.brand === 'Dell')).toBe(true);
      expect(brandCounts(res)).toEqual({ Dell: 3, HP: 2, Lenovo: 1 });
    });

    it('multiple brands are ORed together', async () => {
      const res = await get({ category: 'laptops', brand: 'Dell,HP' });
      expect(res.body.total).toBe(5);
    });

    it('combines brand, price and rating filters with AND', async () => {
      let res = await get({
        category: 'laptops',
        brand: 'Dell,HP',
        minPrice: R(40000),
        maxPrice: R(80000),
      });
      expect(res.body.items.map((p) => p.name).sort()).toEqual([
        'Dell Beta Laptop',
        'Dell Gamma Laptop',
        'HP Delta Laptop',
      ]);
      res = await get({
        category: 'laptops',
        brand: 'Dell,HP',
        minPrice: R(40000),
        maxPrice: R(80000),
        minRating: 4,
      });
      expect(res.body.items.map((p) => p.name).sort()).toEqual([
        'Dell Gamma Laptop',
        'HP Delta Laptop',
      ]);
      expect(res.body.total).toBe(2);
    });

    it('the price filter does not change facets.priceBuckets, but narrows other facets', async () => {
      const without = await get({ category: 'laptops' });
      const withPrice = await get({ category: 'laptops', minPrice: R(40000), maxPrice: R(60000) });
      expect(withPrice.body.facets.priceBuckets).toEqual(without.body.facets.priceBuckets);
      expect(without.body.facets.priceBuckets).toEqual([
        { min: 0, max: R(40000), count: 1 },
        { min: R(40000), max: R(60000), count: 2 },
        { min: R(60000), max: R(90000), count: 2 },
        { min: R(90000), max: R(150000), count: 1 },
        { min: R(150000), max: null, count: 0 },
      ]);
      expect(brandCounts(withPrice)).toEqual({ Dell: 1, HP: 1 });
    });

    it('the rating filter does not change facets.ratings', async () => {
      const without = await get({ category: 'laptops' });
      const withRating = await get({ category: 'laptops', minRating: 4 });
      expect(withRating.body.facets.ratings).toEqual(without.body.facets.ratings);
      expect(withRating.body.total).toBe(4);
    });

    it('sorts by price both ways and paginates', async () => {
      const asc = await get({ category: 'laptops', sort: 'price_asc' });
      const prices = asc.body.items.map((p) => p.price);
      expect(prices).toEqual([...prices].sort((a, b) => a - b));
      const desc = await get({ category: 'laptops', sort: 'price_desc' });
      expect(desc.body.items.map((p) => p.price)).toEqual([...prices].reverse());
      const page2 = await get({ category: 'laptops', sort: 'price_asc', page: 2, pageSize: 2 });
      expect(page2.body.items.map((p) => p.price)).toEqual(prices.slice(2, 4));
      expect(page2.body.total).toBe(6);
    });

    it.each([
      [{}, 'missing category'],
      [{ category: 'spaceships' }, 'unknown category'],
      [{ category: 'laptops', brand: 'Nokia' }, 'brand not in category'],
      [{ category: 'laptops', minPrice: 500, maxPrice: 100 }, 'minPrice > maxPrice'],
      [{ category: 'laptops', minPrice: 'abc' }, 'non-numeric price'],
      [{ category: 'laptops', minPrice: 1.5 }, 'non-integer price'],
      [{ category: 'laptops', minRating: 5 }, 'minRating out of range'],
      [{ category: 'laptops', sort: 'name' }, 'sort not in allowlist'],
      [{ category: 'laptops', page: 51 }, 'page above cap'],
      [{ category: 'laptops', pageSize: 49 }, 'pageSize above cap'],
      [{ category: 'laptops', brand: Array(11).fill('Dell').join(',') }, 'more than 10 brands'],
    ])('returns 400 VALIDATION_ERROR for %j (%s)', async (query) => {
      const res = await get(query);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('?price[$gt]=0 has no effect (simple query parser + Zod strip)', async () => {
      const res = await request(app).get('/api/products?category=laptops&price[$gt]=0');
      expect(res.status).toBe(200);
      expect(res.body.total).toBe(6);
    });

    it('rejects operator injection in a validated field', async () => {
      const res = await request(app).get('/api/products?category[$ne]=x');
      expect(res.status).toBe(400);
    });
  });

  describe('GET /api/products/suggest', () => {
    it('returns name prefix matches, case-insensitively', async () => {
      const res = await request(app).get('/api/products/suggest').query({ q: 'DELL' });
      expect(res.status).toBe(200);
      expect(res.body.items.map((p) => p.name).sort()).toEqual([
        'Dell Alpha Laptop',
        'Dell Beta Laptop',
        'Dell Gamma Laptop',
      ]);
      expect(Object.keys(res.body.items[0]).sort()).toEqual(['name', 'slug']);
    });

    it('matches only prefixes, not substrings', async () => {
      const res = await request(app).get('/api/products/suggest').query({ q: 'laptop' });
      expect(res.body.items).toEqual([]);
    });

    it('treats regex metacharacters literally', async () => {
      const res = await request(app).get('/api/products/suggest').query({ q: 'd.ll' });
      expect(res.body.items).toEqual([]);
    });

    it('requires at least 2 characters', async () => {
      const res = await request(app).get('/api/products/suggest').query({ q: 'd' });
      expect(res.status).toBe(400);
    });
  });

  describe('GET /api/products/:slug', () => {
    it('returns the product', async () => {
      const res = await request(app).get('/api/products/laptop-0');
      expect(res.status).toBe(200);
      expect(res.body.name).toBe('Dell Alpha Laptop');
      expect(res.body.nameLower).toBeUndefined();
    });

    it('returns 404 for an unknown slug', async () => {
      const res = await request(app).get('/api/products/does-not-exist');
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    });

    it('returns 400 for a malformed slug', async () => {
      const res = await request(app).get('/api/products/Bad%20Slug!');
      expect(res.status).toBe(400);
    });
  });

  describe('GET /api/catalog/config', () => {
    it('returns categories with brands and price buckets', async () => {
      const res = await request(app).get('/api/catalog/config');
      expect(res.status).toBe(200);
      expect(res.body.categories).toHaveLength(12);
      const laptops = res.body.categories.find((c) => c.slug === 'laptops');
      expect(laptops.brands).toContain('Dell');
      expect(laptops.priceBoundaries[0]).toBe(0);
      expect(laptops.weight).toBeUndefined();
    });
  });
});
