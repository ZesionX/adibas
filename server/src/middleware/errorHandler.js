import { AppError } from '../utils/AppError.js';
import { isProd } from '../config/env.js';

export function notFound(req, _res, next) {
  next(new AppError(404, 'NOT_FOUND', `Route not found: ${req.method} ${req.path}`));
}

// Express 5 forwards rejected promises from async handlers here automatically.

export function errorHandler(err, req, res, _next) {
  let error = err;

  // Malformed JSON body from express.json()
  if (err.type === 'entity.parse.failed') {
    error = new AppError(400, 'VALIDATION_ERROR', 'Malformed JSON body');
  } else if (err.type === 'entity.too.large') {
    error = new AppError(413, 'VALIDATION_ERROR', 'Request body too large');
  } else if (err.name === 'CastError') {
    error = new AppError(400, 'VALIDATION_ERROR', `Invalid ${err.path}`);
  } else if (err.code === 11000) {
    error = new AppError(409, 'CONFLICT', 'Duplicate key');
  }

  if (error instanceof AppError) {
    return res.status(error.status).json({
      error: { code: error.code, message: error.message, details: error.details },
    });
  }

  // Unknown error: log it in full, but never leak internals to the client in production.
  req.log?.error({ err }, 'unhandled error');
  return res.status(500).json({
    error: {
      code: 'INTERNAL',
      message: isProd ? 'Internal server error' : err.message,
      details: isProd ? undefined : err.stack,
    },
  });
}
