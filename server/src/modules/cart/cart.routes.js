import { Router } from 'express';
import { protect } from '../../middleware/protect.js';
import { validate } from '../../middleware/validate.js';
import * as controller from './cart.controller.js';
import { setItemBody } from './cart.schemas.js';

export const cartRouter = Router();
cartRouter.use(protect);
cartRouter.get('/', validate(), controller.get);
cartRouter.put('/items', validate({ body: setItemBody }), controller.setItem);
cartRouter.delete('/', validate(), controller.clear);
