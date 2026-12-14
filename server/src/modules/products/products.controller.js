import * as service from './products.service.js';

// Controllers handle HTTP in and out only; all logic lives in the service.

export function catalogConfig(_req, res) {
  res.json(service.getCatalogConfig());
}

export async function list(req, res) {
  res.json(await service.listProducts(req.valid.query));
}

export async function suggest(req, res) {
  res.json({ items: await service.suggest(req.valid.query.q) });
}

export async function detail(req, res) {
  res.json(await service.getProductBySlug(req.valid.params.slug));
}
