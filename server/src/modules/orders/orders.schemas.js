import { z } from 'zod';
import { paginationQuery } from '../../utils/schemas.js';

const text = (min, max) => z.string().trim().min(min).max(max);

export const shippingAddress = z
  .object({
    line1: text(3, 200),
    city: text(2, 100),
    state: text(2, 100),
    // Indian PIN code: 6 digits, not starting with 0.
    pincode: z.string().regex(/^[1-9][0-9]{5}$/, 'must be a 6-digit PIN code'),
  })
  .strict();

// Only the address is accepted. Any other field the client sends (items,
// prices, a subtotal) is stripped: the order is built from the server-side
// cart and current database prices.
export const placeOrderBody = z.object({ shippingAddress });

export const myOrdersQuery = paginationQuery(50, 10);
