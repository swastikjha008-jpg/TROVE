import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Request, RequestHandler } from 'express';
import type { Context } from './context.js';
import { ApiError } from './http.js';

export const SESSION_COOKIE = 'trove_session';

declare module 'express-serve-static-core' {
  interface Request {
    auth?: { userId: string; walletAddress: string; sessionId: string; token: string };
  }
}

export const hmac = (secret: string, value: string) =>
  createHmac('sha256', secret).update(value).digest('hex');
export const csrfFor = (secret: string, token: string) => hmac(secret, `csrf:${token}`);

/** Fixed-window limiter in Redis, shared across API instances. */
export function rateLimit(
  ctx: Context,
  name: string,
  limit: number,
  windowSeconds: number,
  failClosed = false,
): RequestHandler {
  return async (req, res, next) => {
    const slot = Math.floor(Date.now() / 1000 / windowSeconds);
    const key = `trove:rl:${name}:${req.ip}:${slot}`;
    let count: number;
    try {
      count = await ctx.redis.incr(key);
      if (count === 1) await ctx.redis.expire(key, windowSeconds);
    } catch {
      return next(
        failClosed ? new ApiError(503, 'UNAVAILABLE', 'Temporarily unavailable') : undefined,
      );
    }
    if (count > limit) {
      res.setHeader('retry-after', String(windowSeconds));
      return next(new ApiError(429, 'RATE_LIMITED', 'Too many requests'));
    }
    next();
  };
}

export async function readSession(ctx: Context, req: Request) {
  const token: unknown = req.cookies?.[SESSION_COOKIE];
  if (typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token)) return undefined;
  const session = await ctx.db.session.findUnique({
    where: { sessionTokenHash: hmac(ctx.env.SESSION_SECRET, token) },
    include: { user: true },
  });
  if (!session || session.expiresAt <= new Date()) return undefined;
  return {
    userId: session.userId,
    walletAddress: session.user.walletAddress,
    sessionId: session.id,
    token,
  };
}

export const requireOrigin =
  (ctx: Context): RequestHandler =>
  (req, _res, next) => {
    const expected = new URL(ctx.env.WEB_ORIGIN).origin;
    next(
      req.get('origin') === expected
        ? undefined
        : new ApiError(403, 'BAD_ORIGIN', 'Origin not allowed'),
    );
  };

/** Authentication, plus Origin and CSRF token checks on state-changing methods. */
export const requireAuth =
  (ctx: Context): RequestHandler =>
  async (req, res, next) => {
    const auth = await readSession(ctx, req);
    if (!auth) throw new ApiError(401, 'UNAUTHENTICATED', 'Sign in required');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      if (req.get('origin') !== new URL(ctx.env.WEB_ORIGIN).origin) {
        throw new ApiError(403, 'BAD_ORIGIN', 'Origin not allowed');
      }
      const sent = Buffer.from(req.get('x-csrf-token') ?? '');
      const expected = Buffer.from(csrfFor(ctx.env.SESSION_SECRET, auth.token));
      if (sent.length !== expected.length || !timingSafeEqual(sent, expected)) {
        throw new ApiError(403, 'CSRF_FAILED', 'Missing or invalid CSRF token');
      }
    }
    req.auth = auth;
    res.setHeader('cache-control', 'no-store');
    next();
  };
