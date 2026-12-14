import { z } from 'zod';
import { CATEGORY_SLUGS, brandsFor } from '../../config/catalog.config.js';

const int = (min, max) => z.coerce.number().int().min(min).max(max);

// GET /api/products. Express 5's "simple" query parser gives plain strings, so
// numbers are coerced here. Unknown keys (e.g. a literal "price[$gt]") are
// stripped and have no effect.
export const listProductsQuery = z
  .object({
    category: z.enum(CATEGORY_SLUGS),
    // "Dell,HP" -> ['Dell', 'HP']
    brand: z
      .string()
      .max(500)
      .transform((s) =>
        s
          .split(',')
          .map((b) => b.trim())
          .filter(Boolean),
      )
      .pipe(z.array(z.string().max(50)).max(10, 'at most 10 brands'))
      .optional(),
    minPrice: int(0, 1e12).optional(),
    maxPrice: int(0, 1e12).optional(),
    minRating: int(1, 4).optional(),
    sort: z.enum(['rating_desc', 'price_asc', 'price_desc']).default('rating_desc'),
    // Capped at 50 so skip never gets deep (cursor pagination is a stretch goal).
    page: int(1, 50).default(1),
    pageSize: int(1, 48).default(24),
  })
  .superRefine((q, ctx) => {
    const allowed = new Set(brandsFor(q.category));
    for (const b of q.brand ?? []) {
      if (!allowed.has(b)) {
        ctx.addIssue({ code: 'custom', path: ['brand'], message: `unknown brand: ${b}` });
      }
    }
    if (q.minPrice != null && q.maxPrice != null && q.minPrice > q.maxPrice) {
      ctx.addIssue({ code: 'custom', path: ['minPrice'], message: 'minPrice > maxPrice' });
    }
  });

export const suggestQuery = z.object({
  q: z.string().trim().min(2).max(50),
});

export const slugParams = z.object({
  slug: z
    .string()
    .max(300)
    .regex(/^[a-z0-9-]+$/),
});
