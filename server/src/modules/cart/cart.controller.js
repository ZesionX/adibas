import * as service from './cart.service.js';

export async function get(req, res) {
  res.json(await service.getCart(req.user.id));
}

export async function setItem(req, res) {
  res.json(await service.setItem(req.user.id, req.valid.body));
}

export async function clear(req, res) {
  res.json(await service.clearCart(req.user.id));
}
