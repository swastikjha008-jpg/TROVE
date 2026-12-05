import {
  troveCollectionFactoryAbi,
  troveMarketplaceAbi,
  troveNFTAbi,
  type TrovePublicClient,
} from '@trove/blockchain';
import type { Prisma, PrismaClient } from '@trove/database';
import { parseEventLogs, type Address, type Log } from 'viem';
import { applyEvent, enqueue, type IndexedEvent } from './projections.js';

export interface IndexerConfig {
  chainId: number;
  factory: string;
  marketplace: string;
  startBlock: bigint;
  batchSize: number;
  confirmationDepth: number;
  finalityMode: 'finalized' | 'depth';
  maxReorgDepth: number;
}
interface Logger {
  info(o: object, m?: string): void;
  warn(o: object, m?: string): void;
}

const STREAM = 'marketplace';
const TX_OPTIONS = { timeout: 120_000, maxWait: 10_000 };

export class ReorgTooDeepError extends Error {}

export class Indexer {
  private batch: number;
  private readonly factory: Address;
  private readonly marketplace: Address;

  constructor(
    private readonly db: PrismaClient,
    private readonly client: TrovePublicClient,
    private readonly config: IndexerConfig,
    private readonly log: Logger,
    private readonly invalidateCache?: () => Promise<unknown>,
  ) {
    this.batch = config.batchSize;
    this.factory = config.factory.toLowerCase() as Address;
    this.marketplace = config.marketplace.toLowerCase() as Address;
  }

  private cursor(client: Prisma.TransactionClient | PrismaClient = this.db) {
    return client.indexerCursor.findUnique({
      where: { chainId_stream: { chainId: this.config.chainId, stream: STREAM } },
    });
  }

