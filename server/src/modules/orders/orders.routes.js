import { Router } from 'express';
import { protect } from '../../middleware/protect.js';
import { validate } from '../../middleware/validate.js';
import { idParams } from '../../utils/schemas.js';
import * as controller from './orders.controller.js';
import { placeOrderBody, myOrdersQuery } from './orders.schemas.js';

export const ordersRouter = Router();
ordersRouter.use(protect);
ordersRouter.post('/', validate({ body: placeOrderBody }), controller.place);
// /mine before /:id
ordersRouter.get('/mine', validate({ query: myOrdersQuery }), controller.mine);
ordersRouter.get('/:id', validate({ params: idParams }), controller.detail);
