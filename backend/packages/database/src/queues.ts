import { Queue } from 'bullmq';
import { Redis } from 'ioredis';

export const QUEUES = [
  'metadata-fetch',
  'metadata-retry',
  'collection-stats',
  'cache-invalidation',
  'listing-reconciliation',
] as const;
export type QueueName = (typeof QUEUES)[number];

/** Chain-aware cache version. Bumping it invalidates every cached query for that chain. */
export const cacheVersionKey = (chainId: number) => `trove:${chainId}:cache-version`;

export function createRedis(url: string, forBull = false): Redis {
  const redis = new Redis(
    url,
    forBull
      ? { maxRetriesPerRequest: null }
      : { maxRetriesPerRequest: 1, enableOfflineQueue: false, lazyConnect: false },
  );
  redis.on('error', () => {}); // Callers handle command failures; avoid unhandled error events.
  return redis;
}

export function createQueue(name: QueueName, connection: Redis, prefix = 'trove'): Queue {
  return new Queue(name, {
    connection,
    prefix,
    defaultJobOptions: {
      attempts: 5,
      backoff: { type: 'exponential', delay: 2000 },
      removeOnComplete: true,
      removeOnFail: false,
    },
  });
}
