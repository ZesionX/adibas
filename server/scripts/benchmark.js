// Database-level benchmark of the catalog queries, with and without the
// product compound indexes. See PLAN.md, "Benchmark protocol".
//
//   node scripts/indexes.js --drop
//   node scripts/benchmark.js --label before   -> bench/results-before.json
//   node scripts/indexes.js --create
//   node scripts/benchmark.js --label after    -> bench/results-after.json
//   node scripts/benchmark.js --report         -> markdown table on stdout
//
// It imports buildFilter, SORTS and LIST_FIELDS from the real service, so it
// times exactly the queries GET /api/products runs.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { priceBoundaries } from '../src/config/catalog.config.js';
import { Product } from '../src/modules/products/product.model.js';
import { buildFilter, SORTS, LIST_FIELDS } from '../src/modules/products/products.service.js';

const WARMUP = 10;
const RUNS = 100;
const PAGE_SIZE = 24;
const BENCH_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../bench');
const resultsFile = (label) => path.join(BENCH_DIR, `results-${label}.json`);

// ---------- query cases ----------

// The category with the most products and its three most common brands, read
// from the seeded data so the cases are identical on every run.
async function pickTargets() {
  const [top] = await Product.aggregate([
    { $group: { _id: '$category', n: { $sum: 1 } } },
    { $sort: { n: -1, _id: 1 } },
    { $limit: 1 },
  ]);
  const brands = await Product.aggregate([
    { $match: { category: top._id } },
    { $group: { _id: '$brand', n: { $sum: 1 } } },
    { $sort: { n: -1, _id: 1 } },
    { $limit: 3 },
  ]);
  const b = priceBoundaries(top._id);
  return {
    category: top._id,
    categoryCount: top.n,
    brands: brands.map((x) => x._id),
    // A mid-range price band: the 2nd to 4th bucket edges of the category.
    minPrice: b[1],
    maxPrice: b[3],
  };
}

// Each case is a validated-looking query object `q` plus a kind:
//   items -> find/sort/skip/limit exactly like the service
//   count -> countDocuments
//   brandFacet -> the brand facet aggregation (brand filter omitted)
function buildCases(t) {
  const base = { category: t.category, pageSize: PAGE_SIZE, page: 1 };
  const range = { minPrice: t.minPrice, maxPrice: t.maxPrice };
  const q6 = { ...base, brand: t.brands, ...range, minRating: 4, sort: 'price_asc' };
  return [
    {
      id: 'Q1',
      desc: 'category, sort rating_desc',
      kind: 'items',
      q: { ...base, sort: 'rating_desc' },
    },
    {
      id: 'Q2',
      desc: 'category, sort price_asc',
      kind: 'items',
      q: { ...base, sort: 'price_asc' },
    },
    {
      id: 'Q3',
      desc: 'category + price range, price_asc',
      kind: 'items',
      q: { ...base, ...range, sort: 'price_asc' },
    },
    {
      id: 'Q4',
      desc: 'category + 1 brand, price_asc',
      kind: 'items',
      q: { ...base, brand: [t.brands[0]], sort: 'price_asc' },
    },
    {
      id: 'Q5',
      desc: 'category + 3 brands ($in), price_asc',
      kind: 'items',
      q: { ...base, brand: t.brands, sort: 'price_asc' },
    },
    {
      id: 'Q6',
      desc: 'category + 3 brands + price range + minRating 4, price_asc',
      kind: 'items',
      q: q6,
    },
    { id: 'Q7', desc: 'countDocuments with the Q6 filter', kind: 'count', q: q6 },
    {
      id: 'Q8',
      desc: 'brand facet aggregation for Q6 (no brand filter)',
      kind: 'brandFacet',
      q: q6,
    },
    {
      id: 'Q9',
      desc: 'Q4 on page 40 (deep skip)',
      kind: 'items',
      q: { ...base, brand: [t.brands[0]], sort: 'price_asc', page: 40 },
    },
  ];
}

// The Mongoose call for each kind — identical to products.service.js.
function itemsQuery(q) {
  return Product.find(buildFilter(q))
    .sort(SORTS[q.sort])
    .skip((q.page - 1) * q.pageSize)
    .limit(q.pageSize)
    .select(LIST_FIELDS)
    .lean();
}
const brandFacetPipeline = (q) => [
  { $match: buildFilter(q, { omit: 'brand' }) },
  { $group: { _id: '$brand', count: { $sum: 1 } } },
];
// Mongoose countDocuments runs this aggregation in the driver.
const countPipeline = (q) => [{ $match: buildFilter(q) }, { $group: { _id: 1, n: { $sum: 1 } } }];

function run(c) {
  if (c.kind === 'items') return itemsQuery(c.q).exec();
  if (c.kind === 'count') return Product.countDocuments(buildFilter(c.q)).exec();
  return Product.aggregate(brandFacetPipeline(c.q)).exec();
}

function explain(c) {
  if (c.kind === 'items') return itemsQuery(c.q).explain('executionStats');
  const pipeline = c.kind === 'count' ? countPipeline(c.q) : brandFacetPipeline(c.q);
  return Product.aggregate(pipeline).explain('executionStats');
}

// ---------- explain parsing ----------

// Finds the first object carrying executionStats (top level for finds; inside
// stages[0].$cursor for aggregations that weren't fully pushed down).
function findKey(node, key) {
  if (!node || typeof node !== 'object') return undefined;
  if (key in node) return node;
  for (const v of Object.values(node)) {
    const hit = findKey(v, key);
    if (hit) return hit;
  }
  return undefined;
}

