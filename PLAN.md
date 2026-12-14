# MERN e-commerce build plan

Dec 13, 2026 · @Tanveer Ul Mustafa

## How to use this doc

This is the build spec for a containerized MERN e-commerce platform, written so Claude Code can build it milestone by milestone, M0 to M8, in order. Save it as `PLAN.md` at the repository root. Then add one line to `CLAUDE.md`: "Read PLAN.md before every task and follow its working rules."

**Project goal.** Back this resume line with working code and measured numbers: *Built a containerized MERN e-commerce platform (JWT auth, multi-facet filtering, admin dashboard); cut filtered catalog query latency by X% (A ms to B ms) across 50k seeded products via MongoDB compound indexing.* X, A and B must come from the benchmark output in M2. Never invent them.

### Working rules for Claude Code

1. Build one milestone at a time. Start the next milestone only when every acceptance check in the current one passes.
2. At the start of a milestone, turn its tasks into a todo list. At the end, run its acceptance checks and report each result.
3. Commit at the end of each milestone with the message `M<n>: <milestone title>`.
4. Use only the libraries and patterns this doc lists. No microservices, Kubernetes, GraphQL, Redis, TypeScript or state libraries beyond those named. If something else seems necessary, stop and ask.
5. Never create the product compound indexes before the M2 baseline benchmark has run. The "before" numbers depend on it.
6. Keep secrets in `.env`. Commit only `.env.example`.
7. If a decision in this doc turns out to be wrong while building, stop and explain the problem. Don't silently change the design.
8. Each design decision in the Key design decisions section exists to answer a likely interview question. Keep the code for those parts simple and well commented so the owner can explain it.

## Architecture and tech stack

The system is a single Express API, a React single-page app and one MongoDB node, run together by Docker Compose. It's a deliberate monolith: one deployable API keeps the project buildable by one person and explainable in an interview.

&#91;embedded content: deployment architecture · 4 services in Docker Compose\]

Every request enters through Nginx on port 8080. Static files are served directly, `/api` calls go to Express, and Express is the only service that talks to MongoDB. The seed job runs on demand and exits.

### Services in `docker-compose.yml`

- **client**: Nginx serves the built React app on port 8080 and proxies `/api/*` to the API. The browser sees one origin, so no CORS in production and the refresh cookie can be `SameSite=Strict`.
- **api**: Node.js + Express 5 on port 4000, stateless. Reads JWT access tokens and talks to MongoDB through Mongoose.
- **mongo**: MongoDB 8 running as a single-node replica set named `rs0`, so multi-document transactions work. Data lives in the named volume `mongo-data`.
- **seed**: a one-off job under the Compose profile `tools`. It loads 50k products and creates the admin user. Run it with `docker compose --profile tools run --rm seed`.

### Tech stack

| Layer | Choice | Notes |
| --- | --- | --- |
| Language | JavaScript (ES modules) on both sides | TypeScript is out of scope for v1. |
| Frontend | React, Vite, React Router, TanStack Query, Tailwind CSS | TanStack Query caches catalog results per URL. |
| Forms and validation | React Hook Form + Zod | Zod schemas also validate on the server. |
| HTTP client | axios with an interceptor | The interceptor refreshes the access token on a 401 and retries once. |
| Runtime | Node.js 24 LTS | Use the same major version in every Dockerfile and in CI. |
| API | Express 5 | Async errors reach the error handler without wrappers. `req.query` is read-only. |
| ODM | Mongoose | `sanitizeFilter` turned on globally. |
| Auth | jsonwebtoken, bcrypt (cost 12), cookie-parser | Access token in memory, refresh token in an httpOnly cookie. |
| Security | helmet, express-rate-limit | `express-mongo-sanitize` is not used (it breaks on Express 5). |
| Logging | pino-http | JSON logs, request id per request. |
| Database | MongoDB 8, single-node replica set | Needed for transactions on order placement. |
| Seed data | @faker-js/faker with seed 42 | Same 50k products on every run. |
| Benchmarking | `explain("executionStats")` script + autocannon | Database-level and API-level numbers. |
| Tests | Vitest, Supertest, mongodb-memory-server (`MongoMemoryReplSet`) | The replica-set mode lets tests run transactions. |
| Lint and format | ESLint + Prettier | Run in CI. |
| Containers | Docker multi-stage builds, Docker Compose | `docker compose up --build` runs everything. |
| CI | GitHub Actions | Lint, test, build both images. |

