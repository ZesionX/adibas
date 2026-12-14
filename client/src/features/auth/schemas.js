import { z } from 'zod';

// Mirrors the server's auth.schemas.js. The server validates again; these
// only give instant feedback in the form.
const email = z.string().trim().min(1, 'Email is required').pipe(z.email('Enter a valid email'));

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Password is required'),
});

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'At least 2 characters').max(50, 'At most 50 characters'),
  email,
  password: z.string().min(8, 'At least 8 characters').max(72, 'At most 72 characters'),
});
