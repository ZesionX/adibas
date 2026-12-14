import { z } from 'zod';

// z.string() rejects objects, so the classic login bypass
// { "email": { "$ne": null } } fails here with 400 before reaching MongoDB.
const email = z.string().trim().toLowerCase().max(254).pipe(z.email());

export const registerBody = z
  .object({
    name: z.string().trim().min(2).max(50),
    email,
    // bcrypt only uses the first 72 bytes of a password.
    password: z.string().min(8).max(72),
  })
  .strict();

export const loginBody = z
  .object({
    email,
    password: z.string().min(1).max(72),
  })
  .strict();
