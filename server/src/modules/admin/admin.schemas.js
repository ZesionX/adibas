import { z } from 'zod';
import { CATEGORY_SLUGS, brandsFor } from '../../config/catalog.config.js';
import { ORDER_STATUSES } from '../orders/order.model.js';
import { paginationQuery } from '../../utils/schemas.js';

export const listProductsQuery = paginationQuery(50, 20).extend({
  q: z.string().trim().max(100).optional(),
});

const productFields = {
  name: z.string().trim().min(2).max(200),
  description: z.string().trim().max(5000),
  category: z.enum(CATEGORY_SLUGS),
  brand: z.string().trim().min(1).max(50),
  price: z.number().int('price must be an integer number of paise').min(0).max(1e10),
  rating: z.number().min(0).max(5),
  numReviews: z.number().int().min(0),
  stock: z.number().int().min(0).max(1e6),
  attributes: z
    .object({
      color: z.string().trim().max(50).optional(),
      size: z.string().trim().max(20).optional(),
    })
    .strict(),
  images: z.array(z.url().max(500)).max(5),
};

const brandMatchesCategory = (p, ctx) => {
  if (p.category && p.brand && !brandsFor(p.category).includes(p.brand)) {
    ctx.addIssue({
      code: 'custom',
      path: ['brand'],
      message: `${p.brand} is not a ${p.category} brand`,
    });
  }
};

export const createProductBody = z
  .object({
    ...productFields,
    description: productFields.description.default(''),
    rating: productFields.rating.default(0),
    numReviews: productFields.numReviews.default(0),
    attributes: productFields.attributes.default({}),
    images: productFields.images.default([]),
  })
  .strict()
  .superRefine(brandMatchesCategory);

// PATCH: any subset of the fields. The slug never changes, so links stay valid.
// Category/brand consistency against the stored product is checked in the service.
export const updateProductBody = z
  .object(productFields)
  .partial()
  .strict()
  .refine((b) => Object.keys(b).length > 0, 'nothing to update')
  .superRefine(brandMatchesCategory);

export const listOrdersQuery = paginationQuery(50, 20).extend({
  status: z.enum(ORDER_STATUSES).optional(),
});

export const changeStatusBody = z.object({ status: z.enum(ORDER_STATUSES) }).strict();