Pin exact dependency versions in `package.json` during M0 (use the latest stable release of each).

## Repository structure and conventions

One repository holds both apps, organized by feature. Each backend feature has the same five files, so every module reads the same way.

```text
mern-shop/
  PLAN.md
  CLAUDE.md
  BENCHMARK.md
  README.md
  docker-compose.yml
  .env.example
  .github/workflows/ci.yml
  client/
    Dockerfile            # multi-stage: node build -> nginx:alpine
    nginx.conf            # serves dist/, proxies /api to api:4000
    src/
      api/                # axios instance + interceptor, endpoint functions
      components/         # shared UI
      features/
        auth/  catalog/  cart/  orders/  admin/
      routes/             # router, ProtectedRoute, AdminRoute
      main.jsx
  server/
    Dockerfile            # node alpine, npm ci --omit=dev, non-root user
    src/
      app.js              # builds the Express app (no listen) for tests
      server.js           # connects to DB, calls listen
      config/  env.js (Zod-validated env), db.js, catalog.config.js
      middleware/  protect.js  requireRole.js  validate.js  rateLimits.js  errorHandler.js
      modules/
        auth/      auth.routes.js  auth.controller.js  auth.service.js  auth.schemas.js  user.model.js  session.model.js
        products/  products.routes.js  products.controller.js  products.service.js  products.schemas.js  product.model.js  filter-builder.js
        cart/      ...
        orders/    ...
        admin/     ...
      utils/  AppError.js  escapeRegex.js
    scripts/
      seed.js             # 50k products + admin user
      indexes.js          # --create | --drop the product compound indexes
      benchmark.js        # --label before|after, --report
    tests/
```

### Conventions

- **Layers.** Route → `validate(schema)` → controller (HTTP in and out only) → service (business logic and database calls) → model. Controllers never call models directly.
- **Validation.** Every route validates `body`, `query` and `params` with a Zod schema in `<feature>.schemas.js`. Handlers read only the parsed result (`req.valid`), never raw `req.body` or `req.query`.
- **Errors.** Services throw `new AppError(status, code, message, details?)`. The error handler returns `{ "error": { "code", "message", "details" } }`. Unknown errors return 500 with code `INTERNAL` and no stack trace in production.
- **Money.** Store prices as integers in paise (₹1 = 100 paise). Never use floats for money. The client formats for display.
- **Environment.** `config/env.js` parses `process.env` with Zod at startup and exits on a missing or invalid value.
- **Proxy.** Set `app.set('trust proxy', 1)` because Nginx sits in front. Rate limiting then sees the real client IP.
- **Tests.** `app.js` exports the app without calling `listen`, so Supertest can use it with an in-memory replica set.

## Data model and indexes

There are five collections. Product compound indexes are created by `scripts/indexes.js`, not by Mongoose `autoIndex`, so the benchmark can measure the same queries with and without them.

### Collections

| Collection | Fields | Notes |
| --- | --- | --- |
| `users` | `name`, `email` (lowercase), `passwordHash`, `role` (`user` \| `admin`), timestamps | `passwordHash` has `select: false`. |
| `sessions` | `userId`, `tokenHash`, `familyId`, `expiresAt`, `usedAt`, `userAgent`, timestamps | One document per refresh token. `usedAt` is set when the token is rotated. |
| `products` | `name`, `nameLower`, `slug`, `description`, `category`, `brand`, `price` (int, paise), `rating` (0–5, one decimal), `numReviews`, `stock` (int ≥ 0), `attributes` `{ color, size }`, `images` \[URL\], timestamps | `nameLower` is set in a `pre('save')` hook and in the seed. Admin delete is a hard delete; orders keep their own snapshot. |
| `carts` | `userId`, `items` \[`{ productId, qty }`\], timestamps | Prices are never stored in the cart; they are read live from `products`. |
| `orders` | `userId`, `items` \[`{ productId, name, price, qty }`\], `subtotal` (paise), `shippingAddress` `{ line1, city, state, pincode }`, `status` (`placed` \| `shipped` \| `delivered` \| `cancelled`), timestamps | `items` is a snapshot taken inside the order transaction. |

### Indexes

