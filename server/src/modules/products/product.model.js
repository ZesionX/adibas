import mongoose from 'mongoose';
import { CATEGORY_SLUGS } from '../../config/catalog.config.js';

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 200 },
    // Lowercased copy of name for the anchored prefix-search index
    // ({ nameLower: 1 }, created by scripts/indexes.js). Set by the pre('save')
    // hook below, and explicitly by the seed (insertMany skips save hooks).
    nameLower: { type: String },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, default: '', maxlength: 5000 },
    category: { type: String, required: true, enum: CATEGORY_SLUGS },
    brand: { type: String, required: true, trim: true },
    // Money is always an integer number of paise. Never floats.
    price: {
      type: Number,
      required: true,
      min: 0,
      validate: { validator: Number.isInteger, message: 'price must be an integer (paise)' },
    },
    rating: { type: Number, default: 0, min: 0, max: 5 },
    numReviews: { type: Number, default: 0, min: 0 },
    stock: {
      type: Number,
      required: true,
      min: 0,
      validate: { validator: Number.isInteger, message: 'stock must be an integer' },
    },
    attributes: {
      color: { type: String },
      size: { type: String },
    },
    images: [{ type: String }],
  },
  { timestamps: true },
);

// Mongoose 9 middleware: no next() callback; a sync function just returns.
productSchema.pre('save', function () {
  if (this.isModified('name') || this.nameLower == null) {
    this.nameLower = this.name.toLowerCase();
  }
});

// NOTE: only the unique slug index is declared in the schema. The compound
// catalog indexes live in scripts/indexes.js so the benchmark can measure the
// same queries with and without them.

export const Product = mongoose.model('Product', productSchema);
