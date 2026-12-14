import { Product } from '../../src/modules/products/product.model.js';

let n = 0;

export async function createProduct(overrides = {}) {
  n += 1;
  return Product.create({
    name: `Test Product ${n}`,
    slug: `test-product-${n}-${Date.now()}`,
    category: 'laptops',
    brand: 'Dell',
    price: 100_000, // ₹1,000
    rating: 4,
    stock: 10,
    ...overrides,
  });
}

export const address = {
  line1: '221B Baker Street',
  city: 'Bengaluru',
  state: 'Karnataka',
  pincode: '560001',
};
