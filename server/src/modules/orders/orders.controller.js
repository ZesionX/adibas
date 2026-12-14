import * as service from './orders.service.js';

export async function place(req, res) {
  res.status(201).json(await service.placeOrder(req.user.id, req.valid.body));
}

export async function mine(req, res) {
  res.json(await service.listMyOrders(req.user.id, req.valid.query));
}

export async function detail(req, res) {
  res.json(await service.getOrder(req.valid.params.id, req.user));
}
