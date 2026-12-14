// The error handler in production mode: unknown errors become a generic 500
// with code INTERNAL and no message or stack from the server internals.
import { describe, it, expect, vi } from 'vitest';
import express from 'express';
import request from 'supertest';

vi.mock('../src/config/env.js', () => ({ env: { NODE_ENV: 'production' }, isProd: true }));
const { errorHandler } = await import('../src/middleware/errorHandler.js');
const { AppError } = await import('../src/utils/AppError.js');

const app = express();
app.get('/boom', () => {
  throw new Error('secret internal detail at /srv/app/db.js:42');
});
app.get('/async-boom', async () => {
  await Promise.resolve();
  throw new TypeError('cannot read properties of undefined');
});
app.get('/known', () => {
  throw new AppError(409, 'CONFLICT_X', 'A known conflict', { field: 'a' });
});
app.use(errorHandler);

describe('errorHandler in production', () => {
  it('hides the message and stack of unknown errors', async () => {
    const res = await request(app).get('/boom');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: { code: 'INTERNAL', message: 'Internal server error' } });
    expect(JSON.stringify(res.body)).not.toMatch(/secret|db\.js|stack/);
  });

  it('catches rejected promises from async handlers (Express 5)', async () => {
    const res = await request(app).get('/async-boom');
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('INTERNAL');
  });

  it('still returns AppError details as designed', async () => {
    const res = await request(app).get('/known');
    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: { code: 'CONFLICT_X', message: 'A known conflict', details: { field: 'a' } },
    });
  });
});
