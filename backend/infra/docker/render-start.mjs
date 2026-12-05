import { spawn } from 'node:child_process';
import console from 'node:console';
import process from 'node:process';
import { clearTimeout, setTimeout } from 'node:timers';
import { URL } from 'node:url';
import {
  apiEnvSchema,
  indexerEnvSchema,
  loadEnv,
  workerEnvSchema,
} from '../../packages/config/dist/index.js';
import {
  deployMigrations,
  diagnoseMigrationConnection,
  migrationConnection,
} from './render-migrations.mjs';

const children = new Set();
const shutdownSignal = new globalThis.AbortController();
let stopping = false;
let killTimer;

function shutdown(exitCode) {
  if (stopping) return;
  stopping = true;
  shutdownSignal.abort();
  process.exitCode = exitCode;
  for (const child of children) child.kill('SIGTERM');
  if (children.size) {
    killTimer = setTimeout(() => {
      for (const child of children) child.kill('SIGKILL');
    }, 23_000);
  }
}

for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => shutdown(0));

function start(label, args, options = {}, onStart) {
  const child = spawn(process.execPath, args, { stdio: 'inherit', ...options });
  children.add(child);
  onStart?.(child);
  return new Promise((resolve) => {
    child.once('close', (code, signal) => {
      children.delete(child);
      if (!children.size) clearTimeout(killTimer);
      resolve({ code, signal });
    });
    child.once('error', () => console.error(`[render] Could not start ${label}`));
  });
}

try {
  if (process.argv.includes('--diagnose-migrations')) {
    const ok = await diagnoseMigrationConnection(migrationConnection(process.env.DATABASE_MIGRATION_URL));
    process.exitCode = ok ? 0 : 1;
  } else {
    await run();
  }
} catch (error) {
  if (!stopping) {
    console.error('[render] ' + error.message);
    shutdown(1);
  }
}

async function run() {
  const required = [
    'DATABASE_URL',
    'DATABASE_MIGRATION_URL',
    'REDIS_URL',
    'ETHEREUM_RPC_URL',
    'PINATA_JWT',
    'WEB_ORIGIN',
    'SIWE_URI',
    'SIWE_DOMAIN',
    'SESSION_SECRET',
  ];
  const missing = required.filter((name) => !process.env[name]?.trim());
  if (missing.length) throw new Error('Missing environment variables: ' + missing.join(', '));
  if (process.env.NODE_ENV !== 'production' || process.env.STORAGE_PROVIDER !== 'pinata') {
    throw new Error('Render requires production mode with Pinata storage');
  }
  const protocols = {
    DATABASE_URL: /^postgres(?:ql)?:\/\//,
    REDIS_URL: /^rediss?:\/\//,
    ETHEREUM_RPC_URL: /^https?:\/\//,
  };
  for (const [name, protocol] of Object.entries(protocols)) {
    try {
      const value = new URL(process.env[name]);
      if (!value.hostname || !protocol.test(value.href)) throw new Error();
    } catch {
      throw new Error(`Invalid URL for ${name}`);
    }
  }
  loadEnv(apiEnvSchema, { ...process.env, PORT: process.env.PORT ?? '10000' });
  const indexer = loadEnv(indexerEnvSchema);
  loadEnv(workerEnvSchema);
  if (
    indexer.DEPLOYMENT_START_BLOCK === undefined ||
    !indexer.MARKETPLACE_CONTRACT_ADDRESS ||
    !indexer.COLLECTION_FACTORY_ADDRESS
  ) {
    throw new Error('Missing deployment manifest contract configuration');
  }

  await deployMigrations(
    start,
    migrationConnection(process.env.DATABASE_MIGRATION_URL),
    () => stopping,
    shutdownSignal.signal,
  );
  if (!stopping) {
    console.info('[render] Database migrations verified');
    const serviceEnv = { ...process.env, PORT: process.env.PORT ?? '10000' };
    delete serviceEnv.DATABASE_MIGRATION_URL;
    for (const [name, heap] of [
      ['api', 96],
      ['indexer', 80],
      ['worker', 80],
    ]) {
      void start(name, [`--max-old-space-size=${heap}`, `apps/${name}/dist/main.js`], {
        env: serviceEnv,
      }).then(({ code, signal }) => {
        if (stopping) return;
        console.error(`[render] ${name} exited (${signal ?? code}); shutting down`);
        shutdown(1);
      });
    }
  }
}
