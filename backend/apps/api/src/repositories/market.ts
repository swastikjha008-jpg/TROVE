import type { Prisma } from '@trove/database';
import type { ListingQuery, NftQuery } from '@trove/shared';
import type { Context } from '../context.js';
import { DATE_CURSOR, decodeCursor, encodeCursor, WEI_CURSOR } from '../http.js';
import { collectionDto, listingDto, nftDto } from './dto.js';

function page<T>(rows: T[], limit: number, cursorOf: (row: T) => [string, string]) {
  const items = rows.slice(0, limit);
  const nextCursor = rows.length > limit ? encodeCursor(...cursorOf(items.at(-1)!)) : null;
  return { items, nextCursor };
}

function nftFilter(
  chainId: number,
  q: Partial<Omit<NftQuery, 'sort' | 'limit' | 'cursor'>>,
): Prisma.NFTWhereInput {
  const and: Prisma.NFTWhereInput[] = [{ chainId }];
  if (q.q) and.push({ name: { contains: q.q, mode: 'insensitive' } });
  if (q.collection) and.push({ collectionAddress: q.collection });
  if (q.collectionName)
    and.push({ collection: { name: { contains: q.collectionName, mode: 'insensitive' } } });
  if (q.category) and.push({ category: { equals: q.category, mode: 'insensitive' } });
  if (q.creator) and.push({ creatorAddress: q.creator });
  if (q.owner) and.push({ ownerAddress: q.owner });
  if (q.trait) {
    const at = q.trait.indexOf(':');
    and.push({
      traits: { some: { traitType: q.trait.slice(0, at), value: q.trait.slice(at + 1) } },
    });
  }
  return { AND: and };
}

export async function listNfts(ctx: Context, q: NftQuery) {
  const field = q.sort === 'recently_sold' ? 'lastSoldAt' : 'mintedAt';
  const and: Prisma.NFTWhereInput[] = [nftFilter(ctx.env.CHAIN_ID, q)];
  if (field === 'lastSoldAt') and.push({ lastSoldAt: { not: null } });
  if (q.cursor) {
    const c = decodeCursor(q.cursor, DATE_CURSOR);
    const at = new Date(c.value);
    and.push({ OR: [{ [field]: { lt: at } }, { [field]: at, id: { lt: c.id } }] });
  }
  const rows = await ctx.db.nFT.findMany({
    where: { AND: and },
    orderBy: [{ [field]: 'desc' }, { id: 'desc' }],
    take: q.limit + 1,
  });
  const { items, nextCursor } = page(rows, q.limit, (r) => [r[field]!.toISOString(), r.id]);
  return { items: items.map(nftDto), nextCursor };
}

export async function listListings(ctx: Context, q: ListingQuery) {
  const and: Prisma.ListingWhereInput[] = [
    { chainId: ctx.env.CHAIN_ID, status: q.status },
    { nft: nftFilter(ctx.env.CHAIN_ID, q) },
  ];
  // Listings that cannot currently execute are never reported as active.
  if (q.status === 'ACTIVE') and.push({ executable: true });
  if (q.seller) and.push({ sellerAddress: q.seller });
  if (q.minPrice) and.push({ priceWei: { gte: q.minPrice } });
  if (q.maxPrice) and.push({ priceWei: { lte: q.maxPrice } });

  const byPrice = q.sort !== 'recent';
  const direction = q.sort === 'price_asc' ? 'asc' : 'desc';
  const op = direction === 'asc' ? 'gt' : 'lt';
  if (q.cursor) {
    const c = decodeCursor(q.cursor, byPrice ? WEI_CURSOR : DATE_CURSOR);
    const field = byPrice ? 'priceWei' : 'createdAt';
    const value = byPrice ? c.value : new Date(c.value);
    and.push({ OR: [{ [field]: { [op]: value } }, { [field]: value, id: { [op]: c.id } }] });
  }
  const rows = await ctx.db.listing.findMany({
    where: { AND: and },
    include: { nft: true },
    orderBy: [{ [byPrice ? 'priceWei' : 'createdAt']: direction }, { id: direction }],
    take: q.limit + 1,
  });
  const { items, nextCursor } = page(rows, q.limit, (r) => [
    byPrice ? r.priceWei.toFixed(0) : r.createdAt.toISOString(),
    r.id,
  ]);
  return { items: items.map(listingDto), nextCursor };
}

export async function listCollections(
  ctx: Context,
  limit: number,
  cursor?: string,
  creator?: string,
) {
  const and: Prisma.CollectionWhereInput[] = [
    { chainId: ctx.env.CHAIN_ID, ...(creator ? { creatorAddress: creator } : {}) },
  ];
  if (cursor) {
    const c = decodeCursor(cursor, DATE_CURSOR);
    const at = new Date(c.value);
    and.push({ OR: [{ createdAt: { lt: at } }, { createdAt: at, id: { lt: c.id } }] });
  }
  const rows = await ctx.db.collection.findMany({
    where: { AND: and },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: limit + 1,
  });
  const { items, nextCursor } = page(rows, limit, (r) => [r.createdAt.toISOString(), r.id]);
  return { items: items.map(collectionDto), nextCursor };
}

export async function activity(
  ctx: Context,
  limit: number,
  cursor?: string,
  extra?: Prisma.BlockchainEventWhereInput,
) {
  const and: Prisma.BlockchainEventWhereInput[] = [
    {
      chainId: ctx.env.CHAIN_ID,
      canonical: true,
      eventName: {
        in: [
          'Transfer',
          'NFTListed',
          'ListingPriceUpdated',
          'ListingCancelled',
          'ListingInvalidated',
          'NFTSold',
        ],
      },
    },
  ];
  if (extra) and.push(extra);
  if (cursor) {
    const c = decodeCursor(cursor, WEI_CURSOR);
    const block = BigInt(c.value);
    and.push({
      OR: [
        { blockNumber: { lt: block } },
        { blockNumber: block, logIndex: { lt: Number(c.id) || 0 } },
      ],
    });
  }
  const rows = await ctx.db.blockchainEvent.findMany({
    where: { AND: and },
    orderBy: [{ blockNumber: 'desc' }, { logIndex: 'desc' }],
    take: limit + 1,
  });
  const { items, nextCursor } = page(rows, limit, (r) => [
    String(r.blockNumber),
    String(r.logIndex),
  ]);
  return {
    items: items.map((e) => ({
      type: e.eventName,
      contractAddress: e.contractAddress,
      transactionHash: e.transactionHash,
      blockNumber: String(e.blockNumber),
      logIndex: e.logIndex,
      data: e.payload as Record<string, unknown>,
      timestamp: e.blockTimestamp.toISOString(),
    })),
    nextCursor,
  };
}
