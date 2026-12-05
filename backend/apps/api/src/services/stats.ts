import type { Context } from '../context.js';
import { collectionDto, listingDto } from '../repositories/dto.js';

export async function marketplaceStats(ctx: Context) {
  const chainId = ctx.env.CHAIN_ID;
  const active = { chainId, status: 'ACTIVE', executable: true };
  const [collections, nfts, activeListings, volume, owners, recent] = await Promise.all([
    ctx.db.collection.count({ where: { chainId } }),
    ctx.db.nFT.count({ where: { chainId } }),
    ctx.db.listing.count({ where: active }),
    ctx.db.sale.aggregate({ where: { chainId }, _sum: { priceWei: true }, _count: true }),
    ctx.db.nFT.groupBy({ by: ['ownerAddress'], where: { chainId } }),
    ctx.db.sale.findMany({
      where: { chainId },
      orderBy: { createdAt: 'desc' },
      take: 5,
      include: { listing: { include: { nft: true } } },
    }),
  ]);
  return {
    totalCollections: collections,
    totalNfts: nfts,
    activeListings,
    totalSales: volume._count,
    totalVolumeWei: volume._sum.priceWei?.toFixed(0) ?? '0',
    uniqueOwners: owners.length,
    recentSales: recent.map((s) => ({
      priceWei: s.priceWei.toFixed(0),
      buyerAddress: s.buyerAddress,
      transactionHash: s.transactionHash,
      createdAt: s.createdAt.toISOString(),
      listing: listingDto(s.listing),
    })),
  };
}

export async function collectionStats(ctx: Context, address: string) {
  const chainId = ctx.env.CHAIN_ID;
  const nft = { chainId, collectionAddress: address };
  const [nfts, owners, floor, listed, sales] = await Promise.all([
    ctx.db.nFT.count({ where: nft }),
    ctx.db.nFT.groupBy({ by: ['ownerAddress'], where: nft }),
    ctx.db.listing.aggregate({
      where: { status: 'ACTIVE', executable: true, nft },
      _min: { priceWei: true },
    }),
    ctx.db.listing.count({ where: { status: 'ACTIVE', executable: true, nft } }),
    ctx.db.sale.aggregate({ where: { listing: { nft } }, _sum: { priceWei: true }, _count: true }),
  ]);
  return {
    totalNfts: nfts,
    uniqueOwners: owners.length,
    activeListings: listed,
    floorPriceWei: floor._min.priceWei?.toFixed(0) ?? null,
    totalSales: sales._count,
    totalVolumeWei: sales._sum.priceWei?.toFixed(0) ?? '0',
  };
}

/** Trending: collections ranked by sale volume over the last 24 hours, then by sale count. */
export async function trending(ctx: Context) {
  const since = new Date(Date.now() - 24 * 3600 * 1000);
  const rows = await ctx.db.$queryRaw<{ address: string; volume: string; sales: number }[]>`
    SELECT n."collectionAddress" AS address, SUM(s."priceWei")::text AS volume, COUNT(*)::int AS sales
    FROM "Sale" s
    JOIN "Listing" l ON l.id = s."listingId"
    JOIN "NFT" n ON n.id = l."nftId"
    WHERE s."chainId" = ${ctx.env.CHAIN_ID} AND s."createdAt" >= ${since}
    GROUP BY n."collectionAddress"
    ORDER BY SUM(s."priceWei") DESC, COUNT(*) DESC, n."collectionAddress"
    LIMIT 10`;
  const collections = await ctx.db.collection.findMany({
    where: { chainId: ctx.env.CHAIN_ID, contractAddress: { in: rows.map((r) => r.address) } },
  });
  return rows.map((r) => ({
    collection: collectionDto(collections.find((c) => c.contractAddress === r.address)!),
    volume24hWei: r.volume,
    sales24h: r.sales,
  }));
}
