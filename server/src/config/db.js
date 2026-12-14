import mongoose from 'mongoose';

// Second layer of NoSQL-injection defense (the first is Zod validation on every
// route): Mongoose wraps any query-filter object containing a `$` key in $eq,
// so { email: { $ne: null } } becomes a literal match instead of an operator.
mongoose.set('sanitizeFilter', true);
// Unknown fields in query filters throw instead of being silently dropped.
mongoose.set('strictQuery', true);

export async function connectDB(uri, options = {}) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 30_000, ...options });
  return mongoose.connection;
}

export async function disconnectDB() {
  await mongoose.disconnect();
}

export function dbState() {
  // 1 = connected
  return mongoose.connection.readyState === 1 ? 'up' : 'down';
}
