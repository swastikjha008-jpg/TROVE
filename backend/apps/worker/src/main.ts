import { makePublicClient } from '@trove/blockchain';
import { createLogger, loadEnv, workerEnvSchema } from '@trove/config';
import { createDb, createRedis } from '@trove/database';
import { createStorage } from '@trove/shared/storage';
import { startWorkers } from './runtime.js';

const env = loadEnv(workerEnvSchema);
const log = createLogger('worker', env.LOG_LEVEL);
if (!env.MARKETPLACE_CONTRACT_ADDRESS) throw new Error('MARKETPLACE_CONTRACT_ADDRESS is required');

const db = createDb(env.DATABASE_URL, env.DATABASE_POOL_MAX);
const redis = createRedis(env.REDIS_URL, true);
const runtime = await startWorkers(
  {
    db,
    redis,
    storage: createStorage(env),
    client: makePublicClient(env.CHAIN_ID, env.ETHEREUM_RPC_URL),
    chainId: env.CHAIN_ID,
    marketplace: env.MARKETPLACE_CONTRACT_ADDRESS,
  },
  {
    redisUrl: env.REDIS_URL,
    concurrency: env.WORKER_CONCURRENCY,
    outboxIntervalMs: env.WORKER_OUTBOX_INTERVAL_MS,
    reconcileIntervalMs: env.WORKER_RECONCILE_INTERVAL_MS,
    onError: (m) => log.error({ error: m }),
  },
);
log.info({}, 'worker started');

let closing = false;
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, async () => {
    if (closing) return;
    closing = true;
    await runtime.close();
    await redis.quit();
    await db.$disconnect();
    log.info({}, 'worker stopped');
    process.exit(0);
  });
}
