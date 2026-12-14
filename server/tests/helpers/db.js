// Each test file gets its own database on the shared replica set, so files
// can run in parallel without seeing each other's data.
import { inject } from 'vitest';
import mongoose from 'mongoose';
import { randomUUID } from 'node:crypto';
import { connectDB, disconnectDB } from '../../src/config/db.js';

export async function connectTestDB() {
  const dbName = `test_${randomUUID().slice(0, 8)}`;
  await connectDB(inject('mongoUri'), { dbName });
  // Build schema-level indexes before tests rely on them (unique email, etc.).
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
}

export async function clearDB() {
  const collections = await mongoose.connection.db.collections();
  await Promise.all(collections.map((c) => c.deleteMany({})));
}

export async function closeTestDB() {
  await mongoose.connection.dropDatabase();
  await disconnectDB();
}
