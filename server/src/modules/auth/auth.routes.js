import { Router } from 'express';
import { validate } from '../../middleware/validate.js';
import { protect } from '../../middleware/protect.js';
import { authLimiter } from '../../middleware/rateLimits.js';
import * as controller from './auth.controller.js';
import { registerBody, loginBody } from './auth.schemas.js';

// A factory so each app instance gets its own rate-limit store (tests build
// several apps; production builds one).
export function createAuthRouter({ authRateLimit } = {}) {
  const router = Router();
  const limiter = authLimiter(authRateLimit);

  router.post('/register', limiter, validate({ body: registerBody }), controller.register);
  router.post('/login', limiter, validate({ body: loginBody }), controller.login);
  router.post('/refresh', validate(), controller.refresh);
  router.post('/logout', validate(), controller.logout);
  router.get('/me', protect, validate(), controller.me);
  return router;
}
