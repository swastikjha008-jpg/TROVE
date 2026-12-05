/** In-process API, indexer and worker tests against real PostgreSQL, Redis and Anvil. */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp, type Context } from '@trove/api';
import {
  makePublicClient,
  troveCollectionFactoryAbi as factoryAbi,
  troveNFTAbi as nftAbi,
  troveMarketplaceAbi as marketAbi,
} from '@trove/blockchain';
import { apiEnvSchema, createLogger, loadEnv } from '@trove/config';
import { createDb, createQueue, createRedis } from '@trove/database';
import { Indexer, ReorgTooDeepError } from '@trove/indexer';
import { LocalStorageProvider } from '@trove/shared/storage';
import {
  dispatchOutbox,
  processMetadata,
  reconcileListings,
  startWorkers,
  type Deps,
} from '@trove/worker';
import { QueueEvents } from 'bullmq';
import request from 'supertest';
import { parseEventLogs, type Address } from 'viem';
import { createSiweMessage } from 'viem/siwe';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  account,
  freshDatabase,
  ORIGIN,
  PNG,
  REDIS_URL,
  SECRET,
  startChain,
  until,
} from '../harness.js';

let chain: Awaited<ReturnType<typeof startChain>>;
let ctx: Context;
let indexer: Indexer;
let deps: Deps;
let app: ReturnType<typeof createApp>;
let collection: Address;
const dir = mkdtempSync(join(tmpdir(), 'trove-it-'));
const silent = { info: () => {}, warn: () => {} };

const indexerConfig = () => ({
  chainId: 31337,
  factory: chain.deployment.factory,
  marketplace: chain.deployment.marketplace,
  startBlock: BigInt(chain.deployment.startBlock),
  batchSize: 100,
  confirmationDepth: 0,
  finalityMode: 'depth' as const,
  maxReorgDepth: 64,
});
const send = async (who: number, req: object) =>
  chain.mined(await chain.wallet(who).writeContract(req as never));

beforeAll(async () => {
  chain = await startChain(8612);
  const DATABASE_URL = await freshDatabase('trove_integration');
  const env = loadEnv(apiEnvSchema, {
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    DATABASE_URL,
    REDIS_URL,
    SESSION_SECRET: SECRET,
    ETHEREUM_RPC_URL: chain.rpc,
    MARKETPLACE_CONTRACT_ADDRESS: chain.deployment.marketplace,
    COLLECTION_FACTORY_ADDRESS: chain.deployment.factory,
    UPLOAD_DAILY_QUOTA: '3',
  });
  const db = createDb(DATABASE_URL);
  const redis = createRedis(REDIS_URL);
  await until('redis', () => redis.ping());
  await redis.flushdb();
  const client = makePublicClient(31337, chain.rpc);
  const storage = new LocalStorageProvider(dir);
  ctx = { env, db, redis, storage, client, log: createLogger('test', 'silent') };
  app = createApp(ctx);
  indexer = new Indexer(db, client, indexerConfig(), silent);
  deps = { db, redis, storage, client, chainId: 31337, marketplace: chain.deployment.marketplace };

  const receipt = await send(2, {
    address: chain.deployment.factory,
    abi: factoryAbi,
    functionName: 'createCollection',
    args: ['Relics', 'REL', 'ipfs://c', 0n],
  });
  collection = parseEventLogs({
    abi: factoryAbi,
    logs: receipt.logs,
    eventName: 'CollectionCreated',
  })[0]!.args.collection;
  for (let i = 1; i <= 3; i++) {
    await send(2, {
      address: collection,
      abi: nftAbi,
      functionName: 'mint',
      args: [account(3).address, 'ipfs://localmock-missing'],
    });
  }
  await send(3, {
    address: collection,
    abi: nftAbi,
    functionName: 'setApprovalForAll',
    args: [chain.deployment.marketplace, true],
  });
  for (const [token, price] of [
    [1n, 300n],
    [2n, 100n],
    [3n, 200n],
  ]) {
    await send(3, {
      address: chain.deployment.marketplace,
      abi: marketAbi,
      functionName: 'listNFT',
      args: [collection, token, price],
    });
  }
  await indexer.syncToHead();
});

afterAll(async () => {
  await ctx?.db.$disconnect();
  ctx?.redis.disconnect();
  chain?.anvil.kill();
  rmSync(dir, { recursive: true, force: true });
});

