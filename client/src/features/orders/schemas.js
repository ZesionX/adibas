import { z } from 'zod';

// Mirrors the server's orders.schemas.js shippingAddress.
export const addressSchema = z.object({
  line1: z.string().trim().min(3, 'At least 3 characters').max(200),
  city: z.string().trim().min(2, 'At least 2 characters').max(100),
  state: z.string().trim().min(2, 'At least 2 characters').max(100),
  pincode: z
    .string()
    .trim()
    .regex(/^[1-9][0-9]{5}$/, 'Enter a 6-digit PIN code'),
});
