import { nftKey } from '@trove/database';
import {
  favoriteBodySchema,
  metadataInputSchema,
  paginationSchema,
  profileBodySchema,
} from '@trove/shared';
import { Router, type Request } from 'express';
import multer from 'multer';
import { z } from 'zod';
import type { Context } from '../context.js';
import { ApiError, DATE_CURSOR, decodeCursor, encodeCursor, notFound, ok, parse } from '../http.js';
import { rateLimit, requireAuth } from '../middleware.js';
import { nftDto, userDto } from '../repositories/dto.js';
import { detectImage } from '../services/uploads.js';

export function accountRoutes(ctx: Context) {
  const router = Router();
  const auth = requireAuth(ctx);
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: ctx.env.MAX_UPLOAD_SIZE_MB * 1024 * 1024, files: 1, fields: 0, parts: 1 },
  }).single('file');

  router.get('/media/:cid', async (req, res) => {
    const cid = req.params.cid;
    if (!/^localmock-[0-9a-f]{64}$/.test(cid)) {
      throw notFound('Artwork');
    }
    const bytes = await ctx.storage
      .get(`ipfs://${cid}`, ctx.env.MAX_UPLOAD_SIZE_MB * 1024 * 1024)
      .catch(() => {
        throw notFound('Artwork');
      });
    const image = detectImage(bytes);
    if (!image) throw notFound('Artwork');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.type(image.type).send(bytes);
  });

  router.patch('/users/me', auth, async (req, res) => {
    const body = parse(profileBodySchema, req.body);
    const data = Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined));
    ok(res, userDto(await ctx.db.user.update({ where: { id: req.auth!.userId }, data })));
  });

  router.get('/favorites', auth, async (req, res) => {
    const q = parse(paginationSchema, req.query);
    const c = q.cursor ? decodeCursor(q.cursor, DATE_CURSOR) : undefined;
    const rows = await ctx.db.favorite.findMany({
      where: {
        userId: req.auth!.userId,
        ...(c
          ? {
              OR: [
                { createdAt: { lt: new Date(c.value) } },
                { createdAt: new Date(c.value), id: { lt: c.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: q.limit + 1,
    });
    const items = rows.slice(0, q.limit);
    const nfts = await ctx.db.nFT.findMany({ where: { id: { in: items.map((f) => f.nftId) } } });
    const last = items.at(-1);
    ok(
      res,
      items.map((f) => {
        const nft = nfts.find((n) => n.id === f.nftId);
        return { id: f.id, nftId: f.nftId, nft: nft ? nftDto(nft) : null };
      }),
      {
        nextCursor:
          rows.length > q.limit && last
            ? encodeCursor(last.createdAt.toISOString(), last.id)
            : null,
      },
    );
  });

  router.post('/favorites', auth, async (req, res) => {
    const body = parse(favoriteBodySchema, req.body);
    const nftId = nftKey(body.chainId, body.collection, body.tokenId);
    if (!(await ctx.db.nFT.findUnique({ where: { id: nftId } }))) throw notFound('NFT');
    const userId = req.auth!.userId;
    const favorite = await ctx.db.favorite.upsert({
      where: { userId_nftId: { userId, nftId } },
      update: {},
      create: { userId, nftId },
    });
    ok(res, { id: favorite.id, nftId }, {}, 201);
  });

  router.delete('/favorites/:id', auth, async (req, res) => {
    const { id } = parse(z.object({ id: z.uuid() }), req.params);
    // Scoped by owner, so one user cannot delete another's favorite.
    const { count } = await ctx.db.favorite.deleteMany({ where: { id, userId: req.auth!.userId } });
    if (!count) throw notFound('Favorite');
    ok(res, { deleted: true });
  });

  async function takeQuota(req: Request) {
    const key = `trove:quota:${req.auth!.userId}:${new Date().toISOString().slice(0, 10)}`;
    const used = await ctx.redis.incr(key);
    if (used === 1) await ctx.redis.expire(key, 86_400);
    if (used > ctx.env.UPLOAD_DAILY_QUOTA)
      throw new ApiError(429, 'QUOTA_EXCEEDED', 'Daily upload quota reached');
  }

  async function store(req: Request, data: Buffer, filename: string, contentType: string) {
    const record = await ctx.db.upload.create({
      data: {
        userId: req.auth!.userId,
        cid: '',
        contentType,
        fileSize: data.length,
        status: 'PENDING',
      },
    });
    try {
      const { cid } = await ctx.storage.put(data, filename, contentType);
      await ctx.db.upload.update({ where: { id: record.id }, data: { cid, status: 'STORED' } });
      return cid;
    } catch (error) {
      await ctx.db.upload.update({ where: { id: record.id }, data: { status: 'FAILED' } });
      ctx.log.error({ error: String(error) }, 'storage provider failed');
      throw new ApiError(502, 'STORAGE_UNAVAILABLE', 'Storage provider failed');
    }
  }

  const meta = () => ({
    storageProvider: ctx.storage.kind,
    publiclyPinned: ctx.storage.kind === 'pinata',
    minted: false,
  });
  const limit = rateLimit(ctx, 'upload', 20, 60, true);

  router.post('/uploads/artwork', limit, auth, upload, async (req, res) => {
    const file = req.file;
    if (!file) throw new ApiError(400, 'FILE_REQUIRED', 'Send one file in the "file" field');
    const detected = detectImage(file.buffer);
    if (!detected || detected.type !== file.mimetype) {
      throw new ApiError(
        415,
        'UNSUPPORTED_TYPE',
        'Only PNG, JPEG, WebP and GIF images are accepted',
      );
    }
    await takeQuota(req);
    // The client filename is discarded entirely.
    const cid = await store(req, file.buffer, `artwork.${detected.ext}`, detected.type);
    ok(res, { cid, uri: `ipfs://${cid}`, contentType: detected.type }, meta(), 201);
  });

  router.post('/uploads/metadata', limit, auth, async (req, res) => {
    const { category, ...input } = parse(metadataInputSchema, req.body);
    await takeQuota(req);
    const json = Buffer.from(JSON.stringify({ ...input, ...(category ? { category } : {}) }));
    const cid = await store(req, json, 'metadata.json', 'application/json');
    ok(res, { cid, uri: `ipfs://${cid}` }, meta(), 201);
  });

  return router;
}
