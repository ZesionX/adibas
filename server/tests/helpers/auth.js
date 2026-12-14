import request from 'supertest';
import bcrypt from 'bcrypt';
import { User } from '../../src/modules/auth/user.model.js';
import { signAccessToken } from '../../src/modules/auth/auth.service.js';

let counter = 0;

// Returns the raw value of the rt cookie from a response, or undefined.
export function getRefreshCookie(res) {
  const header = [res.headers['set-cookie'] ?? []].flat().find((c) => c.startsWith('rt='));
  if (!header) return undefined;
  const value = header.split(';')[0].slice(3);
  return value || undefined;
}

export function rawSetCookie(res) {
  return [res.headers['set-cookie'] ?? []].flat().find((c) => c.startsWith('rt='));
}

export async function registerUser(app, overrides = {}) {
  counter += 1;
  const body = {
    name: 'Test User',
    email: `user${counter}-${Date.now()}@example.com`,
    password: 'password123',
    ...overrides,
  };
  const res = await request(app).post('/api/auth/register').send(body);
  return { res, body, accessToken: res.body.accessToken, rt: getRefreshCookie(res) };
}

// Creates a user directly in the DB (cheap bcrypt cost) and returns an access token.
export async function createUserWithToken(role = 'user') {
  counter += 1;
  const user = await User.create({
    name: `${role} ${counter}`,
    email: `${role}${counter}-${Date.now()}@example.com`,
    passwordHash: await bcrypt.hash('password123', 4),
    role,
  });
  return { user, token: signAccessToken(user) };
}
