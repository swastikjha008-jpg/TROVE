import { randomBytes } from 'node:crypto';
import { verifyBodySchema } from '@trove/shared';
import { Router } from 'express';
import { isAddressEqual, recoverMessageAddress, type Hex } from 'viem';
import { generateSiweNonce, parseSiweMessage, validateSiweMessage } from 'viem/siwe';
import type { Context } from '../context.js';
import { ApiError, ok, parse } from '../http.js';
import {
  csrfFor,
  hmac,
  rateLimit,
  readSession,
  requireAuth,
  requireOrigin,
  SESSION_COOKIE,
} from '../middleware.js';

const NONCE_TTL = 300;
const SESSION_TTL_MS = 7 * 24 * 3600 * 1000;
const invalid = (why: string) => new ApiError(401, 'SIWE_INVALID', why);

export function authRoutes(ctx: Context) {
  const router = Router();
  const { env } = ctx;
  const cookie = {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    path: '/',
  } as const;
  router.use(rateLimit(ctx, 'auth', 30, 60, true));

  router.get('/nonce', async (_req, res) => {
    const nonce = generateSiweNonce();
    await ctx.redis.set(`trove:siwe:${nonce}`, '1', 'EX', NONCE_TTL);
    res.setHeader('cache-control', 'no-store');
    ok(res, { nonce, expiresInSeconds: NONCE_TTL });
  });

  // EOA signatures only. ERC-1271 contract wallets are deferred.
  router.post('/verify', requireOrigin(ctx), async (req, res) => {
    const { message, signature } = parse(verifyBodySchema, req.body);
    const siwe = parseSiweMessage(message);
    const { address, nonce, issuedAt, expirationTime } = siwe;
    if (!address || !nonce || !issuedAt || siwe.version !== '1') throw invalid('Malformed message');
    if (siwe.chainId !== env.CHAIN_ID) throw invalid('Wrong chain ID');
    if (siwe.uri !== env.SIWE_URI) throw invalid('Wrong URI');
    if (!validateSiweMessage({ message: siwe, domain: env.SIWE_DOMAIN })) {
      throw invalid('Wrong domain, expired or not yet valid');
    }
    if (Math.abs(Date.now() - issuedAt.getTime()) > NONCE_TTL * 1000)
      throw invalid('Message is too old');
    if (expirationTime && expirationTime <= new Date()) throw invalid('Message expired');
    let signer;
    try {
      signer = await recoverMessageAddress({ message, signature: signature as Hex });
    } catch {
      throw invalid('Bad signature');
    }
    if (!isAddressEqual(signer, address)) throw invalid('Signature does not match address');
    // GETDEL is atomic, so a nonce can be used exactly once even under concurrency.
    if ((await ctx.redis.getdel(`trove:siwe:${nonce}`)) === null)
      throw invalid('Unknown or used nonce');

    const walletAddress = address.toLowerCase();
    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
    const previousToken: unknown = req.cookies?.[SESSION_COOKIE];
    await ctx.db.$transaction(async (tx) => {
      const user = await tx.user.upsert({
        where: { walletAddress },
        update: {},
        create: { walletAddress },
      });
      await tx.session.deleteMany({ where: { userId: user.id, expiresAt: { lt: new Date() } } });
      if (typeof previousToken === 'string' && /^[0-9a-f]{64}$/.test(previousToken)) {
        await tx.session.deleteMany({
          where: { sessionTokenHash: hmac(env.SESSION_SECRET, previousToken) },
        });
      }
      await tx.session.create({
        data: { userId: user.id, sessionTokenHash: hmac(env.SESSION_SECRET, token), expiresAt },
      });
    });
    res.cookie(SESSION_COOKIE, token, { ...cookie, expires: expiresAt });
    res.setHeader('cache-control', 'no-store');
    ok(res, { walletAddress: address, csrfToken: csrfFor(env.SESSION_SECRET, token) });
  });

  router.get('/me', async (req, res) => {
    const auth = await readSession(ctx, req);
    if (!auth) throw new ApiError(401, 'UNAUTHENTICATED', 'Sign in required');
    res.setHeader('cache-control', 'no-store');
    ok(res, {
      walletAddress: auth.walletAddress,
      csrfToken: csrfFor(env.SESSION_SECRET, auth.token),
    });
  });

  router.post('/logout', requireAuth(ctx), async (req, res) => {
    await ctx.db.session.deleteMany({ where: { id: req.auth!.sessionId } });
    res.clearCookie(SESSION_COOKIE, cookie);
    ok(res, { loggedOut: true });
  });

  return router;
}