| Collection | Index | Serves | Created by |
| --- | --- | --- | --- |
| `products` | `{ category: 1, brand: 1, price: 1, _id: 1 }` | Category + brand(s), price sort or range | `indexes.js` |
| `products` | `{ category: 1, price: 1, _id: 1 }` | Category only, price sort or range | `indexes.js` |
| `products` | `{ category: 1, rating: -1, _id: 1 }` | Category, sort by rating (the default sort) | `indexes.js` |
| `products` | `{ nameLower: 1 }` | Prefix search suggestions | `indexes.js` |
| `products` | `{ slug: 1 }` unique | Product detail page | Mongoose schema |
| `users` | `{ email: 1 }` unique | Login, registration | Mongoose schema |
| `sessions` | `{ tokenHash: 1 }` unique | Refresh lookup | Mongoose schema |
| `sessions` | `{ userId: 1 }` | Revoke all sessions for a user | Mongoose schema |
| `sessions` | `{ expiresAt: 1 }` TTL, `expireAfterSeconds: 0` | Automatic cleanup of expired sessions | Mongoose schema |
| `carts` | `{ userId: 1 }` unique | One cart per user | Mongoose schema |
| `orders` | `{ userId: 1, createdAt: -1 }` | My orders, newest first | Mongoose schema |
| `orders` | `{ status: 1, createdAt: -1 }` | Admin order list filtered by status | Mongoose schema |

The product indexes follow the ESR rule: Equality fields first, then the Sort field, then Range fields. Price is both the sort and the range field, so it goes last. Each index ends with \_id because every sort uses \_id as a tiebreaker for stable pagination; without it, MongoDB would sort in memory. Every extra index slows writes, so add a new product index only if the benchmark shows a query shape that needs it.

### Catalog config

`server/src/config/catalog.config.js` holds the categories, the brands per category and the price-bucket boundaries (in paise) per category. The seed, the facet query and the client filter sidebar all read from it. Use about 12 categories with 6–10 brands each.

## API contract

All routes live under `/api`. Protected routes need `Authorization: Bearer <accessToken>`. The refresh token travels only in the cookie `rt` (httpOnly, `SameSite=Strict`, `Secure` in production, `path=/api/auth`).

### Endpoints

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/api/health` | Public | `{ status, db }` for the Compose healthcheck |
| POST | `/api/auth/register` | Public, rate-limited | Create user; returns `{ user, accessToken }` and sets `rt` |
| POST | `/api/auth/login` | Public, rate-limited | Returns `{ user, accessToken }` and sets `rt` |
| POST | `/api/auth/refresh` | `rt` cookie | Rotates the refresh token; returns `{ accessToken }` |
| POST | `/api/auth/logout` | `rt` cookie | Deletes the session, clears `rt`; returns 204 |
| GET | `/api/auth/me` | User | Current user |
| GET | `/api/catalog/config` | Public | Categories, brands, price buckets for the UI |
| GET | `/api/products` | Public | Filtered, sorted, paginated list with facet counts |
| GET | `/api/products/suggest?q=` | Public | Up to 8 `{ name, slug }` by name prefix |
| GET | `/api/products/:slug` | Public | Product detail |
| GET | `/api/cart` | User | Cart with live prices and line totals |
| PUT | `/api/cart/items` | User | `{ productId, qty }`; sets quantity, 0 removes |
| DELETE | `/api/cart` | User | Empty the cart |
| POST | `/api/orders` | User | Place an order from the server-side cart; body `{ shippingAddress }` |
| GET | `/api/orders/mine` | User | My orders, newest first, paginated |
| GET | `/api/orders/:id` | Owner or admin | Order detail |
| GET | `/api/admin/stats` | Admin | Revenue, order count, orders by status, top 5 products |
| GET, POST | `/api/admin/products` | Admin | List (paginated, name search) and create |
| PATCH, DELETE | `/api/admin/products/:id` | Admin | Update and delete |
| GET | `/api/admin/orders?status=&page=` | Admin | Order list |
| PATCH | `/api/admin/orders/:id/status` | Admin | Move status forward: `placed` → `shipped` → `delivered`, or `placed` → `cancelled` (cancel restocks items in a transaction) |

### `GET /api/products` query parameters

| Param | Type | Rule |
| --- | --- | --- |
| `category` | string | Required. Must exist in the catalog config. |
| `brand` | comma-separated strings | Optional. Up to 10 values, each in the category's brand list. |
| `minPrice`, `maxPrice` | integer (paise) | Optional. `minPrice ≤ maxPrice`. |
| `minRating` | integer 1–4 | Optional. |
| `sort` | `rating_desc` \| `price_asc` \| `price_desc` | Default `rating_desc`. Mapped through an allowlist to a Mongo sort object. |
| `page` | integer 1–50 | Default 1. Capped at 50 to avoid deep `skip`. |
| `pageSize` | integer 1–48 | Default 24. |

Response:

```json
{
  "items": [{ "_id": "...", "name": "...", "slug": "...", "brand": "Dell", "price": 5499900, "rating": 4.3, "stock": 12, "images": ["..."] }],
  "page": 1, "pageSize": 24, "total": 412,
  "facets": {
    "brands": [{ "value": "Dell", "count": 124 }, { "value": "HP", "count": 98 }],
    "priceBuckets": [{ "min": 0, "max": 3000000, "count": 51 }],
    "ratings": [{ "min": 4, "count": 230 }, { "min": 3, "count": 377 }]
  }
}
```

### Error codes

| Status | Code | When |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR`, `CART_EMPTY` | Bad input, ordering an empty cart |
| 401 | `UNAUTHENTICATED`, `TOKEN_EXPIRED` | Missing or invalid token; the client refreshes on `TOKEN_EXPIRED` |
| 403 | `FORBIDDEN` | Wrong role or not the owner |
| 404 | `NOT_FOUND` | Unknown resource |
| 409 | `EMAIL_TAKEN`, `OUT_OF_STOCK`, `INVALID_STATUS_CHANGE` | Conflicts |
| 429 | `RATE_LIMITED` | Rate limit hit |

