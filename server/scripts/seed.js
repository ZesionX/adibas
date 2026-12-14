// Seeds 50,000 reproducible products and the admin user.
// Run: docker compose --profile tools run --rm seed
//
// Reproducible: faker is seeded with 42 and every value comes from faker, so
// every run produces the same products in the same insertion order.
import { faker } from '@faker-js/faker';
import bcrypt from 'bcrypt';
import { env } from '../src/config/env.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { CATEGORIES } from '../src/config/catalog.config.js';
import { Product } from '../src/modules/products/product.model.js';
import { User } from '../src/modules/auth/user.model.js';

const TOTAL = 50_000;
const BATCH = 1_000;
const BCRYPT_COST = 12;

faker.seed(42);

// Pick an item using relative weights.
function weightedPick(items, weights) {
  const total = weights.reduce((a, b) => a + b, 0);
  let roll = faker.number.float({ min: 0, max: total });
  for (let i = 0; i < items.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return items[i];
  }
  return items[items.length - 1];
}

// Top 3 brands share ~60% of a category's products; the rest share ~40%.
function brandWeights(brands) {
  const rest = brands.length - 3;
  return brands.map((_, i) => (i < 3 ? 20 : 40 / rest));
}

// Standard normal sample (Box-Muller) driven by faker, so it stays seeded.
function normal() {
  const u = faker.number.float({ min: Number.EPSILON, max: 1 });
  const v = faker.number.float({ min: 0, max: 1 });
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function priceFor(cat) {
  const [min, max] = cat.price;
  // Squared uniform skews toward cheaper items, like a real catalog.
  const u = faker.number.float({ min: 0, max: 1 });
  const rupees = min + (max - min) * u * u;
  // Retail-style price ending in 99, in paise.
  return Math.max(min, Math.round(rupees / 100) * 100 - 1) * 100;
}

function ratingFor(cat) {
  const r = Math.min(5, Math.max(1, cat.rating + normal() * 0.6));
  return Math.round(r * 10) / 10;
}

function slugify(s) {
  return s
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function makeProduct(i, categoryWeights) {
  const cat = weightedPick(CATEGORIES, categoryWeights);
  const brand = weightedPick(cat.brands, brandWeights(cat.brands));
  const model = `${faker.string.alpha({ length: 2, casing: 'upper' })}${faker.number.int({ min: 10, max: 999 })}`;
  const name = `${brand} ${faker.commerce.productAdjective()} ${cat.noun} ${model}`;
  // The index suffix guarantees uniqueness and keeps slugs stable across runs.
  const slug = `${slugify(name)}-${i.toString(36)}`;
  const outOfStock = faker.number.int({ min: 1, max: 100 }) <= 8;

  return {
    name,
    nameLower: name.toLowerCase(), // insertMany skips the pre('save') hook
    slug,
    description: faker.commerce.productDescription(),
    category: cat.slug,
    brand,
    price: priceFor(cat),
    rating: ratingFor(cat),
    numReviews: faker.number.int({ min: 0, max: 5000 }),
    stock: outOfStock ? 0 : faker.number.int({ min: 1, max: 200 }),
    attributes: {
      color: faker.color.human(),
      ...(cat.sizes ? { size: faker.helpers.arrayElement(cat.sizes) } : {}),
    },
    images: [`https://picsum.photos/seed/${slug}/600/600`],
  };
}

async function seedProducts() {
  const categoryWeights = CATEGORIES.map((c) => c.weight);
  const products = Array.from({ length: TOTAL }, (_, i) => makeProduct(i, categoryWeights));

  await Product.deleteMany({});
  for (let i = 0; i < products.length; i += BATCH) {
    await Product.insertMany(products.slice(i, i + BATCH), { ordered: true });
  }
  const count = await Product.countDocuments();
  console.log(`${count} products`);
}

async function seedAdmin() {
  const existing = await User.findOne({ email: env.ADMIN_EMAIL.toLowerCase() });
  if (existing) {
    console.log(`admin user exists: ${existing.email}`);
    return;
  }
  const passwordHash = await bcrypt.hash(env.ADMIN_PASSWORD, BCRYPT_COST);
  await User.create({ name: 'Admin', email: env.ADMIN_EMAIL, passwordHash, role: 'admin' });
  console.log(`admin user created: ${env.ADMIN_EMAIL.toLowerCase()}`);
}

await connectDB(env.MONGO_URI);
try {
  const started = Date.now();
  await seedProducts();
  await seedAdmin();
  console.log(`seed finished in ${((Date.now() - started) / 1000).toFixed(1)}s`);
} finally {
  await disconnectDB();
}
