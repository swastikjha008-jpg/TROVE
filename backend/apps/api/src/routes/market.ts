import {
  addressSchema,
  listingQuerySchema,
  nftQuerySchema,
  paginationSchema,
  tokenIdSchema,
} from '@trove/shared';
import { listingKey, nftKey } from '@trove/database';
import { Router, type Request } from 'express';
import { z } from 'zod';
import { cached, type Context } from '../context.js';
import { notFound, ok, parse } from '../http.js';
import { collectionDto, listingDto, nftDto, userDto } from '../repositories/dto.js';
import { activity, listCollections, listListings, listNfts } from '../repositories/market.js';
import { collectionStats, marketplaceStats, trending } from '../services/stats.js';

const nftParams = z.object({
  chainId: z.coerce.number().int(),
  collection: addressSchema,
  tokenId: tokenIdSchema,
});
const addressParams = z.object({ address: addressSchema });

export function marketRoutes(ctx: Context) {
  const router = Router();
  const chainId = ctx.env.CHAIN_ID;

  const sync = async () => {
    const c = await ctx.db.indexerCursor.findUnique({
      where: { chainId_stream: { chainId, stream: 'marketplace' } },
    });
    return {
      chainId,
      indexedBlock: c ? String(c.lastProcessedBlock) : null,
      chainHead: c ? String(c.chainHead) : null,
      lagBlocks: c ? String(c.chainHead - c.lastProcessedBlock) : null,
      lastSyncedAt: c?.updatedAt.toISOString() ?? null,
      dataSource: chainId === 31337 ? 'local-anvil' : 'sepolia',
    };
  };

  async function findNft(req: Request) {
    const p = parse(nftParams, req.params);
    if (p.chainId !== chainId) throw notFound('NFT');
    const nft = await ctx.db.nFT.findUnique({
      where: { id: nftKey(chainId, p.collection, p.tokenId) },
    });
    if (!nft) throw notFound('NFT');
    return nft;
  }
  async function findCollection(req: Request) {
    const { address } = parse(addressParams, req.params);
    const c = await ctx.db.collection.findUnique({
      where: { chainId_contractAddress: { chainId, contractAddress: address } },
    });
    if (!c) throw notFound('Collection');
    return c;
  }

  router.get('/marketplace/stats', async (_req, res) => {
    ok(res, await cached(ctx, 'stats', 30, () => marketplaceStats(ctx)), { sync: await sync() });
  });
  router.get('/marketplace/trending', async (_req, res) => {
    ok(res, await cached(ctx, 'trending', 60, () => trending(ctx)), {
      window: '24h',
      rankedBy: 'volume, sales',
    });
  });
  router.get('/marketplace/listings', async (req, res) => {
    const q = parse(listingQuerySchema, req.query);
    const { items, nextCursor } = await cached(ctx, `listings:${JSON.stringify(q)}`, 30, () =>
      listListings(ctx, q),
    );
    ok(res, items, { nextCursor, sync: await sync() });
  });
  router.get('/marketplace/listings/:id', async (req, res) => {
    const { id } = parse(z.object({ id: tokenIdSchema }), req.params);
    const row = ctx.env.MARKETPLACE_CONTRACT_ADDRESS
      ? await ctx.db.listing.findUnique({
          where: { id: listingKey(chainId, ctx.env.MARKETPLACE_CONTRACT_ADDRESS, id) },
          include: { nft: true },
        })
      : null;
    if (!row) throw notFound('Listing');
    ok(res, listingDto(row), { sync: await sync() });
  });
  router.get('/marketplace/activity', async (req, res) => {
    const q = parse(paginationSchema, req.query);
    const { items, nextCursor } = await activity(ctx, q.limit, q.cursor);
    ok(res, items, { nextCursor });
  });

  router.get('/nfts', async (req, res) => {
    const { items, nextCursor } = await listNfts(ctx, parse(nftQuerySchema, req.query));
    ok(res, items, { nextCursor, sync: await sync() });
  });
  router.get('/nfts/:chainId/:collection/:tokenId', async (req, res) => {
    ok(res, nftDto(await findNft(req)), { sync: await sync() });
  });
  router.get('/nfts/:chainId/:collection/:tokenId/history', async (req, res) => {
    const nft = await findNft(req);
    const q = parse(paginationSchema, req.query);
    const tokenId = nft.tokenId.toFixed(0);
    const listings = await ctx.db.listing.findMany({
      where: { nftId: nft.id },
      select: { onChainListingId: true },
    });
    const { items, nextCursor } = await activity(ctx, q.limit, q.cursor, {
      OR: [
        { contractAddress: nft.collectionAddress, payload: { path: ['tokenId'], equals: tokenId } },
        ...listings.map((l) => ({
          contractAddress: ctx.env.MARKETPLACE_CONTRACT_ADDRESS?.toLowerCase() ?? '',
          payload: { path: ['listingId'], equals: l.onChainListingId.toFixed(0) },
        })),
      ],
    });
    ok(res, items, { nextCursor });
  });
  router.get('/nfts/:chainId/:collection/:tokenId/traits', async (req, res) => {
    const nft = await findNft(req);
    const traits = await ctx.db.nFTTrait.findMany({
      where: { nftId: nft.id },
      orderBy: { traitType: 'asc' },
    });
    ok(
      res,
      traits.map((t) => ({ traitType: t.traitType, value: t.value })),
      { metadataStatus: nft.metadataStatus },
    );
  });

  router.get('/collections', async (req, res) => {
    const q = parse(paginationSchema, req.query);
    const { items, nextCursor } = await listCollections(ctx, q.limit, q.cursor);
    ok(res, items, { nextCursor });
  });
  router.get('/collections/:address', async (req, res) =>
    ok(res, collectionDto(await findCollection(req))),
  );
  router.get('/collections/:address/nfts', async (req, res) => {
    const c = await findCollection(req);
    const q = parse(nftQuerySchema, req.query);
    const { items, nextCursor } = await listNfts(ctx, { ...q, collection: c.contractAddress });
    ok(res, items, { nextCursor });
  });
  router.get('/collections/:address/stats', async (req, res) => {
    const c = await findCollection(req);
    ok(
      res,
      await cached(ctx, `collection:${c.contractAddress}`, 60, () =>
        collectionStats(ctx, c.contractAddress),
      ),
    );
  });

  router.get('/users/:address', async (req, res) => {
    const { address } = parse(addressParams, req.params);
    const user = await ctx.db.user.findUnique({ where: { walletAddress: address } });
    if (!user) throw notFound('User');
    ok(res, userDto(user));
  });
  router.get('/users/:address/owned', async (req, res) => {
    const { address } = parse(addressParams, req.params);
    const q = parse(nftQuerySchema, req.query);
    const { items, nextCursor } = await listNfts(ctx, { ...q, owner: address });
    ok(res, items, { nextCursor });
  });
  router.get('/users/:address/created', async (req, res) => {
    const { address } = parse(addressParams, req.params);
    const q = parse(nftQuerySchema, req.query);
    const { items, nextCursor } = await listNfts(ctx, { ...q, creator: address });
    ok(res, items, { nextCursor });
  });
  router.get('/users/:address/listings', async (req, res) => {
    const { address } = parse(addressParams, req.params);
    const q = parse(listingQuerySchema, req.query);
    const { items, nextCursor } = await listListings(ctx, { ...q, seller: address });
    ok(res, items, { nextCursor });
  });

  router.get('/blockchain/config', (_req, res) => {
    ok(res, {
      chainId,
      marketplace: ctx.env.MARKETPLACE_CONTRACT_ADDRESS ?? null,
      collectionFactory: ctx.env.COLLECTION_FACTORY_ADDRESS ?? null,
      startBlock: ctx.env.DEPLOYMENT_START_BLOCK ?? null,
      maxUploadSizeMb: ctx.env.MAX_UPLOAD_SIZE_MB,
    });
  });
  router.get('/blockchain/sync-status', async (_req, res) => ok(res, await sync()));
  router.get('/transactions/:hash', async (req, res) => {
    const { hash } = parse(z.object({ hash: z.string().regex(/^0x[0-9a-fA-F]{64}$/) }), req.params);
    const h = hash.toLowerCase() as `0x${string}`;
    const indexed = await ctx.db.blockchainEvent.count({
      where: { chainId, transactionHash: h, canonical: true },
    });
    if (indexed) return ok(res, { hash: h, status: 'indexed' });
    try {
      const receipt = await ctx.client.getTransactionReceipt({ hash: h });
      return ok(res, { hash: h, status: receipt.status === 'success' ? 'confirmed' : 'reverted' });
    } catch (error) {
      if ((error as Error).name !== 'TransactionReceiptNotFoundError') {
        return ok(res, { hash: h, status: 'unknown' }, { rpcAvailable: false });
      }
    }
    const pending = await ctx.client.getTransaction({ hash: h }).catch(() => null);
    ok(res, { hash: h, status: pending ? 'pending' : 'unknown' });
  });

  return router;
}