## Key design decisions

Five decisions shape the code. Each one closes a gap an interviewer is likely to probe, so build them exactly as written.

### 1. Catalog: parallel queries with disjunctive facets, no `$facet`

`GET /api/products` runs four or five queries in parallel with `Promise.all`. Don't use a single `$facet` aggregation: nothing limits the documents flowing into `$facet`, its output must fit in one 16 MB document, and a pre-`$facet` `$match` on every filter would wipe out other brands from the brand counts.

Each facet count applies every active filter **except its own** (disjunctive faceting). So when a user picks Dell, the sidebar still shows HP and Lenovo with their counts.

```js
// filter-builder.js
export function buildFilter(q, { omit } = {}) {
  const f = { category: q.category };
  if (q.brand?.length && omit !== 'brand') f.brand = { $in: q.brand };
  if (omit !== 'price' && (q.minPrice != null || q.maxPrice != null)) {
    f.price = {};
    if (q.minPrice != null) f.price.$gte = q.minPrice;
    if (q.maxPrice != null) f.price.$lte = q.maxPrice;
  }
  if (q.minRating != null && omit !== 'rating') f.rating = { $gte: q.minRating };
  return f;
}

// products.service.js
const SORTS = { rating_desc: { rating: -1, _id: 1 }, price_asc: { price: 1, _id: 1 }, price_desc: { price: -1, _id: 1 } };
const all = buildFilter(q);
const [items, total, brands, priceBuckets, ratings] = await Promise.all([
  Product.find(all).sort(SORTS[q.sort]).skip((q.page - 1) * q.pageSize).limit(q.pageSize).select(LIST_FIELDS).lean(),
  Product.countDocuments(all),
  Product.aggregate([{ $match: buildFilter(q, { omit: 'brand' }) }, { $group: { _id: '$brand', count: { $sum: 1 } } }]),
  Product.aggregate([{ $match: buildFilter(q, { omit: 'price' }) }, { $bucket: { groupBy: '$price', boundaries: catalog.priceBoundaries(q.category), default: 'other' } }]),
  Product.aggregate([{ $match: buildFilter(q, { omit: 'rating' }) }, { $group: { _id: null, r4: { $sum: { $cond: [{ $gte: ['$rating', 4] }, 1, 0] } }, r3: { $sum: { $cond: [{ $gte: ['$rating', 3] }, 1, 0] } } } }]),
]);
```

The `_id` tiebreaker in each sort keeps pagination stable when prices or ratings repeat. The items query is a plain indexed `find → sort → skip → limit`, which is what the benchmark measures.

### 2. Auth: short-lived access tokens, stored and rotated refresh tokens

