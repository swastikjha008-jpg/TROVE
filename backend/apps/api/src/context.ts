import type { TrovePublicClient } from '@trove/blockchain';
import type { ApiEnv } from '@trove/config';
import { cacheVersionKey, type PrismaClient } from '@trove/database';
import type { StorageProvider } from '@trove/shared/storage';
import type { Redis } from 'ioredis';
import type { Logger } from 'pino';

export interface Context {
  env: ApiEnv;
  db: PrismaClient;
  redis: Redis;
  storage: StorageProvider;
  client: TrovePublicClient;
  log: Logger;
}

/** Read-through cache that degrades to a direct query when Redis is unavailable. */
export async function cached<T>(
  ctx: Context,
  key: string,
  ttlSeconds: number,
  load: () => Promise<T>,
): Promise<T> {
  let fullKey: string | undefined;
  try {
    const version = (await ctx.redis.get(cacheVersionKey(ctx.env.CHAIN_ID))) ?? '0';
    fullKey = `trove:${ctx.env.CHAIN_ID}:v${version}:${key}`;
    const hit = await ctx.redis.get(fullKey);
    if (hit) return JSON.parse(hit) as T;
  } catch {
    fullKey = undefined;
  }
  const value = await load();
  if (fullKey)
    await ctx.redis.set(fullKey, JSON.stringify(value), 'EX', ttlSeconds).catch(() => {});
  return value;
}
