import mongoose from 'mongoose';

// Prices are never stored in the cart: they are read live from products.
const cartSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    items: [
      {
        _id: false,
        productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
        qty: { type: Number, required: true, min: 1, max: 10 },
      },
    ],
  },
  { timestamps: true },
);

export const Cart = mongoose.model('Cart', cartSchema);