- **Access token.** JWT signed with `JWT_ACCESS_SECRET`, 15-minute expiry, payload `{ sub: userId, role }`. The client keeps it in memory only, never in `localStorage`.
- **Refresh token.** 48 random bytes from `crypto.randomBytes`, sent as the `rt` cookie, valid 7 days. The database stores only its SHA-256 hash in `sessions`. SHA-256 is enough because the token is long and random; bcrypt would add cost for nothing.
- **Login.** Create a session with a new `familyId`.
- **Refresh.** Hash the cookie value and find the session. If none exists or it has expired, return 401. If `usedAt` is already set, the token was reused, which signals theft: delete every session for that user and return 401. Otherwise set `usedAt`, create a new session in the same family, set the new cookie and return a new access token.
- **Logout.** Delete the session for the presented token and clear the cookie.
- **Expiry.** The TTL index on `expiresAt` removes expired sessions automatically.
- **Known trade-off.** An access token stays valid for up to 15 minutes after logout. That's the accepted cost of stateless access tokens; say so in the README.
- **Roles.** `protect` verifies the access token; `requireRole('admin')` checks the role. React's `AdminRoute` is only for UX. The server enforces every permission.

### 3. Orders: atomic stock updates inside a transaction

Placing an order reads the server-side cart, decrements stock with a conditional atomic update per item, snapshots names and prices from the database, and clears the cart, all in one transaction. The client never sends prices.

```js
const session = await mongoose.startSession();
let order;
try {
  await session.withTransaction(async () => {
    const cart = await Cart.findOne({ userId }).session(session);
    if (!cart?.items.length) throw new AppError(400, 'CART_EMPTY', 'Cart is empty');
    const lines = [];
    for (const { productId, qty } of cart.items) {
      const p = await Product.findOneAndUpdate(
        { _id: productId, stock: { $gte: qty } },
        { $inc: { stock: -qty } },
        { new: true, session, projection: { name: 1, price: 1 } },
      );
      if (!p) throw new AppError(409, 'OUT_OF_STOCK', 'Item out of stock', { productId });
      lines.push({ productId, name: p.name, price: p.price, qty });
    }
    const subtotal = lines.reduce((sum, l) => sum + l.price * l.qty, 0);
    [order] = await Order.create([{ userId, items: lines, subtotal, shippingAddress, status: 'placed' }], { session });
    await Cart.updateOne({ userId }, { $set: { items: [] } }, { session });
  });
} finally {
  await session.endSession();
}
```

`withTransaction` may retry the callback on transient errors, so the callback must have no side effects outside the database.

**Replica set in Compose.** Start `mongo` with `--replSet rs0 --bind_ip_all`. Its healthcheck initiates the set on first run: `mongosh --quiet --eval "try { rs.status().ok } catch (e) { rs.initiate({ _id: 'rs0', members: [{ _id: 0, host: 'mongo:27017' }] }).ok }"`. The API waits for `mongo` to be healthy and connects with `mongodb://mongo:27017/shop?replicaSet=rs0`. When running the API on the host outside Docker, use `mongodb://localhost:27017/shop?directConnection=true`, because the member name `mongo` doesn't resolve on the host.

### 4. NoSQL injection defense without `express-mongo-sanitize`

- Express 5's default "simple" query parser turns `?price[$gt]=0` into the literal key `price[$gt]`, not an object.
- Every route validates input with Zod. A field typed `z.string()` rejects an object such as `{ "email": { "$ne": null } }`, which blocks the classic login bypass.
- `mongoose.set('sanitizeFilter', true)` is set at startup as a second layer.
- Sort values pass through the `SORTS` allowlist; no user string becomes a field name.
- Handlers never pass `req.body` straight into a query or an update.

### 5. Search: prefix match on `nameLower`

`/api/products/suggest` lowercases and escapes the input (`escapeRegex`), requires at least 2 characters, and runs `Product.find({ nameLower: { $regex: '^' + escaped } }).select('name slug').limit(8)`. An anchored, case-sensitive regex uses the `nameLower` index; a case-insensitive `/i` regex can't use it efficiently. A `$text` index isn't used because it doesn't match prefixes ("lapt" won't find "laptop") and can't sort by price with the compound indexes. Typo-tolerant search would need a search engine and is out of scope.

## Milestones

Nine milestones take the project from an empty repository to a documented, benchmarked platform. Each depends on the one before it. M2 holds the latency claim, so it comes right after the data exists and before any UI.

### M0: Scaffold and containers

Goal: `docker compose up --build` starts the whole stack, with an empty React page and a health endpoint.

