/** TROVE full marketplace lifecycle with API, indexer and worker running as real processes. */
import { rmSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTroveClient } from '@trove/api-client';
import {
  troveCollectionFactoryAbi as factoryAbi,
  troveMarketplaceAbi as marketAbi,
  troveNFTAbi as nftAbi,
} from '@trove/blockchain';
import { parseEther, parseEventLogs, type Address } from 'viem';
import { Redis } from 'ioredis';
import { createSiweMessage } from 'viem/siwe';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  account,
  browserFetch,
  freshDatabase,
  ORIGIN,
  PNG,
  REDIS_URL,
  SECRET,
  sql,
  startChain,
  startService,
  stop,
  until,
} from '../harness.js';

const ADMIN = 0,
  TREASURY = 1,
  CREATOR = 2,
  SELLER = 3,
  BUYER = 4;
const API = 'http://127.0.0.1:4611';
const PRICE = parseEther('0.001');

let chain: Awaited<ReturnType<typeof startChain>>;
let dbUrl: string;
let env: Record<string, string>;
let services: Record<'api' | 'indexer' | 'worker', ReturnType<typeof startService>>;
const storageDir = mkdtempSync(join(tmpdir(), 'trove-ipfs-'));
const client = createTroveClient(API, browserFetch());
let collection: Address;
let tokenId: bigint;
let listingId: bigint;
let metadataURI: string;

beforeAll(async () => {
  chain = await startChain(8611);
  dbUrl = await freshDatabase('trove_e2e');
  env = {
    NODE_ENV: 'test',
    LOG_LEVEL: 'info',
    DATABASE_URL: dbUrl,
    REDIS_URL,
    CHAIN_ID: '31337',
    ETHEREUM_RPC_URL: chain.rpc,
    ETHEREUM_WS_RPC_URL: chain.rpc.replace('http:', 'ws:'),
    API_PORT: '4611',
    WEB_ORIGIN: ORIGIN,
    SIWE_DOMAIN: 'localhost:3000',
    SIWE_URI: ORIGIN,
    SESSION_SECRET: SECRET,
    STORAGE_PROVIDER: 'local',
    LOCAL_STORAGE_DIR: storageDir,
    COLLECTION_FACTORY_ADDRESS: chain.deployment.factory,
    MARKETPLACE_CONTRACT_ADDRESS: chain.deployment.marketplace,
    DEPLOYMENT_START_BLOCK: String(chain.deployment.startBlock),
    INDEXER_POLL_INTERVAL_MS: '200',
  };
  await sql(dbUrl, 'SELECT 1');
  const redis = new Redis(REDIS_URL);
  await redis.flushdb();
  await redis.quit();
  services = {
    api: startService('api', env),
    indexer: startService('indexer', env),
    worker: startService('worker', env),
  };
  await until('api ready', async () => (await fetch(`${API}/health/ready`)).ok);
});

afterAll(async () => {
  if (services) {
    for (const s of Object.values(services)) {
      if (process.env.TROVE_SHOW_LOGS) console.log(s.logs().slice(-3000));
      await stop(s.child);
    }
  }
  chain?.anvil.kill();
  rmSync(storageDir, { recursive: true, force: true });
});

const send = async (who: number, request: object) =>
  chain.mined(await chain.wallet(who).writeContract(request as never));
const proceeds = (who: number) =>
  chain.publicClient.readContract({
    address: chain.deployment.marketplace,
    abi: marketAbi,
    functionName: 'proceeds',
    args: [account(who).address],
  });

