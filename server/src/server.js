import { env } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { createApp } from './app.js';

await connectDB(env.MONGO_URI);
const app = createApp();
const server = app.listen(env.PORT, () => {
  console.log(`API listening on port ${env.PORT}`);
});

// Graceful shutdown: stop accepting connections, let in-flight requests finish,
// then close the Mongo connection.
function shutdown(signal) {
  console.log(`${signal} received, shutting down`);
  server.close(async () => {
    await disconnectDB();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