- [ ] Create the repository layout from the Repository structure section, with `PLAN.md`, `CLAUDE.md` and `.gitignore`.
- [ ] Server: Express 5 app in `app.js` with helmet, `express.json`, cookie-parser, pino-http, `trust proxy`, the error handler and `GET /api/health`.
- [ ] Server: `config/env.js` with Zod validation for `MONGO_URI`, `JWT_ACCESS_SECRET`, `NODE_ENV`, `PORT`, `CLIENT_ORIGIN`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`.
- [ ] Server: `config/db.js` connects Mongoose and sets `sanitizeFilter`.
- [ ] Client: Vite + React + React Router + TanStack Query + Tailwind, with a Vite dev proxy for `/api` to port 4000.
- [ ] Dockerfiles: client multi-stage (build, then `nginx:alpine` with `nginx.conf`); server on Node 24 alpine, non-root user.
- [ ] `docker-compose.yml`: `mongo` (replica set, healthcheck, `mongo-data` volume), `api` (waits for healthy `mongo`), `client` (port 8080), `seed` (profile `tools`).
- [ ] ESLint + Prettier for both apps. Vitest + Supertest + `MongoMemoryReplSet` in the server.
- [ ] `.env.example` with every variable and safe placeholder values.

Acceptance:

1. `docker compose up --build` succeeds from a clean clone after copying `.env.example` to `.env`.
2. `http://localhost:8080` shows the React app.
3. `curl http://localhost:8080/api/health` returns `{ "status": "ok", "db": "up" }`.
4. `docker compose exec mongo mongosh --eval "rs.status().ok"` prints `1`.
5. `npm test` and `npm run lint` pass in `server/`.

### M1: Data foundation and seed

Goal: 50,000 realistic, reproducible products in MongoDB, with no compound indexes yet.

- [ ] `catalog.config.js`: about 12 categories, 6–10 brands each, price boundaries per category (paise).
- [ ] `product.model.js` with the fields from the Data model section. Only the unique `slug` index in the schema.
- [ ] `user.model.js`, `session.model.js`, `cart.model.js`, `order.model.js` with their schema-level indexes.
- [ ] `scripts/seed.js`: Faker seed 42; deletes and re-inserts products in batches of 1,000 with `insertMany`. Skew the distribution: within each category, give the top 3 brands about 60% of products, so selectivity varies like a real store. Prices and ratings vary by category. Creates the admin user from `ADMIN_EMAIL` / `ADMIN_PASSWORD` if missing.
- [ ] `scripts/indexes.js`: `--create` builds the four product indexes from the Indexes table; `--drop` removes them; `--list` prints all indexes.
- [ ] Tests for the product model (validation, `nameLower` hook).

Acceptance:

1. The seed job prints `50000 products` and `db.products.countDocuments()` returns 50000.
2. Running the seed twice gives the same first product (same name, price, slug).
3. `node scripts/indexes.js --list` shows only `_id_` and `slug_1` on `products`.

### M2: Catalog API and the benchmark

Goal: the filtered catalog endpoint works with correct disjunctive facets, and `BENCHMARK.md` holds measured before-and-after numbers.

- [ ] `filter-builder.js` and `products.service.js` exactly as in Key design decision 1.
- [ ] `products.schemas.js`: Zod schema for the query parameters in the API contract, including the comma-separated `brand` list and the page cap.
- [ ] Routes: `GET /api/catalog/config`, `GET /api/products`, `GET /api/products/suggest`, `GET /api/products/:slug`.
- [ ] Tests: filters combine correctly; selecting a brand leaves other brands in `facets.brands`; the price filter doesn't change `facets.priceBuckets`; invalid params return 400; `?price[$gt]=0` has no effect.
- [ ] `scripts/benchmark.js` following the Benchmark protocol section. It must import `buildFilter` and `SORTS` from the service, so it measures the real queries.
- [ ] Run the protocol: drop indexes, run `--label before`, create indexes, run `--label after`, run `--report`.
- [ ] Write `BENCHMARK.md`: environment, method, the results table, the plan stages and the honesty notes.

Acceptance:

1. All tests pass.
2. In the "before" run, every query case shows `COLLSCAN`. In the "after" run, every items query shows `IXSCAN` (Q5 may show `SORT_MERGE` over `IXSCAN`s) and no blocking `SORT` stage.
3. `BENCHMARK.md` states the headline numbers and the resume line filled in with them.

### M3: Authentication

Goal: register, login, refresh with rotation and reuse detection, logout, and role checks.

- [ ] `auth.service.js` implementing Key design decision 2: bcrypt cost 12, access token signing, refresh token creation, SHA-256 hashing, rotation, reuse detection, logout.
- [ ] Routes and Zod schemas: email format, password at least 8 characters, name 2–50 characters.
- [ ] `protect` middleware: returns `TOKEN_EXPIRED` for an expired token and `UNAUTHENTICATED` for anything else invalid. `requireRole(...roles)` middleware.
- [ ] Rate limits: 10 requests per minute per IP on login and register.
- [ ] Tests: register and login set `rt`; refresh returns a new token and a new cookie; reusing an old refresh token returns 401 and deletes all the user's sessions; logout makes the token unusable; a user token on an admin route returns 403; `{ "email": { "$ne": null } }` at login returns 400.