describe('TROVE full marketplace lifecycle', () => {
  it('creates a collection that gets indexed', async () => {
    const receipt = await send(CREATOR, {
      address: chain.deployment.factory,
      abi: factoryAbi,
      functionName: 'createCollection',
      args: ['Etherborn', 'ETHB', 'ipfs://collection', 500n],
    });
    collection = parseEventLogs({
      abi: factoryAbi,
      logs: receipt.logs,
      eventName: 'CollectionCreated',
    })[0]!.args.collection;
    await until(
      'collection',
      async () => (await client.collections.get(collection)).name === 'Etherborn',
    );
  });

  it('authenticates the creator with SIWE and rejects replay', async () => {
    const { nonce } = await client.auth.nonce();
    const message = createSiweMessage({
      address: account(CREATOR).address,
      chainId: 31337,
      domain: 'localhost:3000',
      uri: ORIGIN,
      version: '1',
      nonce,
    });
    const signature = await account(CREATOR).signMessage({ message });
    await client.auth.verify(message, signature);
    expect((await client.auth.me()).walletAddress.toLowerCase()).toBe(
      account(CREATOR).address.toLowerCase(),
    );
    await expect(
      createTroveClient(API, browserFetch()).auth.verify(message, signature),
    ).rejects.toMatchObject({ code: 'SIWE_INVALID' });
  });

  it('uploads artwork and metadata through the local adapter', async () => {
    const art = await client.uploads.artwork(
      new Blob([new Uint8Array(PNG)], { type: 'image/png' }),
    );
    expect(art.uri).toMatch(/^ipfs:\/\/localmock-/);
    metadataURI = (
      await client.uploads.metadata({
        name: 'Etherborn #001',
        description: 'A relic.',
        image: art.uri,
        category: 'Art',
        attributes: [{ trait_type: 'Rarity', value: 'Legendary' }],
      })
    ).uri;
    expect(
      (await sql(dbUrl, `SELECT count(*)::int AS n FROM "Upload" WHERE status='STORED'`)).rows[0].n,
    ).toBe(2);
  });

  it('mints and exposes the NFT with processed metadata', async () => {
    const receipt = await send(CREATOR, {
      address: collection,
      abi: nftAbi,
      functionName: 'mint',
      args: [account(SELLER).address, metadataURI],
    });
    tokenId = parseEventLogs({ abi: nftAbi, logs: receipt.logs, eventName: 'Transfer' })[0]!.args
      .tokenId;
    const nft = await until('metadata', async () => {
      const n = await client.nfts.get(31337, collection, String(tokenId));
      return n.metadataStatus === 'READY' && n;
    });
    expect(nft.ownerAddress).toBe(account(SELLER).address);
    expect(nft.name).toBe('Etherborn #001');
    expect(
      (await client.nfts.list({ q: 'etherborn', trait: 'Rarity:Legendary', category: 'art' }))
        .items,
    ).toHaveLength(1);
  });

  it('lists the NFT', async () => {
    await send(SELLER, {
      address: collection,
      abi: nftAbi,
      functionName: 'approve',
      args: [chain.deployment.marketplace, tokenId],
    });
    const receipt = await send(SELLER, {
      address: chain.deployment.marketplace,
      abi: marketAbi,
      functionName: 'listNFT',
      args: [collection, tokenId, PRICE],
    });
    listingId = parseEventLogs({ abi: marketAbi, logs: receipt.logs, eventName: 'NFTListed' })[0]!
      .args.listingId;
    const found = await until(
      'listing',
      async () => (await client.marketplace.listings({ sort: 'price_asc' })).items[0],
    );
    expect(found.priceWei).toBe(String(PRICE));
  });

  it('sells the NFT and indexes the exact split', async () => {
    const purchase = {
      address: chain.deployment.marketplace,
      abi: marketAbi,
      functionName: 'buyNFT',
      args: [listingId, PRICE],
      value: PRICE,
    } as const;
    await expect(
      chain.publicClient.simulateContract({ ...purchase, account: account(SELLER).address }),
    ).rejects.toThrow('SelfPurchase');
    await send(BUYER, purchase);
    const minedAt = performance.now();
    await until(
      'sale',
      async () => (await client.marketplace.listing(String(listingId))).status === 'SOLD',
    );
    if (process.env.TROVE_SHOW_LOGS)
      console.log(
        'Anvil confirmed receipt to indexed API ms',
        Math.round(performance.now() - minedAt),
      );
    expect(services.indexer.logs()).toContain('received WebSocket block notification');
    await expect(
      chain.publicClient.simulateContract({ ...purchase, account: account(BUYER).address }),
    ).rejects.toThrow('ListingNotActive');
    expect((await client.nfts.get(31337, collection, String(tokenId))).ownerAddress).toBe(
      account(BUYER).address,
    );
    const sale = (
      await sql(
        dbUrl,
        `SELECT "priceWei"::text p, "marketplaceFeeWei"::text f, "royaltyWei"::text r FROM "Sale"`,
      )
    ).rows;
    expect(sale).toEqual([
      { p: String(PRICE), f: String(parseEther('0.000025')), r: String(parseEther('0.00005')) },
    ]);
    expect(await proceeds(SELLER)).toBe(parseEther('0.000925'));
    expect(await proceeds(CREATOR)).toBe(parseEther('0.00005'));
    expect(await proceeds(TREASURY)).toBe(parseEther('0.000025'));
    const owned = await client.users.owned(account(BUYER).address);
    expect(owned.items.map((item) => item.tokenId)).toContain(String(tokenId));
    await until(
      'stats',
      async () =>
        ((await client.marketplace.stats()) as { totalVolumeWei: string }).totalVolumeWei ===
        String(PRICE),
    );
    expect((await client.marketplace.trending())[0]?.volume24hWei).toBe(String(PRICE));
    expect(
      (await client.nfts.history(31337, collection, String(tokenId))).items.map((i) => i.type),
    ).toContain('NFTSold');
  });

  it('withdraws seller, creator and treasury proceeds', async () => {
    for (const who of [SELLER, CREATOR, TREASURY]) {
      const credit = await proceeds(who);
      const address = account(who).address;
      const before = await chain.publicClient.getBalance({ address });
      const receipt = await send(who, {
        address: chain.deployment.marketplace,
        abi: marketAbi,
        functionName: 'withdrawProceeds',
      });
      const after = await chain.publicClient.getBalance({ address });
      expect(after - before + receipt.gasUsed * receipt.effectiveGasPrice).toBe(credit);
      expect(await proceeds(who)).toBe(0n);
    }
    expect(await chain.publicClient.getBalance({ address: chain.deployment.marketplace })).toBe(0n);
    void ADMIN;
  });

  const counts = async () =>
    (
      await sql(
        dbUrl,
        `SELECT (SELECT count(*) FROM "Sale")::int s, (SELECT count(*) FROM "NFT")::int n, (SELECT count(*) FROM "Listing")::int l, (SELECT count(*) FROM "BlockchainEvent")::int e`,
      )
    ).rows[0];
  const synced = () =>
    until(
      'sync',
      async () =>
        (await client.blockchain.syncStatus()).indexedBlock ===
        String(await chain.publicClient.getBlockNumber()),
    );

  it('resumes after indexer and worker restart without duplicates', async () => {
    await synced();
    const before = await counts();
    await stop(services.indexer.child);
    await stop(services.worker.child);
    await chain.testClient.mine({ blocks: 3 });
    services.indexer = startService('indexer', env);
    services.worker = startService('worker', env);
    await synced();
    expect(await counts()).toEqual(before);
  });

  it('recovers from a chain reorganization', async () => {
    const favorite = await client.favorites.add(31337, collection, String(tokenId));
    const snapshot = await chain.testClient.snapshot();
    await send(BUYER, {
      address: collection,
      abi: nftAbi,
      functionName: 'transferFrom',
      args: [account(BUYER).address, account(ADMIN).address, tokenId],
    });
    await chain.testClient.mine({ blocks: 2 });
    const owner = async () =>
      (await client.nfts.get(31337, collection, String(tokenId))).ownerAddress;
    await until('orphan-to-be', async () => (await owner()) === account(ADMIN).address);

    await chain.testClient.revert({ id: snapshot });
    await send(BUYER, {
      address: collection,
      abi: nftAbi,
      functionName: 'transferFrom',
      args: [account(BUYER).address, account(CREATOR).address, tokenId],
    });
    await chain.testClient.mine({ blocks: 5 });
    await until('replay', async () => (await owner()) === account(CREATOR).address);
    await synced();

    const events = (
      await sql(
        dbUrl,
        `SELECT canonical, payload->>'to' AS "to" FROM "BlockchainEvent" WHERE "eventName"='Transfer'`,
      )
    ).rows as { canonical: boolean; to: string }[];
    expect(events.filter((e) => !e.canonical).map((e) => e.to)).toEqual([account(ADMIN).address]);
    expect((await counts()).s).toBe(1);
    expect((await client.favorites.list()).items.map((f) => f.id)).toContain(favorite.id);
    expect((await client.nfts.get(31337, collection, String(tokenId))).name).toBe('Etherborn #001');
    expect(services.indexer.logs()).toContain('reorganization detected');
  });
});
