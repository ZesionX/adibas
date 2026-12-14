import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globalSetup: ['./tests/helpers/globalSetup.js'],
    // env.js validates these at import time; real values are irrelevant in tests.
    env: {
      NODE_ENV: 'test',
      PORT: '4000',
      MONGO_URI: 'mongodb://placeholder:27017/test',
      JWT_ACCESS_SECRET: 'test-secret-test-secret-test-secret-123',
      CLIENT_ORIGIN: 'http://localhost:5173',
      ADMIN_EMAIL: 'admin@test.local',
      ADMIN_PASSWORD: 'admin-password',
    },
    testTimeout: 30_000,
    hookTimeout: 120_000,
  },
});
