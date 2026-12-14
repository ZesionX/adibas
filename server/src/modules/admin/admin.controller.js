import * as service from './admin.service.js';

export async function stats(_req, res) {
  res.json(await service.getStats());
}

export async function listProducts(req, res) {
  res.json(await service.listProducts(req.valid.query));
}

export async function createProduct(req, res) {
  res.status(201).json(await service.createProduct(req.valid.body));
}

export async function updateProduct(req, res) {
  res.json(await service.updateProduct(req.valid.params.id, req.valid.body));
}

export async function deleteProduct(req, res) {
  await service.deleteProduct(req.valid.params.id);
  res.status(204).end();
}

export async function listOrders(req, res) {
  res.json(await service.listOrders(req.valid.query));
}

export async function changeStatus(req, res) {
  res.json(await service.changeOrderStatus(req.valid.params.id, req.valid.body.status));
}
