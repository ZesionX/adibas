// Authentication: short-lived access tokens plus stored, rotated refresh tokens.
//
// Access token: JWT (HS256) with { sub: userId, role }, valid 15 minutes. The
// client keeps it in memory only. Stateless: the trade-off is that it stays
// valid for up to 15 minutes after logout.
//
// Refresh token: 48 random bytes, sent only as the httpOnly `rt` cookie, valid
// 7 days. The database stores only its SHA-256 hash. SHA-256 (not bcrypt) is
// enough because the token is long and random, so it can't be brute-forced;
// bcrypt would add cost for nothing.
//
// Rotation: every refresh marks the presented token used and issues a new one
// in the same family. Presenting an already-used token means it was copied and
// replayed (theft), so every session of that user is revoked.
import crypto from 'node:crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import { User } from './user.model.js';
import { Session } from './session.model.js';

export const BCRYPT_COST = 12;
export const ACCESS_TOKEN_TTL = '15m';
export const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

// Compared against when the email doesn't exist, so a login for an unknown
// email takes as long as one with a wrong password (no user enumeration by timing).
const DUMMY_HASH = bcrypt.hashSync('timing-equalizer-password', BCRYPT_COST);

const unauthenticated = (message = 'Not authenticated') =>
  new AppError(401, 'UNAUTHENTICATED', message);

export function publicUser(u) {
  return { _id: u._id, name: u.name, email: u.email, role: u.role, createdAt: u.createdAt };
}

export function signAccessToken(user) {
  return jwt.sign({ sub: String(user._id), role: user.role }, env.JWT_ACCESS_SECRET, {
    algorithm: 'HS256',
    expiresIn: ACCESS_TOKEN_TTL,
  });
}

// Throws jsonwebtoken's TokenExpiredError / JsonWebTokenError; protect.js maps them.
export function verifyAccessToken(token) {
  return jwt.verify(token, env.JWT_ACCESS_SECRET, { algorithms: ['HS256'] });
}

export function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

// Creates a session document and returns the raw token (never stored).
async function createSession(userId, familyId, userAgent) {
  const token = crypto.randomBytes(48).toString('base64url');
  await Session.create({
    userId,
    tokenHash: hashToken(token),
    familyId,
    expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
    userAgent: (userAgent ?? '').slice(0, 200),
  });
  return token;
}

async function issueTokens(user, userAgent, familyId = crypto.randomUUID()) {
  const refreshToken = await createSession(user._id, familyId, userAgent);
  return { user: publicUser(user), accessToken: signAccessToken(user), refreshToken };
}

export async function register({ name, email, password }, userAgent) {
  if (await User.exists({ email })) {
    throw new AppError(409, 'EMAIL_TAKEN', 'An account with this email already exists');
  }
  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  let user;
  try {
    user = await User.create({ name, email, passwordHash, role: 'user' });
  } catch (err) {
    // Two registrations racing past the exists() check: the unique index decides.
    if (err.code === 11000) {
      throw new AppError(409, 'EMAIL_TAKEN', 'An account with this email already exists');
    }
    throw err;
  }
  return issueTokens(user, userAgent);
}

// Login starts a new token family.
export async function login({ email, password }, userAgent) {
  const user = await User.findOne({ email }).select('+passwordHash');
  const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok) throw unauthenticated('Invalid email or password');
  return issueTokens(user, userAgent);
}

export async function refresh(rawToken, userAgent) {
  if (!rawToken) throw unauthenticated('No refresh token');
  const session = await Session.findOne({ tokenHash: hashToken(rawToken) });

  // Unknown, or expired but not yet removed by the TTL monitor (runs every ~60s).
  if (!session || session.expiresAt <= new Date()) throw unauthenticated('Invalid refresh token');

  // Mark used atomically: the filter on usedAt: null means only one request
  // can ever rotate a given token, even if two arrive at the same instant.
  const claimed = await Session.findOneAndUpdate(
    { _id: session._id, usedAt: null },
    { $set: { usedAt: new Date() } },
  );

  if (!claimed) {
    // Reuse of a rotated token: assume theft and revoke every session of this user.
    await Session.deleteMany({ userId: session.userId });
    throw unauthenticated('Refresh token reuse detected; all sessions revoked');
  }

  // Re-read the user so a role change or deleted account takes effect.
  const user = await User.findById(session.userId);
  if (!user) throw unauthenticated('User no longer exists');

  const refreshToken = await createSession(user._id, session.familyId, userAgent);
  return { accessToken: signAccessToken(user), refreshToken };
}

export async function logout(rawToken) {
  if (rawToken) await Session.deleteOne({ tokenHash: hashToken(rawToken) });
}

export async function getMe(userId) {
  const user = await User.findById(userId);
  if (!user) throw unauthenticated('User no longer exists');
  return publicUser(user);
}