async function signIn(
  who: number,
  overrides: Record<string, unknown> = {},
  agent = request.agent(app),
) {
  const nonce = (await agent.get('/api/v1/auth/nonce')).body.data.nonce as string;
  const message = createSiweMessage({
    address: account(who).address,
    chainId: 31337,
    domain: 'localhost:3000',
    uri: ORIGIN,
    version: '1',
    nonce,
    ...overrides,
  });
  const body = { message, signature: await account(who).signMessage({ message }) };
  const res = await agent.post('/api/v1/auth/verify').set('origin', ORIGIN).send(body);
  return { agent, res, body, csrf: res.body.data?.csrfToken as string };
}

describe('health and validation', () => {
  it('is live and ready with database and redis up', async () => {
    await request(app).get('/health/live').expect(200);
    const ready = await request(app).get('/health/ready').expect(200);
    expect(ready.body.data).toEqual({ database: 'up', redis: 'up' });
  });
  it('rejects bad input', async () => {
    for (const url of [
      '/api/v1/nfts?limit=101',
      '/api/v1/collections/nope',
      '/api/v1/marketplace/listings?minPrice=1.5',
      '/api/v1/nfts?cursor=zzz',
    ]) {
      expect((await request(app).get(url)).status, url).toBe(400);
    }
    await request(app).get('/api/v1/nothing').expect(404);
  });
  it('treats SQL-like search text as data', async () => {
    const res = await request(app)
      .get('/api/v1/nfts')
      .query({ q: `'; DROP TABLE "NFT"; --` })
      .expect(200);
    expect(res.body.data).toEqual([]);
    expect(await ctx.db.nFT.count()).toBe(3);
  });
  it('serves OpenAPI 3.1', async () => {
    const res = await request(app).get('/api/v1/openapi.json').expect(200);
    expect(res.body.openapi).toBe('3.1.0');
  });
});

describe('queries', () => {
  it('sorts by price and paginates with a cursor', async () => {
    const first = await request(app)
      .get('/api/v1/marketplace/listings?sort=price_asc&limit=2')
      .expect(200);
    const second = await request(app).get(
      `/api/v1/marketplace/listings?sort=price_asc&limit=2&cursor=${first.body.meta.nextCursor}`,
    );
    expect([...first.body.data, ...second.body.data].map((l) => l.priceWei)).toEqual([
      '100',
      '200',
      '300',
    ]);
    expect(second.body.meta.nextCursor).toBeNull();
  });
  it('filters by collection and price and reports the floor', async () => {
    const res = await request(app).get(
      `/api/v1/marketplace/listings?collection=${collection}&minPrice=150&maxPrice=250`,
    );
    expect(res.body.data).toHaveLength(1);
    const stats = await request(app).get(`/api/v1/collections/${collection}/stats`);
    expect(stats.body.data.floorPriceWei).toBe('100');
    expect(stats.body.data.totalVolumeWei).toBe('0');
  });
  it('still answers when the cache is unavailable', async () => {
    const dead = createRedis('redis://127.0.0.1:1');
    await request(createApp({ ...ctx, redis: dead }))
      .get('/api/v1/marketplace/stats')
      .expect(200);
    dead.disconnect();
  });
});

