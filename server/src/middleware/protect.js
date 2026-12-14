import jwt from 'jsonwebtoken';
import { AppError } from '../utils/AppError.js';
import { verifyAccessToken } from '../modules/auth/auth.service.js';

// Verifies "Authorization: Bearer <accessToken>" and sets req.user.
// An expired token gets TOKEN_EXPIRED so the client knows to refresh and retry;
// anything else invalid gets UNAUTHENTICATED.
export function protect(req, _res, next) {
  const header = req.get('authorization') ?? '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return next(new AppError(401, 'UNAUTHENTICATED', 'Missing access token'));
  }
  try {
    const payload = verifyAccessToken(token);
    req.user = { id: payload.sub, role: payload.role };
    next();
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      return next(new AppError(401, 'TOKEN_EXPIRED', 'Access token expired'));
    }
    next(new AppError(401, 'UNAUTHENTICATED', 'Invalid access token'));
  }
}
