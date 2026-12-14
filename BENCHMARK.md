# Catalog query benchmark

**Headline:** on 50,000 seeded products, the product compound indexes cut the p95 latency of the realistic multi-facet catalog query (Q6) from **15.8 ms to 0.77 ms, a 95% reduction**. Documents examined fell from **50,000 to 74**.

> Resume line: Built a containerized MERN e-commerce platform (JWT auth, multi-facet filtering, admin dashboard); cut filtered catalog query latency by 95% (15.8 ms to 0.77 ms) across 50k seeded products via MongoDB compound indexing.

X = (A − B) / A × 100 = (15.8 − 0.77) / 15.8 × 100 = **95.13%**, where A and B are the Q6 p95 values before and after.

Raw output: [`server/bench/results-before.json`](server/bench/results-before.json), [`server/bench/results-after.json`](server/bench/results-after.json), [`server/bench/autocannon-before.json`](server/bench/autocannon-before.json), [`server/bench/autocannon-after.json`](server/bench/autocannon-after.json).

## Environment

| | |
|---|---|
| Machine | Laptop, Intel Core 7 240H, 16 logical CPUs, 15.6 GB RAM, Windows 11 |
| Docker | Docker Desktop 29.10.1, WSL2 backend (kernel 6.18.58.1), VM limited to 16 CPUs and 7.56 GB RAM; no per-container memory limit |
| MongoDB | 8.3.18 (`mongo:8` image), single-node replica set `rs0`, WiredTiger |
| Node.js | 24.24.0 (inside the API container), Mongoose 9.13.4 |
| Dataset | 50,000 products from `scripts/seed.js` (faker seed 42) |
| Date | 2026-12-13, both runs within one minute of each other |

## Method

The procedure follows the benchmark protocol in [PLAN.md](PLAN.md):

1. Seed: `docker compose --profile tools run --rm seed`.
2. `docker compose exec api node scripts/indexes.js --drop`, which leaves only `_id_` and `slug_1` on `products`.
3. `docker compose exec api node scripts/benchmark.js --label before`.
4. `npx autocannon -c 20 -d 20` against the Q6 URL through Nginx on port 8080.
5. `docker compose exec api node scripts/indexes.js --create`, which builds the four product indexes.
6. `docker compose exec api node scripts/benchmark.js --label after`, then autocannon again.
7. `docker compose exec api node scripts/benchmark.js --report` generated the table below.

For each case the script does 10 warm-up runs and then 100 timed runs. Each run is timed with `performance.now()` around the Mongoose call. That includes the driver round trip and BSON decoding, not just server time. `explain('executionStats')` runs once per case. The script imports `buildFilter`, `SORTS` and `LIST_FIELDS` from `products.service.js`, so it times exactly the queries `GET /api/products` runs.

The cases use the category with the most products (`laptops`, 7,007 products) and its three most common brands (Lenovo, HP, Dell), read from the data. The price range is ₹40,000–₹90,000 (the 2nd–4th bucket edges for laptops). Page size is 24.

## Results (database level)

| Case | Query | p50 before (ms) | p95 before (ms) | p50 after (ms) | p95 after (ms) | p95 change | Docs examined before | Docs examined after | Keys examined after | Plan after |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| Q1 | category, sort rating_desc | 14 | 15.92 | 0.67 | 0.98 | 93.84% | 50000 | 24 | 24 | LIMIT > PROJECTION_SIMPLE > FETCH > IXSCAN(category_rating_id) |
| Q2 | category, sort price_asc | 13.56 | 15.87 | 0.59 | 0.94 | 94.08% | 50000 | 24 | 24 | LIMIT > PROJECTION_SIMPLE > FETCH > IXSCAN(category_price_id) |
| Q3 | category + price range, price_asc | 13.77 | 15.85 | 0.57 | 0.98 | 93.82% | 50000 | 24 | 24 | LIMIT > PROJECTION_SIMPLE > FETCH > IXSCAN(category_price_id) |
| Q4 | category + 1 brand, price_asc | 12.86 | 14.73 | 0.5 | 0.68 | 95.38% | 50000 | 24 | 24 | LIMIT > PROJECTION_SIMPLE > FETCH > IXSCAN(category_brand_price_id) |
| Q5 | category + 3 brands ($in), price_asc | 14.07 | 15.83 | 0.59 | 1.26 | 92.04% | 50000 | 24 | 26 | LIMIT > PROJECTION_SIMPLE > FETCH > SORT_MERGE > 3 × IXSCAN(category_brand_price_id) |
| **Q6** | **category + 3 brands + price range + minRating 4, price_asc** | **14.02** | **15.8** | **0.57** | **0.77** | **95.13%** | **50000** | **74** | **74** | LIMIT > PROJECTION_SIMPLE > FETCH > IXSCAN(category_price_id) |
| Q7 | countDocuments with the Q6 filter | 9.93 | 11.89 | 1.35 | 2 | 83.18% | 50000 | 1161 | 1161 | GROUP > FETCH > IXSCAN(category_brand_price_id) |
| Q8 | brand facet aggregation for Q6 (no brand filter) | 10.8 | 13.1 | 2.34 | 3.21 | 75.5% | 50000 | 1950 | 1967 | GROUP > FETCH > IXSCAN(category_brand_price_id) |
| Q9 | Q4 on page 40 (deep skip) | 13.83 | 15.92 | 0.68 | 0.87 | 94.54% | 50000 | 24 | 960 | LIMIT > PROJECTION_SIMPLE > FETCH > SKIP > IXSCAN(category_brand_price_id) |

