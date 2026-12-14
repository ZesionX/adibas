import { z } from 'zod';
import { objectId } from '../../utils/schemas.js';

// Sets the quantity of one product in the cart; qty 0 removes it.
export const setItemBody = z
  .object({
    productId: objectId,
    qty: z.number().int().min(0).max(10),
  })
  .strict();
