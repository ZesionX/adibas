import mongoose from 'mongoose';
import { Cart } from './cart.model.js';
import { Product } from '../products/product.model.js';
import { AppError } from '../../utils/AppError.js';

const MAX_LINES = 50;
const PRODUCT_FIELDS = 'name slug brand price stock images';

// The cart stores only { productId, qty }. Prices, names and stock are read
// live from products every time, so the cart can never show a stale price,
// and the client never gets to tell the server what something costs.
async function hydrate(cart) {
  const items = cart?.items ?? [];
  if (!items.length) return { items: [], subtotal: 0, itemCount: 0 };

  const ids = items.map((i) => i.productId);
  // trusted(): a server-built operator; see filter-builder.js.
  const products = await Product.find({ _id: mongoose.trusted({ $in: ids }) })
    .select(PRODUCT_FIELDS)
    .lean();
  const byId = new Map(products.map((p) => [String(p._id), p]));

  const lines = [];
  for (const { productId, qty } of items) {
    const p = byId.get(String(productId));
    // A product deleted by an admin simply drops out of the cart view.
    if (!p) continue;
    lines.push({
      productId: p._id,
      name: p.name,
      slug: p.slug,
      brand: p.brand,
      image: p.images?.[0] ?? null,
      price: p.price,
      stock: p.stock,
      qty,
      lineTotal: p.price * qty,
      inStock: p.stock >= qty,
    });
  }
  return {
    items: lines,
    subtotal: lines.reduce((sum, l) => sum + l.lineTotal, 0),
    itemCount: lines.reduce((sum, l) => sum + l.qty, 0),
  };
}

export async function getCart(userId) {
  return hydrate(await Cart.findOne({ userId }).lean());
}

export async function setItem(userId, { productId, qty }) {
  if (qty === 0) {
    const cart = await Cart.findOneAndUpdate(
      { userId },
      { $pull: { items: { productId } } },
      { returnDocument: 'after' },
    ).lean();
    return hydrate(cart);
  }

  const product = await Product.findById(productId).select('stock').lean();
  if (!product) throw new AppError(404, 'NOT_FOUND', 'Product not found');
  if (product.stock < qty) {
    throw new AppError(409, 'OUT_OF_STOCK', `Only ${product.stock} left in stock`, {
      productId,
      available: product.stock,
    });
  }

  const cart = (await Cart.findOne({ userId })) ?? new Cart({ userId, items: [] });
  const line = cart.items.find((i) => String(i.productId) === productId);
  if (line) {
    line.qty = qty;
  } else {
    if (cart.items.length >= MAX_LINES) {
      throw new AppError(400, 'VALIDATION_ERROR', `A cart holds at most ${MAX_LINES} products`);
    }
    cart.items.push({ productId, qty });
  }
  await cart.save();
  return hydrate(cart.toObject());
}

export async function clearCart(userId) {
  await Cart.updateOne({ userId }, { $set: { items: [] } });
  return hydrate(null);
}