describe('authentication', () => {
  it('creates an HttpOnly session and blocks replay', async () => {
    const { res, body } = await signIn(3);
    expect(res.status).toBe(200);
    expect(String(res.headers['set-cookie'])).toMatch(/HttpOnly.*SameSite=Lax/);
    await request(app).post('/api/v1/auth/verify').set('origin', ORIGIN).send(body).expect(401);
  });
  it('rotates the seller session when the browser signs in as the buyer', async () => {
    const seller = await signIn(3);
    const oldCookie = seller.res.headers['set-cookie']?.[0]?.split(';')[0];
    if (!oldCookie) throw new Error('Seller session did not set a cookie');
    const buyer = await signIn(4, {}, seller.agent);
    expect(buyer.res.status).toBe(200);
    const session = await seller.agent.get('/api/v1/auth/me').expect(200);
    expect(session.body.data.walletAddress.toLowerCase()).toBe(account(4).address.toLowerCase());
    await request(app).get('/api/v1/auth/me').set('Cookie', oldCookie).expect(401);
  });
  it('rejects wrong domain, chain, expiry and signer', async () => {
    expect((await signIn(3, { domain: 'evil.example' })).res.status).toBe(401);
    expect((await signIn(3, { chainId: 1 })).res.status).toBe(401);
    expect((await signIn(3, { expirationTime: new Date(Date.now() - 1000) })).res.status).toBe(401);
    expect((await signIn(3, { address: account(4).address })).res.status).toBe(401);
  });
  it('enforces session, CSRF token, origin and expiry', async () => {
    await request(app).patch('/api/v1/users/me').send({ displayName: 'x' }).expect(401);
    const { agent, csrf } = await signIn(3);
    const patch = () => agent.patch('/api/v1/users/me').send({ displayName: 'Seller' });
    expect((await patch().set('origin', ORIGIN)).status).toBe(403);
    expect(
      (await patch().set('origin', 'http://evil.example').set('x-csrf-token', csrf)).status,
    ).toBe(403);
    expect((await patch().set('origin', ORIGIN).set('x-csrf-token', csrf)).status).toBe(200);
    await ctx.db.session.updateMany({ data: { expiresAt: new Date(0) } });
    await agent.get('/api/v1/auth/me').expect(401);
  });
  it('scopes favorites to their owner', async () => {
    const a = await signIn(3);
    const b = await signIn(4);
    const as = (s: typeof a, r: request.Test) =>
      r.set('origin', ORIGIN).set('x-csrf-token', s.csrf);
    const fav = await as(a, a.agent.post('/api/v1/favorites'))
      .send({ chainId: 31337, collection, tokenId: '1' })
      .expect(201);
    await as(b, b.agent.delete(`/api/v1/favorites/${fav.body.data.id}`)).expect(404);
    await as(a, a.agent.delete(`/api/v1/favorites/${fav.body.data.id}`)).expect(200);
  });
  it('validates uploads, handles provider failure and enforces the quota', async () => {
    const s = await signIn(5);
    const upload = (target = s, data = PNG, type = 'image/png', name = '../../x.png') =>
      target.agent
        .post('/api/v1/uploads/artwork')
        .set('origin', ORIGIN)
        .set('x-csrf-token', target.csrf)
        .attach('file', data, { filename: name, contentType: type });
    expect((await upload(s, Buffer.from('<svg onload=alert(1)>'), 'image/svg+xml')).status).toBe(
      415,
    );
    expect((await upload(s, Buffer.from('<html></html>'), 'image/png')).status).toBe(415);
    expect((await upload(s, Buffer.alloc(10 * 1024 * 1024 + 1))).status).toBe(413);
    const original = ctx.storage.put.bind(ctx.storage);
    ctx.storage.put = async () => Promise.reject(new Error('down'));
    expect((await upload()).status).toBe(502);
    ctx.storage.put = original;
    expect((await upload()).status).toBe(201);
    expect((await upload()).status).toBe(201);
    expect((await upload()).body.error.code).toBe('QUOTA_EXCEEDED');
  });
  it('rate-limits authentication', async () => {
    let last = 200;
    for (let i = 0; i < 40 && last !== 429; i++)
      last = (await request(app).get('/api/v1/auth/nonce')).status;
    expect(last).toBe(429);
  });
});

describe('indexer', () => {
  it('ignores an already processed event', async () => {
    const row = await ctx.db.blockchainEvent.findFirstOrThrow({
      where: { eventName: 'NFTListed' },
    });
    const event = { ...row, id: undefined, processedAt: undefined, canonical: undefined };
    const changed = await ctx.db.$transaction((tx) => indexer.ingest(tx, event as never));
    expect(changed).toBe(false);
    expect(await ctx.db.listing.count()).toBe(3);
  });
  it('rolls back the whole batch if a projection fails', async () => {
    const before = await ctx.db.blockchainEvent.count();
    const cursor = await ctx.db.indexerCursor.findFirstOrThrow();
    await send(2, {
      address: collection,
      abi: nftAbi,
      functionName: 'mint',
      args: [account(3).address, 'ipfs://localmock-four'],
    });
    const original = indexer.ingest.bind(indexer);
    indexer.ingest = async (tx, event) => {
      await original(tx, event);
      throw new Error('boom');
    };
    await expect(indexer.syncOnce()).rejects.toThrow('boom');
    indexer.ingest = original;
    expect(await ctx.db.blockchainEvent.count()).toBe(before);
    expect((await ctx.db.indexerCursor.findFirstOrThrow()).lastProcessedBlock).toBe(
      cursor.lastProcessedBlock,
    );
    await indexer.syncToHead();
    expect(await ctx.db.nFT.count()).toBe(4);
  });
  it('surfaces RPC failure without moving the cursor, then resumes after restart', async () => {
    const cursor = await ctx.db.indexerCursor.findFirstOrThrow();
    const broken = new Indexer(
      ctx.db,
      makePublicClient(31337, 'http://127.0.0.1:1'),
      indexerConfig(),
      silent,
    );
    await expect(broken.syncOnce()).rejects.toThrow();
    expect(await ctx.db.indexerCursor.findFirstOrThrow()).toEqual(cursor);
    await new Indexer(ctx.db, ctx.client, indexerConfig(), silent).syncToHead();
    expect(await ctx.db.listing.count()).toBe(3);
  });
  it('recovers when checkpoints are further apart than the reorg limit', async () => {
    await indexer.syncToHead();
    const wide = new Indexer(
      ctx.db,
      ctx.client,
      { ...indexerConfig(), maxReorgDepth: 2, batchSize: 8 },
      silent,
    );
    const snapshot = await chain.testClient.snapshot();
    await chain.testClient.mine({ blocks: 6 });
    await wide.syncOnce();
    await chain.testClient.revert({ id: snapshot });
    await chain.testClient.mine({ blocks: 7, interval: 3 });
    await wide.syncToHead();
    expect(await ctx.db.listing.count()).toBe(3);
  });
  it('stops when a reorganization exceeds the limit', async () => {
    const snapshot = await chain.testClient.snapshot();
    await chain.testClient.mine({ blocks: 6 });
    const strict = new Indexer(
      ctx.db,
      ctx.client,
      { ...indexerConfig(), maxReorgDepth: 2, batchSize: 1 },
      silent,
    );
    await strict.syncToHead();
    await chain.testClient.revert({ id: snapshot });
    await chain.testClient.mine({ blocks: 7, interval: 7 });
    await expect(strict.syncOnce()).rejects.toThrow(ReorgTooDeepError);
    await indexer.syncToHead();
  });
});

