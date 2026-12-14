import mongoose from 'mongoose';
import { Order } from './order.model.js';
import { Cart } from '../cart/cart.model.js';
import { Product } from '../products/product.model.js';
import { AppError } from '../../utils/AppError.js';

// Places an order from the server-side cart in ONE transaction:
//   1. read the cart
//   2. for each item, decrement stock with a conditional atomic update
//      ({ stock: { $gte: qty } }), so stock can never go negative
//   3. snapshot name and price from the database (the client never sends prices)
//   4. create the order and empty the cart
// If any item is short, the AppError aborts the transaction and every stock
// decrement made so far is rolled back.
//
// Two buyers racing for the last unit: both updates target the same document,
// so one transaction hits a write conflict. withTransaction retries it; on the
// retry the stock is 0, the conditional update matches nothing, and that buyer
// gets 409 OUT_OF_STOCK. withTransaction may run the callback more than once,
// so it must have no side effects outside the database.
export async function placeOrder(userId, { shippingAddress }) {
  const session = await mongoose.startSession();
  let order;
  try {
    await session.withTransaction(async () => {
      const cart = await Cart.findOne({ userId }).session(session);
      if (!cart?.items.length) throw new AppError(400, 'CART_EMPTY', 'Cart is empty');

      const lines = [];
      for (const { productId, qty } of cart.items) {
        const p = await Product.findOneAndUpdate(
          // trusted(): server-built operator (see filter-builder.js); qty comes from our own cart.
          { _id: productId, stock: mongoose.trusted({ $gte: qty }) },
          { $inc: { stock: -qty } },
          { returnDocument: 'after', session, projection: { name: 1, price: 1 } },
        );
        if (!p) throw new AppError(409, 'OUT_OF_STOCK', 'Item out of stock', { productId });
        lines.push({ productId, name: p.name, price: p.price, qty });
      }

      const subtotal = lines.reduce((sum, l) => sum + l.price * l.qty, 0);
      [order] = await Order.create(
        [{ userId, items: lines, subtotal, shippingAddress, status: 'placed' }],
        { session },
      );
      await Cart.updateOne({ userId }, { $set: { items: [] } }, { session });
    });
  } finally {
    await session.endSession();
  }
  return order.toObject();
}

export async function listMyOrders(userId, { page, pageSize }) {
  const filter = { userId };
  const [items, total] = await Promise.all([
    Order.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean(),
    Order.countDocuments(filter),
  ]);
  return { items, page, pageSize, total };
}

// Owner or admin only.
export async function getOrder(orderId, user) {
  const order = await Order.findById(orderId).lean();
  if (!order) throw new AppError(404, 'NOT_FOUND', 'Order not found');
  if (String(order.userId) !== user.id && user.role !== 'admin') {
    throw new AppError(403, 'FORBIDDEN', 'You do not have access to this order');
  }
  return order;
}
