import { makePublicClient } from '@trove/blockchain';
import { apiEnvSchema, createLogger, loadEnv } from '@trove/config';
import { createDb, createRedis } from '@trove/database';
import { createStorage } from '@trove/shared/storage';
import { createApp } from './app.js';

const env = loadEnv(apiEnvSchema);
const log = createLogger('api', env.LOG_LEVEL);
const db = createDb(env.DATABASE_URL, env.DATABASE_POOL_MAX);
const redis = createRedis(env.REDIS_URL);
const app = createApp({
  env,
  db,
  redis,
  log,
  storage: createStorage(env),
  client: makePublicClient(env.CHAIN_ID, env.ETHEREUM_RPC_URL),
});
const server = app.listen(env.API_PORT, '0.0.0.0', () =>
  log.info({ port: env.API_PORT }, 'api listening'),
);
server.requestTimeout = 60_000;

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    server.close(async () => {
      await db.$disconnect();
      redis.disconnect();
      process.exit(0);
    });
  });
}
