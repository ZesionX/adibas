import { rateLimit } from 'express-rate-limit';
import { AppError } from '../utils/AppError.js';

// Login and register: 10 requests per minute per client IP. Works behind Nginx
// because app.js sets trust proxy, so req.ip is the real client address.
export function authLimiter(limit = 10) {
  return rateLimit({
    windowMs: 60_000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) =>
      next(new AppError(429, 'RATE_LIMITED', 'Too many requests, try again in a minute')),
  });
}
