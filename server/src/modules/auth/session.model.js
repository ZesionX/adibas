import mongoose from 'mongoose';

// One document per refresh token. Only the SHA-256 hash of the token is stored.
const sessionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    // All tokens descended from one login share a familyId.
    familyId: { type: String, required: true },
    // TTL index: MongoDB deletes the document once expiresAt has passed.
    expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
    // Set when this token is rotated. A second use of a token with usedAt set
    // means it was stolen and replayed.
    usedAt: { type: Date, default: null },
    userAgent: { type: String, default: '' },
  },
  { timestamps: true },
);

export const Session = mongoose.model('Session', sessionSchema);
