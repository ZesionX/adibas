import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { Order } from '../orders/order.model.js';
import { Product } from '../products/product.model.js';
import { User } from '../auth/user.model.js';
import { brandsFor } from '../../config/catalog.config.js';
import { escapeRegex } from '../../utils/escapeRegex.js';
import { AppError } from '../../utils/AppError.js';

const notFound = (what) => new AppError(404, 'NOT_FOUND', `${what} not found`);
const trusted = (op) => mongoose.trusted(op); // server-built operators; see filter-builder.js
const NOT_CANCELLED = { status: trusted({ $ne: 'cancelled' }) };

// ---------- stats ----------

// One aggregation each. Cancelled orders don't count as revenue or sales.
export async function getStats() {
  const [revenue, byStatus, topProducts, productCount, userCount] = await Promise.all([
    Order.aggregate([
      { $match: NOT_CANCELLED },
      { $group: { _id: null, revenue: { $sum: '$subtotal' } } },
    ]),
    Order.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Order.aggregate([
      { $match: NOT_CANCELLED },
      { $unwind: '$items' },
      {
        $group: {
          _id: '$items.productId',
          name: { $last: '$items.name' },
          qtySold: { $sum: '$items.qty' },
          revenue: { $sum: { $multiply: ['$items.price', '$items.qty'] } },
        },
      },
      { $sort: { qtySold: -1, revenue: -1, _id: 1 } },
      { $limit: 5 },
    ]),
    Product.estimatedDocumentCount(),
    User.countDocuments({ role: 'user' }),
  ]);

  const ordersByStatus = { placed: 0, shipped: 0, delivered: 0, cancelled: 0 };
  for (const s of byStatus) ordersByStatus[s._id] = s.count;

  return {
    revenue: revenue[0]?.revenue ?? 0,
    orderCount: Object.values(ordersByStatus).reduce((a, b) => a + b, 0),
    ordersByStatus,
    topProducts: topProducts.map(({ _id, ...rest }) => ({ productId: _id, ...rest })),
    productCount,
    userCount,
  };
}

// ---------- products ----------

// Name search is a prefix match on nameLower, the same indexed query shape as
// the storefront's suggestions. Newest first by _id (always indexed).
export async function listProducts({ q, page, pageSize }) {
  const filter = q ? { nameLower: trusted({ $regex: '^' + escapeRegex(q.toLowerCase()) }) } : {};
  const [items, total] = await Promise.all([
    Product.find(filter)
      .sort({ _id: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .select('-nameLower -__v -description')
      .lean(),
    q ? Product.countDocuments(filter) : Product.estimatedDocumentCount(),
  ]);
  return { items, page, pageSize, total };
}

function slugFor(name) {
  const base = name
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
  return `${base}-${crypto.randomBytes(3).toString('hex')}`;
}

export async function createProduct(body) {
  // save() runs validation and the pre('save') hook that sets nameLower.
  const product = await Product.create({ ...body, slug: slugFor(body.name) });
  return product.toObject();
}

export async function updateProduct(id, patch) {
  const product = await Product.findById(id);
  if (!product) throw notFound('Product');
  const category = patch.category ?? product.category;
  const brand = patch.brand ?? product.brand;
  if (!brandsFor(category).includes(brand)) {
    throw new AppError(400, 'VALIDATION_ERROR', `${brand} is not a ${category} brand`, [
      { location: 'body', path: 'brand', message: 'brand does not belong to the category' },
    ]);
  }
  product.set(patch);
  await product.save();
  return product.toObject();
}

// Hard delete. Orders keep their own snapshot of name and price; carts drop
// the product the next time they are read.
export async function deleteProduct(id) {
  const res = await Product.deleteOne({ _id: id });
  if (res.deletedCount === 0) throw notFound('Product');
}

// ---------- orders ----------

export async function listOrders({ status, page, pageSize }) {
  const filter = status ? { status } : {};
  const [items, total] = await Promise.all([
    Order.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .populate('userId', 'name email')
      .lean(),
    Order.countDocuments(filter),
  ]);
  return {
    items: items.map(({ userId, ...o }) => ({
      ...o,
      userId: userId?._id ?? userId,
      customer: userId,
    })),
    page,
    pageSize,
    total,
  };
}

// Allowed forward moves only.
export const TRANSITIONS = {
  placed: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
};

// Every update is conditional on the status we checked ({ _id, status: from }),
// so two admins clicking at once can't apply a change twice or skip a step.
export async function changeOrderStatus(id, to) {
  const order = await Order.findById(id).lean();
  if (!order) throw notFound('Order');
  const from = order.status;
  if (!TRANSITIONS[from].includes(to)) {
    throw new AppError(
      409,
      'INVALID_STATUS_CHANGE',
      `Cannot change an order from ${from} to ${to}`,
      {
        from,
        to,
        allowed: TRANSITIONS[from],
      },
    );
  }

  if (to !== 'cancelled') {
    const updated = await Order.findOneAndUpdate(
      { _id: id, status: from },
      { $set: { status: to } },
      { returnDocument: 'after' },
    ).lean();
    if (!updated) throw raced(from, to);
    return updated;
  }

  // Cancel: flip the status and put every item back in stock, atomically.
  // A product deleted since the order was placed simply matches nothing.
  const session = await mongoose.startSession();
  let cancelled;
  try {
    await session.withTransaction(async () => {
      cancelled = await Order.findOneAndUpdate(
        { _id: id, status: 'placed' },
        { $set: { status: 'cancelled' } },
        { returnDocument: 'after', session },
      ).lean();
      if (!cancelled) throw raced(from, to);
      for (const { productId, qty } of cancelled.items) {
        await Product.updateOne({ _id: productId }, { $inc: { stock: qty } }, { session });
      }
    });
  } finally {
    await session.endSession();
  }
  return cancelled;
}

function raced(from, to) {
  return new AppError(
    409,
    'INVALID_STATUS_CHANGE',
    `Order is no longer ${from}; cannot move to ${to}`,
  );
}
