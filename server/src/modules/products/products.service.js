import mongoose from 'mongoose';
import { Product } from './product.model.js';
import { buildFilter } from './filter-builder.js';
import { priceBoundaries, publicCatalogConfig } from '../../config/catalog.config.js';
import { escapeRegex } from '../../utils/escapeRegex.js';
import { AppError } from '../../utils/AppError.js';

export { buildFilter };

// Allowlist from the public sort name to a Mongo sort object. No user string
// ever becomes a field name. _id is the tiebreaker so pagination is stable
// when prices or ratings repeat; every compound index ends in _id to match.
export const SORTS = {
  rating_desc: { rating: -1, _id: 1 },
  price_asc: { price: 1, _id: 1 },
  price_desc: { price: -1, _id: 1 },
};

export const LIST_FIELDS = 'name slug brand price rating stock images';

export function getCatalogConfig() {
  return publicCatalogConfig();
}

// Runs the items query, the total count and three facet aggregations in
// parallel rather than one $facet aggregation: $facet has no limit on the
// documents flowing into it, its output must fit in one 16 MB document, and a
// shared pre-$facet $match would make disjunctive brand counts impossible.
export async function listProducts(q) {
  const all = buildFilter(q);
  const boundaries = priceBoundaries(q.category);

  const [items, total, brands, priceBuckets, ratings] = await Promise.all([
    Product.find(all)
      .sort(SORTS[q.sort])
      .skip((q.page - 1) * q.pageSize)
      .limit(q.pageSize)
      .select(LIST_FIELDS)
      .lean(),
    Product.countDocuments(all),
    Product.aggregate([
      { $match: buildFilter(q, { omit: 'brand' }) },
      { $group: { _id: '$brand', count: { $sum: 1 } } },
    ]),
    Product.aggregate([
      { $match: buildFilter(q, { omit: 'price' }) },
      { $bucket: { groupBy: '$price', boundaries, default: 'other' } },
    ]),
    Product.aggregate([
      { $match: buildFilter(q, { omit: 'rating' }) },
      {
        $group: {
          _id: null,
          r4: { $sum: { $cond: [{ $gte: ['$rating', 4] }, 1, 0] } },
          r3: { $sum: { $cond: [{ $gte: ['$rating', 3] }, 1, 0] } },
        },
      },
    ]),
  ]);

  return {
    items,
    page: q.page,
    pageSize: q.pageSize,
    total,
    facets: {
      brands: brands
        .map((b) => ({ value: b._id, count: b.count }))
        .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value)),
      priceBuckets: formatBuckets(priceBuckets, boundaries),
      ratings: [
        { min: 4, count: ratings[0]?.r4 ?? 0 },
        { min: 3, count: ratings[0]?.r3 ?? 0 },
      ],
    },
  };
}

// $bucket returns { _id: lowerBoundary, count } for non-empty buckets only.
// Return every bucket (including empty ones) as { min, max, count } so the UI
// can render a stable list. The last bucket is open-ended (max: null).
function formatBuckets(raw, boundaries) {
  const counts = new Map(raw.map((b) => [b._id, b.count]));
  const last = boundaries.length - 2;
  return boundaries.slice(0, -1).map((min, i) => ({
    min,
    max: i === last ? null : boundaries[i + 1],
    count: counts.get(min) ?? 0,
  }));
}

// Anchored, case-sensitive regex on the lowercased name: this is the only
// regex shape that can use the { nameLower: 1 } index as a range scan.
// A case-insensitive /i regex can't use it efficiently.
export async function suggest(q) {
  const escaped = escapeRegex(q.toLowerCase());
  // trusted(): see filter-builder.js; the pattern itself is escaped user input.
  return Product.find({ nameLower: mongoose.trusted({ $regex: '^' + escaped }) })
    .select('name slug -_id')
    .limit(8)
    .lean();
}

export async function getProductBySlug(slug) {
  const product = await Product.findOne({ slug }).select('-nameLower -__v').lean();
  if (!product) throw new AppError(404, 'NOT_FOUND', 'Product not found');
  return product;
}
