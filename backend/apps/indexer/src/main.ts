import { assertChainId, chains, makePublicClient, type SupportedChainId } from '@trove/blockchain';
import { createLogger, indexerEnvSchema, loadEnv } from '@trove/config';
import { cacheVersionKey, createDb, createRedis } from '@trove/database';
import { setTimeout as sleep } from 'node:timers/promises';
import { createPublicClient, webSocket } from 'viem';
import { Indexer, ReorgTooDeepError } from './indexer.js';

const env = loadEnv(indexerEnvSchema);
const log = createLogger('indexer', env.LOG_LEVEL);
if (
  !env.COLLECTION_FACTORY_ADDRESS ||
  !env.MARKETPLACE_CONTRACT_ADDRESS ||
  env.DEPLOYMENT_START_BLOCK === undefined
) {
  throw new Error(
    'COLLECTION_FACTORY_ADDRESS, MARKETPLACE_CONTRACT_ADDRESS and DEPLOYMENT_START_BLOCK are required',
  );
}
const db = createDb(env.DATABASE_URL, env.DATABASE_POOL_MAX);
const redis = createRedis(env.REDIS_URL);
const client = makePublicClient(env.CHAIN_ID, env.ETHEREUM_RPC_URL);
const indexer = new Indexer(
  db,
  client,
  {
    chainId: env.CHAIN_ID,
    factory: env.COLLECTION_FACTORY_ADDRESS,
    marketplace: env.MARKETPLACE_CONTRACT_ADDRESS,
    startBlock: BigInt(env.DEPLOYMENT_START_BLOCK),
    batchSize: env.INDEXER_BLOCK_BATCH_SIZE,
    confirmationDepth: env.INDEXER_CONFIRMATION_DEPTH,
    finalityMode: env.INDEXER_FINALITY_MODE,
    maxReorgDepth: env.INDEXER_MAX_REORG_DEPTH,
  },
  log,
  () => redis.incr(cacheVersionKey(env.CHAIN_ID)),
);

const stop = new AbortController();
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => stop.abort());

let wake = new AbortController();
const watchClient = env.ETHEREUM_WS_RPC_URL
  ? createPublicClient({
      chain: chains[env.CHAIN_ID as SupportedChainId],
      transport: webSocket(env.ETHEREUM_WS_RPC_URL, {
        retryCount: 0,
        timeout: 5_000,
        reconnect: true,
      }),
    })
  : null;
let unwatch: (() => void) | undefined;
let retryWatchAt = 0;
let failures = 0;
let chainVerified = false;
while (!stop.signal.aborted) {
  wake = new AbortController();
  let delay = env.INDEXER_POLL_INTERVAL_MS;
  try {
    if (!chainVerified) {
      await assertChainId(client, env.CHAIN_ID);
      chainVerified = true;
    }
    if (watchClient && !unwatch && Date.now() >= retryWatchAt) {
      try {
        await assertChainId(watchClient, env.CHAIN_ID);
        let receivedHead = false;
        unwatch = watchClient.watchBlockNumber({
          onBlockNumber: () => {
            if (!receivedHead) log.info({}, 'received WebSocket block notification');
            receivedHead = true;
            wake.abort();
          },
          onError: () => {
            unwatch?.();
            unwatch = undefined;
            retryWatchAt = Date.now() + 30_000;
            log.warn({}, 'block subscription interrupted; continuing HTTP polling');
          },
        });
      } catch {
        retryWatchAt = Date.now() + 30_000;
        log.warn({}, 'block subscription unavailable; continuing HTTP polling');
      }
    }
    if (await indexer.syncOnce()) delay = 0;
    failures = 0;
  } catch (error) {
    if (error instanceof ReorgTooDeepError) {
      log.fatal({ error: error.message }, 'manual recovery required; stopping');
      process.exitCode = 1;
      break;
    }
    failures++;
    // Exponential backoff with jitter, capped at one minute. Covers RPC rate limits.
    delay = Math.min(60_000, 1000 * 2 ** Math.min(failures, 6)) * (0.5 + Math.random() / 2);
    log.error(
      { error: error instanceof Error ? error.name : 'UnknownError', failures },
      'sync failed',
    );
  }
  await sleep(delay, undefined, {
    signal: failures ? stop.signal : AbortSignal.any([stop.signal, wake.signal]),
  }).catch(() => {});
}
unwatch?.();
redis.disconnect();
await db.$disconnect();
log.info({}, 'indexer stopped');
