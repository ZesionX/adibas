import mongoose from 'mongoose';

// Builds the MongoDB filter for a validated catalog query.
//
// `omit` drops one filter: each facet count applies every active filter
// EXCEPT its own (disjunctive faceting). So when a user ticks Dell, the brand
// facet is computed without the brand filter and still shows HP and Lenovo
// with their counts, while price and rating filters still narrow it.
//
// Input `q` has already been validated by Zod, so every value here has a known
// type and no user string ever becomes a field name or operator.
//
// Why mongoose.trusted(): sanitizeFilter is on globally (see config/db.js), so
// Mongoose wraps EVERY object containing a $-key in $eq, including operators
// our own code builds. trusted() marks these server-built operator objects as
// intentional; anything else that somehow carries a $-key is still neutralized.
const trusted = (op) => mongoose.trusted(op);

export function buildFilter(q, { omit } = {}) {
  const f = { category: q.category };
  if (q.brand?.length && omit !== 'brand') f.brand = trusted({ $in: q.brand });
  if (omit !== 'price' && (q.minPrice != null || q.maxPrice != null)) {
    f.price = {};
    if (q.minPrice != null) f.price.$gte = q.minPrice;
    if (q.maxPrice != null) f.price.$lte = q.maxPrice;
    f.price = trusted(f.price);
  }
  if (q.minRating != null && omit !== 'rating') f.rating = trusted({ $gte: q.minRating });
  return f;
}
