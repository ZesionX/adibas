import { isProd } from '../../config/env.js';
import * as service from './auth.service.js';

// The refresh token travels only in this cookie: httpOnly (no JS access),
// SameSite=Strict (never sent cross-site), Secure in production, and scoped to
// /api/auth so it isn't attached to any other request.
const COOKIE = 'rt';
const cookieOptions = {
  httpOnly: true,
  sameSite: 'strict',
  secure: isProd,
  path: '/api/auth',
};

function setRefreshCookie(res, token) {
  res.cookie(COOKIE, token, { ...cookieOptions, maxAge: service.REFRESH_TOKEN_TTL_MS });
}

const userAgent = (req) => req.get('user-agent');

export async function register(req, res) {
  const { user, accessToken, refreshToken } = await service.register(
    req.valid.body,
    userAgent(req),
  );
  setRefreshCookie(res, refreshToken);
  res.status(201).json({ user, accessToken });
}

export async function login(req, res) {
  const { user, accessToken, refreshToken } = await service.login(req.valid.body, userAgent(req));
  setRefreshCookie(res, refreshToken);
  res.json({ user, accessToken });
}

export async function refresh(req, res) {
  try {
    const { accessToken, refreshToken } = await service.refresh(
      req.cookies?.[COOKIE],
      userAgent(req),
    );
    setRefreshCookie(res, refreshToken);
    res.json({ accessToken });
  } catch (err) {
    // A rejected refresh token is useless; tell the browser to drop it.
    res.clearCookie(COOKIE, cookieOptions);
    throw err;
  }
}

export async function logout(req, res) {
  await service.logout(req.cookies?.[COOKIE]);
  res.clearCookie(COOKIE, cookieOptions);
  res.status(204).end();
}

export async function me(req, res) {
  res.json({ user: await service.getMe(req.user.id) });
}
