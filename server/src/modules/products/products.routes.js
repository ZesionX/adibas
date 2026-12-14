import { Router } from 'express';
import { validate } from '../../middleware/validate.js';
import * as controller from './products.controller.js';
import { listProductsQuery, suggestQuery, slugParams } from './products.schemas.js';

export const catalogRouter = Router();
catalogRouter.get('/config', validate(), controller.catalogConfig);

export const productsRouter = Router();
productsRouter.get('/', validate({ query: listProductsQuery }), controller.list);
// /suggest must be registered before /:slug
productsRouter.get('/suggest', validate({ query: suggestQuery }), controller.suggest);
productsRouter.get('/:slug', validate({ params: slugParams }), controller.detail);
