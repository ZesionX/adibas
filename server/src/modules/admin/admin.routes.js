import { Router } from 'express';
import { protect } from '../../middleware/protect.js';
import { requireRole } from '../../middleware/requireRole.js';
import { validate } from '../../middleware/validate.js';
import { idParams } from '../../utils/schemas.js';
import * as c from './admin.controller.js';
import * as s from './admin.schemas.js';

// Every admin route: a valid access token AND the admin role, checked on the
// server. The React AdminRoute only hides the pages.
export const adminRouter = Router();
adminRouter.use(protect, requireRole('admin'));

adminRouter.get('/stats', validate(), c.stats);
adminRouter.get('/products', validate({ query: s.listProductsQuery }), c.listProducts);
adminRouter.post('/products', validate({ body: s.createProductBody }), c.createProduct);
adminRouter.patch(
  '/products/:id',
  validate({ params: idParams, body: s.updateProductBody }),
  c.updateProduct,
);
adminRouter.delete('/products/:id', validate({ params: idParams }), c.deleteProduct);
adminRouter.get('/orders', validate({ query: s.listOrdersQuery }), c.listOrders);
adminRouter.patch(
  '/orders/:id/status',
  validate({ params: idParams, body: s.changeStatusBody }),
  c.changeStatus,
);