### Plan stages before

Every case scanned the whole collection:

- Q1–Q6: `PROJECTION_SIMPLE > SORT > COLLSCAN` (a blocking in-memory sort)
- Q7, Q8: `GROUP > COLLSCAN`
- Q9: `PROJECTION_SIMPLE > SKIP > SORT > COLLSCAN`

After the indexes, every items query (Q1–Q6, Q9) is an `IXSCAN` that returns documents already in sort order, with no blocking `SORT` stage. Q5 merges three per-brand index scans with `SORT_MERGE`, one per `$in` value, each already sorted by price.

`executionTimeMillis` from explain (server-side, whole milliseconds) dropped from 20–25 ms to 0 ms for Q1–Q6, and to 2–3 ms for Q7–Q9.

## Results (API level)

These runs use `autocannon -c 20 -d 20` against the Q6 URL through Nginx on port 8080:

```
/api/products?category=laptops&brand=Lenovo,HP,Dell&minPrice=4000000&maxPrice=9000000&minRating=4&sort=price_asc
```

Each request runs all five catalog queries (items, count, three facets) in parallel.

| | Requests/s (avg) | Latency p50 | Latency p90 | Latency p97.5 | Latency p99 | Total requests | Errors / non-2xx |
|---|---:|---:|---:|---:|---:|---:|---:|
| Before indexes | 36.3 | 548 ms | 597 ms | 628 ms | 683 ms | 726 | 0 / 0 |
| After indexes | 517.3 | 38 ms | 48 ms | 55 ms | 61 ms | 10,346 | 0 / 0 |

Throughput rose about 14× and median latency fell about 93% under 20 concurrent connections. autocannon reports p90, p97.5 and p99 but not p95, so p95 isn't listed here. It lies between the p90 and p97.5 columns. The latencies are high in absolute terms because 20 concurrent requests each run five queries against one MongoDB node on a laptop. Before the indexes, that means five 50,000-document collection scans per request, which saturates the CPU.

## Honesty notes

- **Warm cache.** 50k products fit easily in WiredTiger's cache, so every number here is warm-cache. The "before" cost is mostly CPU spent scanning and sorting documents, not disk reads. On a dataset larger than RAM the gap would be bigger, but that wasn't measured.
- **Documents examined is the clearest evidence.** It dropped from 50,000 to 24 for the plain sorted pages and to 74 for Q6. Milliseconds depend on the machine; docs examined doesn't.
- **Q6 uses a different index than the plan predicted.** PLAN.md expected `{ category, brand, price, _id }` with rating filtered after fetch. MongoDB's planner chose `{ category, price, _id }` instead. It walks laptops in price order from ₹40,000 and filters brand and rating after FETCH, stopping once it has 24 matches (74 docs examined). Both plans avoid a blocking sort. The planner picked the one that reached 24 results first in its trial run. The headline number is the real plan's latency.
- **Cases that improved less:**
  - Q7 (count, 83%) and Q8 (brand facet, 75.5%) must visit every matching document, not one page. The rating filter isn't in any index, so each candidate still needs a FETCH: 1,161 docs for Q7, 1,950 for Q8.
  - Q9 (page 40) examines 960 index keys to return 24 documents, because `skip` still walks the skipped keys. The page cap of 50 bounds this at 1,200 keys. Cursor pagination (a stretch goal) would remove it.
- **One run, one machine.** These are results from a single run on a laptop with other software running. Repeated runs will vary by a few tenths of a millisecond. The table reports exactly what was measured, with no runs discarded.
- **The "before" state isn't index-free.** It still had `_id_` and the unique `slug_1`, which the app needs and none of the catalog queries can use.
