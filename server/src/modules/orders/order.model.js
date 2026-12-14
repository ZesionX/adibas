import mongoose from 'mongoose';

export const ORDER_STATUSES = ['placed', 'shipped', 'delivered', 'cancelled'];

const orderSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // Snapshot taken inside the order transaction: later product edits or
    // deletes don't change what the customer bought or paid.
    items: [
      {
        _id: false,
        productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
        name: { type: String, required: true },
        price: { type: Number, required: true }, // paise, at time of order
        qty: { type: Number, required: true, min: 1 },
      },
    ],
    subtotal: { type: Number, required: true, min: 0 }, // paise
    shippingAddress: {
      line1: { type: String, required: true },
      city: { type: String, required: true },
      state: { type: String, required: true },
      pincode: { type: String, required: true },
    },
    status: { type: String, enum: ORDER_STATUSES, default: 'placed' },
  },
  { timestamps: true },
);

orderSchema.index({ userId: 1, createdAt: -1 }); // my orders, newest first
orderSchema.index({ status: 1, createdAt: -1 }); // admin list filtered by status

export const Order = mongoose.model('Order', orderSchema);