Acceptance:

1. All tests pass.
2. `db.sessions.getIndexes()` shows the TTL index on `expiresAt`.
3. No raw refresh token appears in the database or in logs.

### M4: Storefront UI

Goal: a usable catalog, product page, search and login flow in React.

- [ ] axios instance with `withCredentials`; interceptor that, on `TOKEN_EXPIRED`, calls `/api/auth/refresh` once (shared by concurrent requests) and retries.
- [ ] Auth context: access token in memory; on app load, call refresh to restore the session.
- [ ] Pages: home (category grid), catalog `/c/:category`, product `/p/:slug`, login, register.
- [ ] Catalog: filter sidebar from the response facets (brand checkboxes with counts, price buckets, rating), sort select, pagination. All filter state lives in the URL query string, so links are shareable and the back button works.
- [ ] Header search box using `/api/products/suggest` with a 250 ms debounce.
- [ ] Loading skeletons, empty state, and an error state with retry.

Acceptance:

1. Ticking Dell keeps the other brands visible with their counts; ticking HP as well shows products from both.
2. Reloading a filtered URL restores the same filters and results.
3. The session survives a page reload, and logout ends it.

### M5: Cart and orders

Goal: users can add to cart, place an order safely, and see their orders.

- [ ] Cart API and service. Validate that `qty` is 1–10 and the product exists.
- [ ] Order placement exactly as in Key design decision 3. My orders and order detail with the owner-or-admin check.
- [ ] UI: add-to-cart on product pages, cart page with live prices, checkout form (address validated with Zod, Indian 6-digit pincode), order confirmation, my orders.
- [ ] Tests: ordering an empty cart returns 400; ordering more than the stock returns 409 and changes nothing; the subtotal ignores any price sent by the client.
- [ ] Concurrency test: set a product's stock to 1, fire two order requests from two users with `Promise.all`; exactly one gets 201, the other gets 409, and final stock is 0.

Acceptance:

1. All tests pass, including the concurrency test, run five times in a row.
2. A failed multi-item order leaves every product's stock unchanged.

### M6: Admin dashboard

Goal: an admin can manage products and orders and see store stats.

- [ ] Admin API: stats (one aggregation each for revenue, order count by status, top 5 products by quantity sold), product CRUD, order list and status changes.
- [ ] Status changes follow the allowed transitions in the API contract. Cancelling restocks the items in a transaction.
- [ ] UI under `/admin` behind `AdminRoute`: dashboard cards, products table (search, paginate, create, edit, delete), orders table (status filter, change status).
- [ ] Tests: every admin route returns 403 for a normal user; an invalid status change returns 409; cancel restores stock.

Acceptance:

1. Logging in as the seeded admin shows the dashboard with non-zero stats after placing a test order.
2. A normal user who visits `/admin` is redirected, and direct API calls return 403.

### M7: Hardening and CI

Goal: the project is safe to show and checked on every push.

- [ ] Go through the security list: helmet on, rate limits on, cookie flags correct, `passwordHash` never returned, no stack traces in production responses, `.env` not committed.
- [ ] Graceful shutdown on `SIGTERM` (close the server, then the Mongo connection).
- [ ] GitHub Actions workflow: install, lint, test (server with `MongoMemoryReplSet`), build both Docker images.
- [ ] Fill test gaps so every route has at least one success test and one failure test.

Acceptance:

1. CI passes on a pull request.
2. `docker compose down && docker compose up` keeps all data, thanks to the named volume.

### M8: Documentation and optional deploy

Goal: a reviewer understands the project in five minutes.

- [ ] `README.md`: one-paragraph summary, architecture diagram, how to run (three commands), the design decisions in short, the benchmark headline with a link to `BENCHMARK.md`, known trade-offs (15-minute access token window, page cap, prefix-only search).
- [ ] Screenshots or a short GIF of the catalog filters and the admin dashboard.
- [ ] Optional: deploy to one VM running Docker Compose, or the API on a container host with MongoDB Atlas (Atlas clusters are replica sets, so transactions still work).

Acceptance:

1. A fresh clone runs by following only the README.
2. The resume line in the README uses the measured X, A and B from `BENCHMARK.md`.

