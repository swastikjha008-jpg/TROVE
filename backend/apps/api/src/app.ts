import { randomUUID } from 'node:crypto';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import type { Context } from './context.js';
import { ApiError, errorHandler, ok } from './http.js';
import { rateLimit } from './middleware.js';
import { openApiDocument } from './openapi.js';
import { accountRoutes } from './routes/account.js';
import { authRoutes } from './routes/auth.js';
import { marketRoutes } from './routes/market.js';

const within = <T>(promise: Promise<T>, ms = 2000) =>
  Promise.race([
    promise,
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), ms).unref()),
  ]);

export function createApp(ctx: Context) {
  const app = express();
  app.set('trust proxy', ctx.env.TRUST_PROXY_HOPS);
  app.disable('x-powered-by');
  app.use(
    pinoHttp({
      logger: ctx.log,
      genReqId: (_req, res) => {
        const id = randomUUID();
        res.setHeader('x-request-id', id);
        return id;
      },
      // Query strings are not logged.
      serializers: {
        req: (r) => ({ id: r.id, method: r.method, url: String(r.url).split('?')[0] }),
      },
    }),
  );
  app.use(helmet());
  app.use(cors({ origin: new URL(ctx.env.WEB_ORIGIN).origin, credentials: true }));

  app.get('/health/live', (_req, res) => ok(res, { status: 'ok' }));
  app.get('/health/ready', async (_req, res) => {
    const check = (p: Promise<unknown>) =>
      within(p).then(
        () => 'up',
        () => 'down',
      );
    const [database, redis] = await Promise.all([
      check(ctx.db.$queryRaw`SELECT 1`),
      check(ctx.redis.ping()),
    ]);
    if (database === 'down' || redis === 'down') {
      return res.status(503).json({
        success: false,
        error: { code: 'NOT_READY', message: `database ${database}, redis ${redis}` },
      });
    }
    ok(res, { database, redis });
  });
  app.get('/api/v1/openapi.json', (_req, res) => res.json(openApiDocument()));

  app.use(express.json({ limit: '32kb' }));
  app.use(cookieParser());
  app.use('/api/', rateLimit(ctx, 'api', 300, 60));
  app.use('/api/v1/auth', authRoutes(ctx));
  app.use('/api/v1', accountRoutes(ctx));
  app.use('/api/v1', marketRoutes(ctx));
  app.use((_req, _res, next) => next(new ApiError(404, 'NOT_FOUND', 'Route not found')));
  app.use(errorHandler(ctx.log));
  return app;
}
