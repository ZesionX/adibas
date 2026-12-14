// Builds the Express app without calling listen(), so Supertest can drive it
// in tests against an in-memory replica set.
import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { pinoHttp } from 'pino-http';
import { randomUUID } from 'node:crypto';
import { env } from './config/env.js';
import { dbState } from './config/db.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { catalogRouter, productsRouter } from './modules/products/products.routes.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { cartRouter } from './modules/cart/cart.routes.js';
import { ordersRouter } from './modules/orders/orders.routes.js';
import { adminRouter } from './modules/admin/admin.routes.js';

// options.authRateLimit: requests per minute on login/register (tests raise it).
export function createApp(options = {}) {
  const app = express();

  // Nginx sits in front of the API: trust exactly one proxy hop so req.ip
  // (and therefore rate limiting) sees the real client IP from X-Forwarded-For.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(
    pinoHttp({
      level: env.NODE_ENV === 'test' ? 'silent' : 'info',
      genReqId: (req, res) => {
        const id = req.headers['x-request-id'] || randomUUID();
        res.setHeader('x-request-id', id);
        return id;
      },
      // Tokens must never reach the logs.
      redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
    }),
  );
  app.use(helmet());
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => {
    const db = dbState();
    res.status(db === 'up' ? 200 : 503).json({ status: db === 'up' ? 'ok' : 'error', db });
  });

  app.use('/api/auth', createAuthRouter(options));
  app.use('/api/catalog', catalogRouter);
  app.use('/api/products', productsRouter);
  app.use('/api/cart', cartRouter);
  app.use('/api/orders', ordersRouter);
  app.use('/api/admin', adminRouter);

  app.use('/api', notFound);
  app.use(errorHandler);

  return app;
}
