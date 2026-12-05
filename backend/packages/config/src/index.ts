import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pino } from 'pino';
import { z } from 'zod';

const address = z.string().regex(/^0x[0-9a-fA-F]{40}$/);
const optionalAddress = z.preprocess((v) => (v === '' ? undefined : v), address.optional());

const base = {
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'silent']).default('info'),
  DATABASE_URL: z.string().min(1).default('postgresql://trove:trove@127.0.0.1:5432/trove'),
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(30).default(10),
  REDIS_URL: z.string().min(1).default('redis://127.0.0.1:6379'),
  CHAIN_ID: z.coerce
    .number()
    .refine((v) => v === 31337 || v === 11155111, 'Only Anvil or Sepolia')
    .default(31337),
};

const contracts = {
  ETHEREUM_RPC_URL: z.url().default('http://127.0.0.1:8545'),
  MARKETPLACE_CONTRACT_ADDRESS: optionalAddress,
  COLLECTION_FACTORY_ADDRESS: optionalAddress,
  DEPLOYMENT_START_BLOCK: z.preprocess(
    (v) => (v === '' ? undefined : v),
    z.coerce.number().int().min(0).optional(),
  ),
};

const storage = {
  STORAGE_PROVIDER: z.enum(['local', 'pinata']).default('local'),
  PINATA_JWT: z.string().optional(),
  IPFS_GATEWAY_URL: z.url().default('https://gateway.pinata.cloud'),
  // Absolute by default so the API and worker share one directory.
  LOCAL_STORAGE_DIR: z.string().default(join(tmpdir(), 'trove-ipfs')),
  MAX_UPLOAD_SIZE_MB: z.coerce.number().int().min(1).max(10).default(10),
};

export const apiEnvSchema = z.object({
  ...base,
  ...contracts,
  ...storage,
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  WEB_ORIGIN: z.url().default('http://localhost:3000'),
  SESSION_SECRET: z.string().min(32).default('local-development-only-secret-change-me'),
  SIWE_DOMAIN: z.string().default('localhost:3000'),
  SIWE_URI: z.url().default('http://localhost:3000'),
  UPLOAD_DAILY_QUOTA: z.coerce.number().int().min(1).default(50),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(0),
});

export const indexerEnvSchema = z.object({
  ...base,
  ...contracts,
  ETHEREUM_WS_RPC_URL: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z
      .url()
      .refine((url) => /^wss?:\/\//i.test(url), 'Expected a WebSocket URL')
      .optional(),
  ),
  INDEXER_POLL_INTERVAL_MS: z.coerce.number().int().min(100).default(4000),
  INDEXER_BLOCK_BATCH_SIZE: z.coerce.number().int().min(1).max(10000).default(500),
  INDEXER_CONFIRMATION_DEPTH: z.coerce.number().int().min(0).default(0),
  INDEXER_FINALITY_MODE: z.enum(['finalized', 'depth']).default('depth'),
  INDEXER_MAX_REORG_DEPTH: z.coerce.number().int().min(1).default(256),
});

export const workerEnvSchema = z.object({
  ...base,
  ...contracts,
  ...storage,
  WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(50).default(5),
  WORKER_OUTBOX_INTERVAL_MS: z.coerce.number().int().min(1000).default(1000),
  WORKER_RECONCILE_INTERVAL_MS: z.coerce.number().int().min(60_000).default(60_000),
});

export type ApiEnv = z.infer<typeof apiEnvSchema>;
export type IndexerEnv = z.infer<typeof indexerEnvSchema>;
export type WorkerEnv = z.infer<typeof workerEnvSchema>;

/** Fill contract settings from a deployment manifest, unless set explicitly. */
function withManifest(source: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  if (!source.DEPLOYMENT_MANIFEST) return source;
  const m = JSON.parse(readFileSync(source.DEPLOYMENT_MANIFEST, 'utf8')) as {
    chainId: number;
    factory: string;
    marketplace: string;
    startBlock: number;
  };
  if (m.chainId !== Number(source.CHAIN_ID ?? 31337))
    throw new Error('Manifest is for another chain');
  if (
    (source.COLLECTION_FACTORY_ADDRESS &&
      source.COLLECTION_FACTORY_ADDRESS.toLowerCase() !== m.factory?.toLowerCase()) ||
    (source.MARKETPLACE_CONTRACT_ADDRESS &&
      source.MARKETPLACE_CONTRACT_ADDRESS.toLowerCase() !== m.marketplace?.toLowerCase()) ||
    (source.DEPLOYMENT_START_BLOCK && Number(source.DEPLOYMENT_START_BLOCK) !== m.startBlock)
  ) {
    throw new Error('Explicit contract configuration disagrees with DEPLOYMENT_MANIFEST');
  }
  return {
    ...source,
    COLLECTION_FACTORY_ADDRESS: source.COLLECTION_FACTORY_ADDRESS || m.factory,
    MARKETPLACE_CONTRACT_ADDRESS: source.MARKETPLACE_CONTRACT_ADDRESS || m.marketplace,
    DEPLOYMENT_START_BLOCK: source.DEPLOYMENT_START_BLOCK || String(m.startBlock),
  };
}

/** Parse the environment and enforce rules that span several variables. */
export function loadEnv<T extends z.ZodType>(
  schema: T,
  source: NodeJS.ProcessEnv = process.env,
): z.infer<T> {
  const parsed = schema.safeParse(
    withManifest(source.PORT !== undefined ? { ...source, API_PORT: source.PORT } : source),
  );
  if (!parsed.success) {
    // Report names only, never values.
    const names = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment: ${names}`);
  }
  const env = parsed.data as Record<string, unknown>;
  if (env.STORAGE_PROVIDER === 'pinata' && !env.PINATA_JWT) {
    throw new Error('PINATA_JWT is required when STORAGE_PROVIDER=pinata');
  }
  if (
    env.NODE_ENV === 'production' &&
    String(env.SESSION_SECRET ?? '').startsWith('local-development')
  ) {
    throw new Error('SESSION_SECRET must be set in production');
  }
  if (env.NODE_ENV === 'production' && 'SESSION_SECRET' in env) {
    const web = new URL(String(env.WEB_ORIGIN));
    if (
      web.protocol !== 'https:' ||
      env.WEB_ORIGIN !== web.origin ||
      env.SIWE_URI !== web.origin ||
      env.SIWE_DOMAIN !== web.host
    ) {
      throw new Error(
        'Production WEB_ORIGIN and SIWE_URI must match the HTTPS frontend origin and SIWE_DOMAIN must match its host',
      );
    }
  }
  return parsed.data;
}

export function createLogger(name: string, level = process.env.LOG_LEVEL ?? 'info') {
  return pino({
    name,
    level,
    redact: [
      'req.headers.cookie',
      'req.headers.authorization',
      'res.headers["set-cookie"]',
      'req.headers["x-csrf-token"]',
    ],
  });
}