  private async lock(tx: Prisma.TransactionClient) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${727100}::int, ${this.config.chainId}::int)`;
  }

  private async blockHash(blockNumber: bigint, head?: bigint): Promise<string | null> {
    head ??= await this.client.getBlockNumber();
    if (blockNumber > head) return null;
    return (await this.client.getBlock({ blockNumber })).hash;
  }

  private async boundary(head: bigint): Promise<bigint> {
    if (this.config.finalityMode === 'finalized') {
      return (await this.client.getBlock({ blockTag: 'finalized' })).number!;
    }
    return head - BigInt(this.config.confirmationDepth);
  }

  /** Process at most one block range. Returns false when caught up. */
  async syncOnce(): Promise<boolean> {
    const started = performance.now();
    const head = await this.client.getBlockNumber();
    let cursor = await this.cursor();
    if (cursor && cursor.lastProcessedBlock >= this.config.startBlock) {
      if (
        (await this.blockHash(cursor.lastProcessedBlock, head)) !== cursor.lastProcessedBlockHash
      ) {
        await this.recover(cursor.lastProcessedBlock, cursor.lastProcessedBlockHash);
        cursor = await this.cursor();
      }
    }
    const from = cursor ? cursor.lastProcessedBlock + 1n : this.config.startBlock;
    const limit = await this.boundary(head);
    if (from > limit) {
      if (cursor && cursor.chainHead !== head)
        await this.db.indexerCursor.update({ where: { id: cursor.id }, data: { chainHead: head } });
      return false;
    }
    const to = from + BigInt(this.batch) - 1n < limit ? from + BigInt(this.batch) - 1n : limit;

    let events: IndexedEvent[];
    let endHash: string;
    try {
      endHash = (await this.client.getBlock({ blockNumber: to })).hash;
      events = await this.fetchEvents(from, to);
      if ((await this.client.getBlock({ blockNumber: to })).hash !== endHash) {
        throw new Error('Chain changed while reading logs');
      }
    } catch (error) {
      this.batch = Math.max(1, Math.floor(this.batch / 2));
      throw error;
    }

    const changed = await this.db.$transaction(async (tx) => {
      await this.lock(tx);
      const current = await this.cursor(tx);
      if (
        current?.lastProcessedBlock !== cursor?.lastProcessedBlock ||
        current?.lastProcessedBlockHash !== cursor?.lastProcessedBlockHash
      ) {
        throw new Error('Cursor moved: another indexer is running');
      }
      let changed = false;
      for (const event of events) changed = (await this.ingest(tx, event)) || changed;
      const checkpoints = new Map(events.map((e) => [e.blockNumber, e.blockHash]));
      checkpoints.set(to, endHash);
      for (const [blockNumber, blockHash] of checkpoints) {
        await tx.blockCheckpoint.upsert({
          where: { chainId_blockNumber: { chainId: this.config.chainId, blockNumber } },
          update: { blockHash },
          create: { chainId: this.config.chainId, blockNumber, blockHash },
        });
      }
      await this.saveCursor(tx, to, endHash, head);
      if (changed) await this.enqueueRefresh(tx, endHash);
      return changed;
    }, TX_OPTIONS);
    if (changed) await this.refreshCache();

    this.batch = Math.min(this.config.batchSize, this.batch * 2);
    this.log.info(
      {
        from: String(from),
        to: String(to),
        events: events.length,
        lag: String(head - to),
        eligibleLag: String(limit - to),
        processingMs: Math.round(performance.now() - started),
      },
      'indexed',
    );
    return to < limit;
  }

  async syncToHead(): Promise<void> {
    while (await this.syncOnce());
  }

  /** Persist and project one event exactly once. */
  async ingest(tx: Prisma.TransactionClient, event: IndexedEvent): Promise<boolean> {
    const key = { chainId: event.chainId, blockHash: event.blockHash, logIndex: event.logIndex };
    const existing = await tx.blockchainEvent.findUnique({
      where: { chainId_blockHash_logIndex: key },
    });
    if (existing?.canonical) return false;
    if (existing)
      await tx.blockchainEvent.update({ where: { id: existing.id }, data: { canonical: true } });
    else await tx.blockchainEvent.create({ data: event });
    await applyEvent(tx, event, this.marketplace);
    return true;
  }

  private async saveCursor(
    tx: Prisma.TransactionClient,
    block: bigint,
    hash: string,
    head: bigint,
  ) {
    const data = { lastProcessedBlock: block, lastProcessedBlockHash: hash, chainHead: head };
    await tx.indexerCursor.upsert({
      where: { chainId_stream: { chainId: this.config.chainId, stream: STREAM } },
      update: data,
      create: { chainId: this.config.chainId, stream: STREAM, ...data },
    });
  }

  private async enqueueRefresh(tx: Prisma.TransactionClient, hash: string) {
    const chainId = this.config.chainId;
    await enqueue(tx, 'cache-invalidation', `cache-${chainId}-${hash}`, { chainId });
    await enqueue(tx, 'collection-stats', `stats-${chainId}-${hash}`, { chainId });
  }

  private async refreshCache() {
    try {
      await this.invalidateCache?.();
    } catch {
      this.log.warn({}, 'immediate cache invalidation failed; the outbox will retry');
    }
  }

  private async fetchEvents(fromBlock: bigint, toBlock: bigint): Promise<IndexedEvent[]> {
    const [factoryRaw, marketRaw, known] = await Promise.all([
      this.client.getLogs({ address: this.factory, fromBlock, toBlock }),
      this.client.getLogs({ address: this.marketplace, fromBlock, toBlock }),
      this.db.collection.findMany({
        where: { chainId: this.config.chainId },
        select: { contractAddress: true },
      }),
    ]);
    const factoryLogs = parseEventLogs({ abi: troveCollectionFactoryAbi, logs: factoryRaw });
    // Collections created inside this range are included, so their events are never skipped.
    const addresses = [
      ...new Set([
        ...known.map((c) => c.contractAddress),
        ...factoryLogs.map((l) => l.args.collection.toLowerCase()),
      ]),
    ] as Address[];

    const nftRaw: Log[] = [];
    for (let i = 0; i < addresses.length; i += 100) {
      nftRaw.push(
        ...(await this.client.getLogs({
          address: addresses.slice(i, i + 100),
          fromBlock,
          toBlock,
        })),
      );
    }
    const nftLogs = parseEventLogs({ abi: troveNFTAbi, logs: nftRaw }).filter((l) =>
      ['Transfer', 'Approval', 'ApprovalForAll'].includes(l.eventName),
    );
    const marketLogs = parseEventLogs({
      abi: troveMarketplaceAbi,
      logs: marketRaw,
    });

    const blocks = new Map<bigint, { hash: string; timestamp: bigint }>();
    const events: IndexedEvent[] = [];
    for (const log of [...factoryLogs, ...nftLogs, ...marketLogs]) {
      const blockNumber = log.blockNumber!;
      let block = blocks.get(blockNumber);
      if (!block) {
        block = await this.client.getBlock({ blockNumber });
        blocks.set(blockNumber, block as { hash: string; timestamp: bigint });
      }
      if (block!.hash !== log.blockHash)
        throw new Error('Log does not belong to the canonical block');
      const payload: Record<string, string> = {};
      for (const [k, v] of Object.entries(log.args as Record<string, unknown>))
        payload[k] = String(v);
      if (log.eventName === 'Transfer' && /^0x0{40}$/.test(payload.from!)) {
        // Token URIs are immutable, so reading current state is safe.
        payload.tokenURI = await this.client.readContract({
          address: log.address,
          abi: troveNFTAbi,
          functionName: 'tokenURI',
          args: [BigInt(payload.tokenId!)],
        });
      }
      events.push({
        chainId: this.config.chainId,
        contractAddress: log.address.toLowerCase(),
        transactionHash: log.transactionHash!,
        blockHash: log.blockHash!,
        blockNumber,
        transactionIndex: log.transactionIndex!,
        logIndex: log.logIndex!,
        eventName: log.eventName,
        payload,
        blockTimestamp: new Date(Number(block!.timestamp) * 1000),
      });
    }
    return events.sort(
      (a, b) =>
        Number(a.blockNumber - b.blockNumber) ||
        a.transactionIndex - b.transactionIndex ||
        a.logIndex - b.logIndex,
    );
  }

  /** Rewind to the last checkpoint still on the canonical chain and rebuild projections. */
  private async recover(from: bigint, fromHash: string): Promise<void> {
    const chainId = this.config.chainId;
    // Checkpoints can be up to one batch apart, so the search window includes a batch.
    const floor = from - BigInt(this.config.maxReorgDepth + this.config.batchSize);
    const checkpoints = await this.db.blockCheckpoint.findMany({
      where: { chainId, blockNumber: { lte: from, gte: floor } },
      orderBy: { blockNumber: 'desc' },
    });
    let ancestor: { number: bigint; hash: string } | undefined;
    for (const c of checkpoints) {
      if ((await this.blockHash(c.blockNumber)) === c.blockHash) {
        ancestor = { number: c.blockNumber, hash: c.blockHash };
        break;
      }
    }
    if (!ancestor) {
      const beforeStart = this.config.startBlock - 1n;
      if (beforeStart < floor) {
        throw new ReorgTooDeepError(
          `No canonical checkpoint within ${this.config.maxReorgDepth} blocks of ${from}`,
        );
      }
      ancestor = { number: beforeStart < 0n ? -1n : beforeStart, hash: '' };
      if (ancestor.number >= 0n) ancestor.hash = (await this.blockHash(ancestor.number))!;
    }
    this.log.warn(
      { from: String(from), ancestor: String(ancestor.number) },
      'reorganization detected',
    );
    const head = await this.client.getBlockNumber();
    const { number, hash } = ancestor;

    await this.db.$transaction(async (tx) => {
      await this.lock(tx);
      const current = await this.cursor(tx);
      if (current?.lastProcessedBlock !== from || current.lastProcessedBlockHash !== fromHash) {
        throw new Error('Cursor moved before reorganization recovery');
      }
      await tx.blockchainEvent.updateMany({
        where: { chainId, blockNumber: { gt: number } },
        data: { canonical: false },
      });
      await tx.blockCheckpoint.deleteMany({ where: { chainId, blockNumber: { gt: number } } });
      await this.rebuild(tx);
      if (number < 0n) await tx.indexerCursor.deleteMany({ where: { chainId, stream: STREAM } });
      else await this.saveCursor(tx, number, hash, head);
      await this.enqueueRefresh(tx, `reorg-${hash}-${Date.now()}`);
      await enqueue(tx, 'listing-reconciliation', `reconcile-reorg-${Date.now()}`, {});
    }, TX_OPTIONS);
    await this.refreshCache();
  }

  /** Delete derived rows and replay canonical events. Off-chain tables are untouched. */
  async rebuild(tx: Prisma.TransactionClient): Promise<void> {
    const chainId = this.config.chainId;
    await tx.collection.deleteMany({ where: { chainId } }); // Cascades to NFTs, traits, listings, sales.
    let skip = 0;
    for (;;) {
      const rows = await tx.blockchainEvent.findMany({
        where: { chainId, canonical: true },
        orderBy: [{ blockNumber: 'asc' }, { transactionIndex: 'asc' }, { logIndex: 'asc' }],
        take: 500,
        skip,
      });
      for (const row of rows) {
        await applyEvent(tx, row as unknown as IndexedEvent, this.marketplace);
      }
      if (rows.length < 500) return;
      skip += rows.length;
    }
  }
}
