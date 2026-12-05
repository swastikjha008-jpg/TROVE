import { troveNFTAbi, type TrovePublicClient } from '@trove/blockchain';
import { cacheVersionKey, type PrismaClient, type QueueName } from '@trove/database';
import { remoteMetadataSchema } from '@trove/shared';
import { PermanentStorageError, type StorageProvider } from '@trove/shared/storage';
import type { Redis } from 'ioredis';
import type { Address } from 'viem';

export interface Deps {
  db: PrismaClient;
  redis: Redis;
  storage: StorageProvider;
  client: TrovePublicClient;
  chainId: number;
  marketplace: string;
}

const MAX_METADATA_BYTES = 256 * 1024;

export async function processMetadata(
  deps: Deps,
  data: { nftId: string; tokenURI: string },
): Promise<void> {
  const { db, storage } = deps;
  let meta;
  try {
    const raw = await storage.get(data.tokenURI, MAX_METADATA_BYTES);
    let json: unknown;
    try {
      json = JSON.parse(raw.toString('utf8'));
    } catch {
      throw new PermanentStorageError('Metadata is not valid JSON');
    }
    const parsed = remoteMetadataSchema.safeParse(json);
    if (!parsed.success) throw new PermanentStorageError('Metadata does not match the schema');
    meta = parsed.data;
  } catch (error) {
    if (!(error instanceof PermanentStorageError)) throw error; // Transient: let BullMQ retry.
    await db.nFT.updateMany({ where: { id: data.nftId }, data: { metadataStatus: 'FAILED' } });
    return;
  }

  // Strip NUL characters, which PostgreSQL text cannot store.
  const clean = (s: string) => s.replaceAll('\u0000', '');
  const record = {
    name: clean(meta.name),
    description: clean(meta.description),
    category: meta.category ? clean(meta.category) : null,
    imageURI: meta.image,
    attributes: meta.attributes.map((a) => ({
      trait_type: clean(a.trait_type),
      value: clean(String(a.value)),
    })),
  };
  await db.$transaction(async (tx) => {
    await tx.tokenMetadata.upsert({
      where: { tokenURI: data.tokenURI },
      update: record,
      create: { tokenURI: data.tokenURI, ...record },
    });
    const nfts = await tx.nFT.findMany({
      where: { tokenURI: data.tokenURI },
      select: { id: true },
    });
    for (const { id } of nfts) {
      await tx.nFT.update({
        where: { id },
        data: {
          name: record.name,
          description: record.description,
          category: record.category,
          imageURI: record.imageURI,
          metadataStatus: 'READY',
        },
      });
      await tx.nFTTrait.deleteMany({ where: { nftId: id } });
      await tx.nFTTrait.createMany({
        data: record.attributes.map((a) => ({
          nftId: id,
          traitType: a.trait_type,
          value: a.value,
        })),
      });
    }
  });
  await deps.redis.incr(cacheVersionKey(deps.chainId));
}

/**
 * Read-only check of active listings against contract state. Only toggles `executable`,
 * which is reversible; listing status itself is owned by the indexer.
 */
export async function reconcileListings(deps: Deps, collection?: string): Promise<number> {
  const { db, client } = deps;
  const marketplace = deps.marketplace.toLowerCase() as Address;
  let cursor: string | undefined;
  let changed = 0;
  for (;;) {
    const rows = await db.listing.findMany({
      where: {
        chainId: deps.chainId,
        marketplaceAddress: marketplace,
        status: 'ACTIVE',
        ...(collection ? { nft: { collectionAddress: collection } } : {}),
      },
      include: { nft: true },
      orderBy: { id: 'asc' },
      take: 100,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    for (const row of rows) {
      const address = row.nft.collectionAddress as Address;
      const tokenId = BigInt(row.nft.tokenId.toFixed(0));
      const read = { address, abi: troveNFTAbi } as const;
      const [owner, version, approved, operator] = await Promise.all([
        client.readContract({ ...read, functionName: 'ownerOf', args: [tokenId] }),
        client.readContract({ ...read, functionName: 'ownershipVersion', args: [tokenId] }),
        client.readContract({ ...read, functionName: 'getApproved', args: [tokenId] }),
        client.readContract({
          ...read,
          functionName: 'isApprovedForAll',
          args: [row.sellerAddress as Address, marketplace],
        }),
      ]);
      const executable =
        owner.toLowerCase() === row.sellerAddress &&
        version === BigInt(row.ownershipVersion.toFixed(0)) &&
        (approved.toLowerCase() === marketplace || operator);
      if (executable !== row.executable) {
        await db.listing.update({ where: { id: row.id }, data: { executable } });
        changed++;
      }
    }
    if (rows.length < 100) break;
    cursor = rows.at(-1)!.id;
  }
  if (changed) await deps.redis.incr(cacheVersionKey(deps.chainId));
  return changed;
}

export async function refreshStats(deps: Deps): Promise<void> {
  const where = { chainId: deps.chainId };
  const [collections, nfts, sales] = await Promise.all([
    deps.db.collection.count({ where }),
    deps.db.nFT.count({ where }),
    deps.db.sale.count({ where }),
  ]);
  // A snapshot computed from scratch, so running it twice cannot double count.
  await deps.redis.set(
    `trove:${deps.chainId}:stats-snapshot`,
    JSON.stringify({ collections, nfts, sales, at: new Date().toISOString() }),
  );
}

export const processors: Record<
  QueueName,
  (deps: Deps, data: Record<string, string>) => Promise<unknown>
> = {
  'metadata-fetch': (d, data) => processMetadata(d, data as { nftId: string; tokenURI: string }),
  'metadata-retry': (d, data) => processMetadata(d, data as { nftId: string; tokenURI: string }),
  'collection-stats': (d) => refreshStats(d),
  'cache-invalidation': (d) => d.redis.incr(cacheVersionKey(d.chainId)),
  'listing-reconciliation': (d, data) => reconcileListings(d, data.collection),
};