describe('worker', () => {
  it('marks revoked-approval listings as not executable, then restores them', async () => {
    const approve = (on: boolean) =>
      send(3, {
        address: collection,
        abi: nftAbi,
        functionName: 'setApprovalForAll',
        args: [chain.deployment.marketplace, on],
      });
    await approve(false);
    expect(await reconcileListings(deps)).toBe(3);
    expect(await reconcileListings(deps)).toBe(0);
    const stats = await request(app).get(`/api/v1/collections/${collection}/stats`);
    expect(stats.body.data.floorPriceWei).toBeNull();
    await approve(true);
    expect(await reconcileListings(deps)).toBe(3);
  });
  it('marks malformed metadata FAILED and retries transient errors', async () => {
    const nft = await ctx.db.nFT.findFirstOrThrow();
    const { cid } = await ctx.storage.put(Buffer.from('{"name": 5}'), 'm.json', 'application/json');
    await processMetadata(deps, { nftId: nft.id, tokenURI: `ipfs://${cid}` });
    expect((await ctx.db.nFT.findUniqueOrThrow({ where: { id: nft.id } })).metadataStatus).toBe(
      'FAILED',
    );
    await expect(
      processMetadata(deps, { nftId: nft.id, tokenURI: `ipfs://localmock-${'0'.repeat(64)}` }),
    ).rejects.toThrow();
  });
  it('delivers outbox rows once and retries a failing job with backoff', async () => {
    const connection = createRedis(REDIS_URL, true);
    const queue = createQueue('metadata-fetch', connection, 'retrytest');
    const events = new QueueEvents('metadata-fetch', {
      connection: { url: REDIS_URL },
      prefix: 'retrytest',
    });
    await events.waitUntilReady();
    let attempts = 0;
    const flaky = {
      ...deps,
      storage: {
        kind: 'local' as const,
        put: ctx.storage.put,
        get: async () => {
          attempts++;
          throw new Error('gateway down');
        },
      },
    };
    const runtime = await startWorkers(flaky, {
      redisUrl: REDIS_URL,
      concurrency: 1,
      prefix: 'retrytest',
      outboxIntervalMs: 3_600_000,
    });
    await queue.add(
      'metadata-fetch',
      { nftId: 'none', tokenURI: 'ipfs://x' },
      { jobId: 'flaky', attempts: 3, backoff: { type: 'exponential', delay: 50 } },
    );
    await until('retries', async () => (await queue.getFailedCount()) === 1);
    expect(attempts).toBe(3);

    const pending = await ctx.db.outboxJob.count({ where: { dispatchedAt: null } });
    expect(pending).toBeGreaterThan(0);
    while (await dispatchOutbox(ctx.db, runtime.queues));
    expect(await ctx.db.outboxJob.count({ where: { dispatchedAt: null } })).toBe(0);
    await events.close();
    await runtime.close();
    await queue.obliterate({ force: true });
    await queue.close();
    await connection.quit();
  });
});