// Walks the winning plan tree and lists stage names, outermost first.
function planStages(plan, out = []) {
  if (!plan || typeof plan !== 'object') return out;
  if (plan.queryPlan) return planStages(plan.queryPlan, out); // SBE wrapper
  if (plan.stage) {
    out.push(plan.indexName ? `${plan.stage}(${plan.indexName})` : plan.stage);
  }
  if (plan.inputStage) planStages(plan.inputStage, out);
  for (const s of plan.inputStages ?? []) planStages(s, out);
  return out;
}

function summarizeExplain(raw) {
  const planner = findKey(raw, 'winningPlan')?.winningPlan;
  const stats = findKey(raw, 'executionStats')?.executionStats ?? {};
  const stages = planStages(planner);
  return {
    stages,
    keysExamined: stats.totalKeysExamined,
    totalDocsExamined: stats.totalDocsExamined,
    nReturned: stats.nReturned,
    executionTimeMillis: stats.executionTimeMillis,
  };
}

// ---------- timing ----------

function percentile(sorted, p) {
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)];
}

const round = (n) => Math.round(n * 100) / 100;

async function measure(c) {
  for (let i = 0; i < WARMUP; i++) await run(c);
  const times = [];
  for (let i = 0; i < RUNS; i++) {
    const t0 = performance.now();
    await run(c);
    times.push(performance.now() - t0);
  }
  times.sort((a, b) => a - b);
  return {
    runs: RUNS,
    p50: round(percentile(times, 50)),
    p95: round(percentile(times, 95)),
    p99: round(percentile(times, 99)),
    min: round(times[0]),
    max: round(times[times.length - 1]),
    mean: round(times.reduce((a, b) => a + b, 0) / times.length),
  };
}

// ---------- commands ----------

async function bench(label) {
  await connectDB(env.MONGO_URI);
  try {
    const admin = mongoose.connection.db.admin();
    const { version } = await admin.buildInfo();
    const indexes = (await Product.collection.indexes()).map((i) => i.name);
    const total = await Product.estimatedDocumentCount();
    const targets = await pickTargets();
    const cases = buildCases(targets);

    console.log(`label=${label} products=${total} mongo=${version} indexes=${indexes.join(',')}`);
    console.log(`targets: ${JSON.stringify(targets)}`);

    const results = [];
    for (const c of cases) {
      const timing = await measure(c);
      const plan = summarizeExplain(await explain(c));
      results.push({ id: c.id, desc: c.desc, kind: c.kind, query: c.q, timing, plan });
      console.log(
        `${c.id}  p50=${timing.p50}ms  p95=${timing.p95}ms  docs=${plan.totalDocsExamined}  keys=${plan.keysExamined}  plan=${plan.stages.join(' > ')}`,
      );
    }

    const out = {
      label,
      createdAt: new Date().toISOString(),
      environment: {
        node: process.version,
        mongo: version,
        platform: `${os.type()} ${os.release()} ${os.arch()}`,
        cpu: os.cpus()[0]?.model,
        cpuCount: os.cpus().length,
        totalMemGB: round(os.totalmem() / 1024 ** 3),
      },
      products: total,
      indexes,
      targets,
      warmupRuns: WARMUP,
      timedRuns: RUNS,
      results,
    };
    fs.mkdirSync(BENCH_DIR, { recursive: true });
    fs.writeFileSync(resultsFile(label), JSON.stringify(out, null, 2));
    console.log(`wrote ${resultsFile(label)}`);
  } finally {
    await disconnectDB();
  }
}

function report() {
  const before = JSON.parse(fs.readFileSync(resultsFile('before'), 'utf8'));
  const after = JSON.parse(fs.readFileSync(resultsFile('after'), 'utf8'));
  const pct = (a, b) => round(((a - b) / a) * 100);
  const lines = [];

  lines.push(
    '| Case | Query | p50 before (ms) | p95 before (ms) | p50 after (ms) | p95 after (ms) | p95 change | Docs examined before | Docs examined after | Keys examined after | Plan after |',
    '|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|',
  );
  for (const b of before.results) {
    const a = after.results.find((r) => r.id === b.id);
    lines.push(
      `| ${b.id} | ${b.desc} | ${b.timing.p50} | ${b.timing.p95} | ${a.timing.p50} | ${a.timing.p95} | ${pct(b.timing.p95, a.timing.p95)}% | ${b.plan.totalDocsExamined} | ${a.plan.totalDocsExamined} | ${a.plan.keysExamined} | ${a.plan.stages.join(' > ')} |`,
    );
  }

  const q6b = before.results.find((r) => r.id === 'Q6').timing.p95;
  const q6a = after.results.find((r) => r.id === 'Q6').timing.p95;
  const x = pct(q6b, q6a);
  lines.push(
    '',
    `Plans before: ${before.results.map((r) => `${r.id}=${r.plan.stages.join(' > ')}`).join('; ')}`,
    '',
    `Headline (Q6 p95): A = ${q6b} ms, B = ${q6a} ms, X = ${x}%`,
    '',
    `Resume line: Built a containerized MERN e-commerce platform (JWT auth, multi-facet filtering, admin dashboard); cut filtered catalog query latency by ${Math.round(x)}% (${q6b} ms to ${q6a} ms) across ${before.products / 1000}k seeded products via MongoDB compound indexing.`,
  );
  console.log(lines.join('\n'));
}

const args = process.argv.slice(2);
if (args[0] === '--report') {
  report();
} else if (args[0] === '--label' && ['before', 'after'].includes(args[1])) {
  await bench(args[1]);
} else {
  console.error('Usage: node scripts/benchmark.js --label before|after | --report');
  process.exit(1);
}
