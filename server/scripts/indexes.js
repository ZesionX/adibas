// Manages the product compound indexes. They are created here rather than by
// Mongoose autoIndex so the benchmark can run the same queries with and
// without them.
//
//   node scripts/indexes.js --create   build the four product indexes
//   node scripts/indexes.js --drop     remove them
//   node scripts/indexes.js --list     print every index on products
//
// Index design follows the ESR rule: Equality fields first (category, brand),
// then the Sort field, then Range fields. Price is both the sort and the range
// field, so it goes last. Each index ends with _id because every sort uses _id
// as a tiebreaker for stable pagination; without it MongoDB would have to sort
// in memory (a blocking SORT stage).
import { env } from '../src/config/env.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { Product } from '../src/modules/products/product.model.js';

const PRODUCT_INDEXES = [
  // category + brand(s), sorted by price or filtered by a price range
  { name: 'category_brand_price_id', key: { category: 1, brand: 1, price: 1, _id: 1 } },
  // category only, sorted by price or filtered by a price range
  { name: 'category_price_id', key: { category: 1, price: 1, _id: 1 } },
  // category, sorted by rating (the default sort)
  { name: 'category_rating_id', key: { category: 1, rating: -1, _id: 1 } },
  // anchored prefix search for suggestions
  { name: 'nameLower_1', key: { nameLower: 1 } },
];

async function create() {
  for (const { name, key } of PRODUCT_INDEXES) {
    const started = Date.now();
    await Product.collection.createIndex(key, { name });
    console.log(`created ${name} in ${Date.now() - started} ms`);
  }
}

async function drop() {
  const existing = new Set((await Product.collection.indexes()).map((i) => i.name));
  for (const { name } of PRODUCT_INDEXES) {
    if (existing.has(name)) {
      await Product.collection.dropIndex(name);
      console.log(`dropped ${name}`);
    } else {
      console.log(`not present: ${name}`);
    }
  }
}

async function list() {
  for (const idx of await Product.collection.indexes()) {
    console.log(`${idx.name}\t${JSON.stringify(idx.key)}${idx.unique ? '\tunique' : ''}`);
  }
}

const actions = { '--create': create, '--drop': drop, '--list': list };
const action = actions[process.argv[2]];

if (!action) {
  console.error('Usage: node scripts/indexes.js --create | --drop | --list');
  process.exit(1);
}

await connectDB(env.MONGO_URI);
try {
  await action();
} finally {
  await disconnectDB();
}
