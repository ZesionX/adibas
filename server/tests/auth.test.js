import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import express from 'express';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';
import { protect } from '../src/middleware/protect.js';
import { requireRole } from '../src/middleware/requireRole.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { Session } from '../src/modules/auth/session.model.js';
import { User } from '../src/modules/auth/user.model.js';
import { hashToken } from '../src/modules/auth/auth.service.js';
import { connectTestDB, closeTestDB } from './helpers/db.js';
import { registerUser, getRefreshCookie, rawSetCookie } from './helpers/auth.js';

// High limit so the suite isn't throttled; the rate-limit test builds its own app.
const app = createApp({ authRateLimit: 1000 });
const withRt = (req, rt) => req.set('Cookie', `rt=${rt}`);

describe('auth', () => {
  beforeAll(connectTestDB);
  afterAll(closeTestDB);

  describe('register', () => {
    it('creates a user, returns an access token and sets the rt cookie', async () => {
      const { res, body, rt } = await registerUser(app);
      expect(res.status).toBe(201);
      expect(res.body.user).toMatchObject({ name: body.name, email: body.email, role: 'user' });
      expect(res.body.user.passwordHash).toBeUndefined();
      expect(jwt.decode(res.body.accessToken)).toMatchObject({ role: 'user' });
      expect(rt).toBeTruthy();
      const cookie = rawSetCookie(res);
      expect(cookie).toMatch(/HttpOnly/i);
      expect(cookie).toMatch(/SameSite=Strict/i);
      expect(cookie).toMatch(/Path=\/api\/auth/);
    });

    it('stores a bcrypt hash with cost 12, never the password', async () => {
      const { body } = await registerUser(app);
      const user = await User.findOne({ email: body.email }).select('+passwordHash').lean();
      expect(user.passwordHash).toMatch(/^\$2b\$12\$/);
    });

    it('stores only the SHA-256 hash of the refresh token', async () => {
      const { res, rt } = await registerUser(app);
      const sessions = await Session.find({ userId: res.body.user._id }).lean();
      expect(sessions).toHaveLength(1);
      expect(sessions[0].tokenHash).toBe(hashToken(rt));
      expect(JSON.stringify(sessions)).not.toContain(rt);
    });

    it('lowercases the email and rejects a duplicate with 409 EMAIL_TAKEN', async () => {
      const { body } = await registerUser(app, { email: 'Dup@Example.com' });
      expect(body.email).toBe('Dup@Example.com');
      const again = await registerUser(app, { email: 'dup@example.com' });
      expect(again.res.status).toBe(409);
      expect(again.res.body.error.code).toBe('EMAIL_TAKEN');
    });

    it.each([
      [{ name: 'A', email: 'a@b.co', password: 'password123' }, 'name too short'],
      [{ name: 'x'.repeat(51), email: 'a@b.co', password: 'password123' }, 'name too long'],
      [{ name: 'Alice', email: 'not-an-email', password: 'password123' }, 'bad email'],
      [{ name: 'Alice', email: 'a@b.co', password: 'short' }, 'password < 8'],
      [{ name: 'Alice', email: 'a@b.co', password: 'password123', role: 'admin' }, 'extra field'],
    ])('returns 400 for %j (%s)', async (body) => {
      const res = await request(app).post('/api/auth/register').send(body);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('login', () => {
    it('returns the user and an access token and sets rt', async () => {
      const { body } = await registerUser(app);
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: body.email.toUpperCase(), password: body.password });
      expect(res.status).toBe(200);
      expect(res.body.user.email).toBe(body.email);
      expect(res.body.accessToken).toBeTruthy();
      expect(getRefreshCookie(res)).toBeTruthy();
    });

    it('returns 401 for a wrong password or unknown email, with the same message', async () => {
      const { body } = await registerUser(app);
      const wrong = await request(app)
        .post('/api/auth/login')
        .send({ email: body.email, password: 'wrong-password' });
      const unknown = await request(app)
        .post('/api/auth/login')
        .send({ email: 'nobody@example.com', password: 'whatever1' });
      expect(wrong.status).toBe(401);
      expect(unknown.status).toBe(401);
      expect(wrong.body.error).toEqual(unknown.body.error);
    });

    it('returns 400 for { "email": { "$ne": null } } (NoSQL injection)', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: { $ne: null }, password: { $ne: null } });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('refresh', () => {
    it('returns a new access token and a new rt cookie', async () => {
      const { rt } = await registerUser(app);
      const res = await withRt(request(app).post('/api/auth/refresh'), rt);
      expect(res.status).toBe(200);
      expect(res.body.accessToken).toBeTruthy();
      const next = getRefreshCookie(res);
      expect(next).toBeTruthy();
      expect(next).not.toBe(rt);
      // The new token works.
      const again = await withRt(request(app).post('/api/auth/refresh'), next);
      expect(again.status).toBe(200);
    });

    it('keeps the token family and marks the old session used', async () => {
      const { rt } = await registerUser(app);
      const res = await withRt(request(app).post('/api/auth/refresh'), rt);
      const oldS = await Session.findOne({ tokenHash: hashToken(rt) }).lean();
      const newS = await Session.findOne({ tokenHash: hashToken(getRefreshCookie(res)) }).lean();
      expect(oldS.usedAt).toBeInstanceOf(Date);
      expect(newS.usedAt).toBeNull();
      expect(newS.familyId).toBe(oldS.familyId);
    });

    it('reusing an old refresh token returns 401 and deletes all the user sessions', async () => {
      const { res: reg, rt, body } = await registerUser(app);
      // A second, unrelated session (another device).
      await request(app)
        .post('/api/auth/login')
        .send({ email: body.email, password: body.password });
      const rotated = await withRt(request(app).post('/api/auth/refresh'), rt);
      expect(await Session.countDocuments({ userId: reg.body.user._id })).toBe(3);

      const replay = await withRt(request(app).post('/api/auth/refresh'), rt);
      expect(replay.status).toBe(401);
      expect(replay.body.error.code).toBe('UNAUTHENTICATED');
      expect(await Session.countDocuments({ userId: reg.body.user._id })).toBe(0);

      // Even the legitimately rotated token is now dead.
      const after = await withRt(request(app).post('/api/auth/refresh'), getRefreshCookie(rotated));
      expect(after.status).toBe(401);
    });

    it('returns 401 without a cookie or with an unknown token', async () => {
      expect((await request(app).post('/api/auth/refresh')).status).toBe(401);
      const res = await withRt(request(app).post('/api/auth/refresh'), 'made-up-token');
      expect(res.status).toBe(401);
    });

    it('returns 401 for an expired session not yet removed by the TTL monitor', async () => {
      const { rt } = await registerUser(app);
      await Session.updateOne({ tokenHash: hashToken(rt) }, { $set: { expiresAt: new Date(0) } });
      const res = await withRt(request(app).post('/api/auth/refresh'), rt);
      expect(res.status).toBe(401);
    });
  });

  describe('logout', () => {
    it('deletes the session, clears the cookie and makes the token unusable', async () => {
      const { rt } = await registerUser(app);
      const res = await withRt(request(app).post('/api/auth/logout'), rt);
      expect(res.status).toBe(204);
      expect(rawSetCookie(res)).toMatch(/rt=;/);
      expect(await Session.exists({ tokenHash: hashToken(rt) })).toBeNull();
      const again = await withRt(request(app).post('/api/auth/refresh'), rt);
      expect(again.status).toBe(401);
    });

    it('returns 204 even without a cookie', async () => {
      expect((await request(app).post('/api/auth/logout')).status).toBe(204);
    });
  });

  describe('GET /api/auth/me and protect', () => {
    it('returns the current user for a valid token', async () => {
      const { accessToken, body } = await registerUser(app);
      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${accessToken}`);
      expect(res.status).toBe(200);
      expect(res.body.user.email).toBe(body.email);
      expect(res.body.user.passwordHash).toBeUndefined();
    });

    it('returns 401 UNAUTHENTICATED without a token or with a bad one', async () => {
      const none = await request(app).get('/api/auth/me');
      expect(none.status).toBe(401);
      expect(none.body.error.code).toBe('UNAUTHENTICATED');
      const bad = await request(app).get('/api/auth/me').set('Authorization', 'Bearer abc.def.ghi');
      expect(bad.body.error.code).toBe('UNAUTHENTICATED');
      const forged = jwt.sign({ sub: '1', role: 'admin' }, 'some-other-secret-some-other-secret');
      const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${forged}`);
      expect(res.body.error.code).toBe('UNAUTHENTICATED');
    });

    it('returns 401 TOKEN_EXPIRED for an expired token', async () => {
      const expired = jwt.sign(
        { sub: '507f1f77bcf86cd799439011', role: 'user' },
        process.env.JWT_ACCESS_SECRET,
        { expiresIn: -10 },
      );
      const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${expired}`);
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('TOKEN_EXPIRED');
    });

    it('rejects an unsigned (alg: none) token', async () => {
      const none = jwt.sign({ sub: '1', role: 'admin' }, null, { algorithm: 'none' });
      const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${none}`);
      expect(res.status).toBe(401);
    });
  });

  describe('requireRole', () => {
    // A minimal app with an admin-only route (admin routes arrive in M6).
    const roleApp = express();
    roleApp.get('/admin-only', protect, requireRole('admin'), (_req, res) =>
      res.json({ ok: true }),
    );
    roleApp.use(errorHandler);

    it('returns 403 FORBIDDEN for a user token on an admin route', async () => {
      const { accessToken } = await registerUser(app);
      const res = await request(roleApp)
        .get('/admin-only')
        .set('Authorization', `Bearer ${accessToken}`);
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('allows an admin token', async () => {
      const { res: reg } = await registerUser(app);
      await User.updateOne({ _id: reg.body.user._id }, { $set: { role: 'admin' } });
      // The role is read from the DB at login, so a fresh login token carries it.
      const login = await request(app)
        .post('/api/auth/login')
        .send({ email: reg.body.user.email, password: 'password123' });
      const res = await request(roleApp)
        .get('/admin-only')
        .set('Authorization', `Bearer ${login.body.accessToken}`);
      expect(res.status).toBe(200);
    });
  });

  describe('rate limiting', () => {
    it('allows 10 login requests per minute per IP, then returns 429 RATE_LIMITED', async () => {
      const limited = createApp(); // default limit of 10
      const statuses = [];
      for (let i = 0; i < 11; i++) {
        const res = await request(limited)
          .post('/api/auth/login')
          .send({ email: 'x@example.com', password: '' }); // 400, but still counted
        statuses.push(res.status);
      }
      expect(statuses.slice(0, 10).every((s) => s === 400)).toBe(true);
      expect(statuses[10]).toBe(429);
      const res = await request(limited).post('/api/auth/login').send({});
      expect(res.body.error.code).toBe('RATE_LIMITED');
    });
  });
});