## Benchmark protocol

The headline number is the p95 latency of query Q6, the realistic multi-facet query, measured with and without the product compound indexes on the same 50k-product dataset. Every other case is reported too, so the claim is never cherry-picked.

### Query cases

`benchmark.js` uses the category with the most products and its three most common brands, read from the seeded data, so the cases are the same on every run.

| Case | Filter | Sort | Expected index after |
| --- | --- | --- | --- |
| Q1 | category | `rating_desc` | `{ category, rating, _id }` |
| Q2 | category | `price_asc` | `{ category, price, _id }` |
| Q3 | category + price range | `price_asc` | `{ category, price, _id }` |
| Q4 | category + 1 brand | `price_asc` | `{ category, brand, price, _id }` |
| Q5 | category + 3 brands (`$in`) | `price_asc` | `{ category, brand, price, _id }`, `SORT_MERGE` expected |
| Q6 | category + 3 brands + price range + `minRating` 4 | `price_asc` | `{ category, brand, price, _id }`; rating is filtered after fetch |
| Q7 | `countDocuments` with the Q6 filter | none | `{ category, brand, price, _id }` |
| Q8 | brand facet aggregation for Q6 (no brand filter) | none | `{ category, price, _id }` or `{ category, brand, price, _id }` |
| Q9 | Q4 on page 40 | `price_asc` | Same as Q4; shows the cost of deep `skip` |

### Procedure

1. Run every node command below inside the API container by prefixing it with docker compose exec api. Seed: `docker compose --profile tools run --rm seed`.
2. Drop the indexes: `node scripts/indexes.js --drop`.
3. Measure: `node scripts/benchmark.js --label before`. For each case: 10 warm-up runs, then 100 timed runs. Time each run in the script with `performance.now()` around the driver call. Run `explain('executionStats')` once per case and record the winning plan's stages, `keysExamined`, `totalDocsExamined`, `nReturned` and `executionTimeMillis`. Write everything to `bench/results-before.json`.
4. Create the indexes: `node scripts/indexes.js --create`.
5. Measure again: `node scripts/benchmark.js --label after` → `bench/results-after.json`.
6. Report: `node scripts/benchmark.js --report` prints a markdown table (case, p50 and p95 before and after, docs examined before and after, plan stage after) for `BENCHMARK.md`.
7. API level: with the stack running, run `npx autocannon -c 20 -d 20` against the Q6 URL on port 8080, before and after the indexes. Record requests per second and p95 latency.

The improvement is computed from the Q6 p95 values, where A is before and B is after:

```latex
X = \frac{A - B}{A} \times 100
```

### Honesty notes for `BENCHMARK.md`

- Record the machine, CPU, RAM, Docker memory limit and MongoDB version.
- 50k products fit in WiredTiger's memory cache, so all numbers are warm-cache. The "before" cost is mostly CPU scanning documents, not disk reads.
- Report the drop in documents examined (for example, 50,000 to a few hundred) next to the milliseconds. It's the clearest evidence the index is doing the work.
- Note any case that didn't improve and explain why.

## Scope and definition of done

The project is done when M0–M7 pass their acceptance checks and `BENCHMARK.md` holds real numbers. M8's deploy step is optional.

### Out of scope for v1

- Real payments, image uploads (products use image URLs), emails and password reset.
- Microservices, Kubernetes, message queues, Redis, server-side rendering, TypeScript.
- Full-text or typo-tolerant search; reviews written by users (ratings are seeded).

### Stretch goals, only after M8

1. Razorpay test-mode checkout with webhook verification.
2. An `Idempotency-Key` header on `POST /api/orders` so a double-click can't create two orders.
3. Redis cache for facet counts of popular filters, benchmarked the same way as M2.
4. Cursor-based pagination to replace `skip` and remove the 50-page cap.
5. Playwright end-to-end tests for login, filter, add to cart and checkout.

### Definition of done

- [ ] `docker compose up --build` runs the full stack from a fresh clone.
- [ ] All tests and lint pass locally and in CI.
- [ ] The concurrency test proves no overselling.
- [ ] Refresh token reuse revokes the user's sessions; logout invalidates the refresh token.
- [ ] Facet counts behave correctly with multi-select filters.
- [ ] `BENCHMARK.md` shows before and after numbers, plan stages and documents examined for Q1–Q9.
- [ ] The README explains the architecture, the five design decisions and their trade-offs, and contains the resume line with measured values.
