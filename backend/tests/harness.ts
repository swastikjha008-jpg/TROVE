/** Shared setup for tests that need real PostgreSQL, Redis and Anvil. */
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { troveCollectionFactoryAbi, troveMarketplaceAbi, type Deployment } from '@trove/blockchain';
import pg from 'pg';
import {
  createPublicClient,
  createTestClient,
  createWalletClient,
  http,
  type Address,
  type Hex,
} from 'viem';
import { mnemonicToAccount } from 'viem/accounts';
import { foundry } from 'viem/chains';

const ADMIN_DB =
  process.env.TEST_ADMIN_DATABASE_URL ?? 'postgresql://trove:trove@127.0.0.1:5432/trove';
export const REDIS_URL = process.env.TEST_REDIS_URL ?? 'redis://127.0.0.1:6379/5';
export const SECRET = 'test-secret-test-secret-test-secret-123';
export const ORIGIN = 'http://localhost:3000';

const mnemonic = 'test test test test test test test test test test test junk'; // Public Anvil mnemonic
export const account = (i: number) => mnemonicToAccount(mnemonic, { addressIndex: i });

export async function sql(url: string, text: string) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    return await client.query(text);
  } finally {
    await client.end();
  }
}

export async function until<T>(
  what: string,
  fn: () => Promise<T | undefined | false | null>,
  ms = 45_000,
): Promise<T> {
  const end = Date.now() + ms;
  let last: unknown;
  while (Date.now() < end) {
    try {
      const value = await fn();
      if (value) return value;
    } catch (error) {
      last = error;
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for ${what}: ${String(last)}`);
}

export async function startChain(port: number) {
  const rpc = `http://127.0.0.1:${port}`;
  const anvil = spawn('anvil', ['--port', String(port), '--silent'], { stdio: 'ignore' });
  const publicClient = createPublicClient({
    chain: foundry,
    transport: http(rpc),
    cacheTime: 0,
    pollingInterval: 100,
  });
  const wallet = (i: number) =>
    createWalletClient({
      account: account(i),
      chain: foundry,
      transport: http(rpc),
      pollingInterval: 100,
    });
  const testClient = createTestClient({ chain: foundry, mode: 'anvil', transport: http(rpc) });
  const mined = async (hash: Address) => {
    const receipt = await publicClient.waitForTransactionReceipt({ hash });
    if (receipt.status !== 'success') throw new Error('transaction reverted');
    return receipt;
  };
  try {
    await until('anvil', () => publicClient.getBlockNumber().then(() => true));
    const bytecode = (contract: string): Hex =>
      JSON.parse(readFileSync(`packages/contracts/out/${contract}.sol/${contract}.json`, 'utf8'))
        .bytecode.object;
    const deployer = wallet(0);
    const admin = account(0).address;
    const feeRecipient = account(1).address;
    const factoryReceipt = await mined(
      await deployer.deployContract({
        abi: troveCollectionFactoryAbi,
        bytecode: bytecode('TroveCollectionFactory'),
      }),
    );
    const factory = factoryReceipt.contractAddress;
    if (!factory) throw new Error('Factory deploy did not return an address');
    const marketReceipt = await mined(
      await deployer.deployContract({
        abi: troveMarketplaceAbi,
        bytecode: bytecode('TroveMarketplace'),
        args: [factory, feeRecipient, admin],
      }),
    );
    const marketplace = marketReceipt.contractAddress;
    if (!marketplace) throw new Error('Marketplace deploy did not return an address');
    const deployment: Deployment = {
      chainId: foundry.id,
      factory,
      marketplace,
      startBlock: Number(factoryReceipt.blockNumber),
      feeRecipient,
      admin,
      transactions: [
        {
          contract: 'TroveCollectionFactory',
          hash: factoryReceipt.transactionHash,
          block: Number(factoryReceipt.blockNumber),
        },
        {
          contract: 'TroveMarketplace',
          hash: marketReceipt.transactionHash,
          block: Number(marketReceipt.blockNumber),
        },
      ],
    };
    return { rpc, anvil, publicClient, testClient, wallet, mined, deployment };
  } catch (error) {
    await stop(anvil);
    throw error;
  }
}

export async function freshDatabase(name: string) {
  await sql(ADMIN_DB, `DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
  await sql(ADMIN_DB, `CREATE DATABASE ${name}`);
  const url = new URL(ADMIN_DB);
  url.pathname = `/${name}`;
  execFileSync('node', ['packages/database/dist/migrate.js'], {
    env: { ...process.env, DATABASE_URL: url.href },
    stdio: 'pipe',
  });
  return url.href;
}

export function startService(app: 'api' | 'indexer' | 'worker', env: Record<string, string>) {
  const child = spawn('node', [`apps/${app}/dist/main.js`], {
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout.on('data', (d) => (output += d));
  child.stderr.on('data', (d) => (output += d));
  return { child, logs: () => output };
}

export async function stop(child: ChildProcess) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const gone = new Promise((r) => child.once('exit', r));
  child.kill('SIGTERM');
  const timer = setTimeout(() => child.kill('SIGKILL'), 8000);
  await gone;
  clearTimeout(timer);
}

/** fetch with a cookie jar and Origin header, standing in for a browser. */
export function browserFetch(): typeof fetch {
  let cookie = '';
  return async (input, init = {}) => {
    const headers = new Headers(init.headers);
    headers.set('origin', ORIGIN);
    if (cookie) headers.set('cookie', cookie);
    const res = await fetch(input, { ...init, headers });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0]!;
    return res;
  };
}

export const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
