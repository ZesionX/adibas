import { AppError } from '../utils/AppError.js';

// Use after protect. The server enforces every permission; the React
// AdminRoute is only a UX convenience.
export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new AppError(403, 'FORBIDDEN', 'You do not have permission to do this'));
    }
    next();
  };
}
