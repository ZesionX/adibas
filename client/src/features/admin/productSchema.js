import { z } from 'zod';

// The form works in rupees; the API takes integer paise. Inputs arrive as
// strings, so numbers are coerced.
export const productFormSchema = z.object({
  name: z.string().trim().min(2, 'At least 2 characters').max(200),
  category: z.string().min(1, 'Choose a category'),
  brand: z.string().min(1, 'Choose a brand'),
  priceRupees: z.coerce
    .number({ error: 'Enter a price' })
    .min(0, 'Cannot be negative')
    // 19.99 * 100 is 1998.9999…, so compare with a tolerance rather than exactly.
    .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6, 'At most 2 decimals'),
  stock: z.coerce
    .number({ error: 'Enter a number' })
    .int('Whole number')
    .min(0, 'Cannot be negative'),
  rating: z.coerce.number({ error: 'Enter a number' }).min(0).max(5, '0 to 5'),
  description: z.string().trim().max(5000),
  imageUrl: z.union([z.literal(''), z.url('Enter a valid URL')]),
});

export function toApiBody(v) {
  return {
    name: v.name,
    category: v.category,
    brand: v.brand,
    price: Math.round(v.priceRupees * 100),
    stock: v.stock,
    rating: Math.round(v.rating * 10) / 10,
    description: v.description,
    images: v.imageUrl ? [v.imageUrl] : [],
  };
}

export function toFormValues(p) {
  return {
    name: p?.name ?? '',
    category: p?.category ?? '',
    brand: p?.brand ?? '',
    priceRupees: p ? p.price / 100 : '',
    stock: p?.stock ?? 0,
    rating: p?.rating ?? 0,
    description: p?.description ?? '',
    imageUrl: p?.images?.[0] ?? '',
  };
}
