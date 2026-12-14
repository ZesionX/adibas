// All catalog filter state lives in the URL query string, so a filtered page
// is a shareable link and the back button walks through filter changes.

export const SORT_OPTIONS = [
  { value: 'rating_desc', label: 'Top rated' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
];

const API_KEYS = ['brand', 'minPrice', 'maxPrice', 'minRating', 'sort', 'page'];

export function readFilters(params) {
  const num = (k) => (params.get(k) == null ? null : Number(params.get(k)));
  return {
    brands: params.get('brand')?.split(',').filter(Boolean) ?? [],
    minPrice: num('minPrice'),
    maxPrice: num('maxPrice'),
    minRating: num('minRating'),
    sort: params.get('sort') ?? 'rating_desc',
    page: num('page') ?? 1,
  };
}

// The query string sent to the API: only the keys it understands, in a fixed
// order so the same filters always produce the same TanStack Query cache key.
export function apiQueryString(params) {
  const out = new URLSearchParams();
  for (const k of API_KEYS) {
    const v = params.get(k);
    if (v != null && v !== '') out.set(k, v);
  }
  return out.toString();
}

// Returns new params with `changes` applied (null deletes a key). Any filter
// change sends the user back to page 1.
export function withChanges(params, changes) {
  const next = new URLSearchParams(params);
  for (const [k, v] of Object.entries(changes)) {
    if (v == null || v === '' || (Array.isArray(v) && v.length === 0)) next.delete(k);
    else next.set(k, Array.isArray(v) ? v.join(',') : String(v));
  }
  if (!('page' in changes)) next.delete('page');
  return next;
}

// A price bucket is [min, max) in paise; the API's maxPrice is inclusive, so
// the bucket maps to maxPrice = max - 1.
export function bucketToRange(bucket) {
  return { minPrice: bucket.min, maxPrice: bucket.max == null ? null : bucket.max - 1 };
}

export function isBucketActive(filters, bucket) {
  const r = bucketToRange(bucket);
  return filters.minPrice === r.minPrice && filters.maxPrice === r.maxPrice;
}
