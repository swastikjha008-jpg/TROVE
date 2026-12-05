import {
  favoriteBodySchema,
  listingQuerySchema,
  metadataInputSchema,
  nftQuerySchema,
  paginationSchema,
  profileBodySchema,
  verifyBodySchema,
} from '@trove/shared';
import { z } from 'zod';

type Spec = [
  method: 'get' | 'post' | 'patch' | 'delete',
  path: string,
  opts?: { auth?: boolean; query?: z.ZodType; body?: z.ZodType; file?: boolean },
];

export const routeSpecs: Spec[] = [
  ['get', '/health/live'],
  ['get', '/health/ready'],
  ['get', '/api/v1/auth/nonce'],
  ['post', '/api/v1/auth/verify', { body: verifyBodySchema }],
  ['get', '/api/v1/auth/me', { auth: true }],
  ['post', '/api/v1/auth/logout', { auth: true }],
  ['get', '/api/v1/marketplace/stats'],
  ['get', '/api/v1/marketplace/trending'],
  ['get', '/api/v1/marketplace/listings', { query: listingQuerySchema }],
  ['get', '/api/v1/marketplace/listings/{id}'],
  ['get', '/api/v1/marketplace/activity', { query: paginationSchema }],
  ['get', '/api/v1/nfts', { query: nftQuerySchema }],
  ['get', '/api/v1/nfts/{chainId}/{collection}/{tokenId}'],
  ['get', '/api/v1/nfts/{chainId}/{collection}/{tokenId}/history', { query: paginationSchema }],
  ['get', '/api/v1/nfts/{chainId}/{collection}/{tokenId}/traits'],
  ['get', '/api/v1/collections', { query: paginationSchema }],
  ['get', '/api/v1/collections/{address}'],
  ['get', '/api/v1/collections/{address}/nfts', { query: nftQuerySchema }],
  ['get', '/api/v1/collections/{address}/stats'],
  ['get', '/api/v1/users/{address}'],
  ['get', '/api/v1/users/{address}/owned', { query: nftQuerySchema }],
  ['get', '/api/v1/users/{address}/created', { query: nftQuerySchema }],
  ['get', '/api/v1/users/{address}/listings', { query: listingQuerySchema }],
  ['patch', '/api/v1/users/me', { auth: true, body: profileBodySchema }],
  ['get', '/api/v1/favorites', { auth: true, query: paginationSchema }],
  ['post', '/api/v1/favorites', { auth: true, body: favoriteBodySchema }],
  ['delete', '/api/v1/favorites/{id}', { auth: true }],
  ['post', '/api/v1/uploads/artwork', { auth: true, file: true }],
  ['post', '/api/v1/uploads/metadata', { auth: true, body: metadataInputSchema }],
  ['get', '/api/v1/blockchain/config'],
  ['get', '/api/v1/blockchain/sync-status'],
  ['get', '/api/v1/transactions/{hash}'],
];

const jsonSchema = (schema: z.ZodType) =>
  z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' }) as Record<string, unknown>;

export function openApiDocument() {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const [method, path, opts = {}] of routeSpecs) {
    const parameters: unknown[] = [...path.matchAll(/\{(\w+)\}/g)].map((m) => ({
      name: m[1],
      in: 'path',
      required: true,
      schema: { type: 'string' },
    }));
    if (opts.query) {
      const props = (jsonSchema(opts.query).properties ?? {}) as Record<string, unknown>;
      for (const [name, schema] of Object.entries(props))
        parameters.push({ name, in: 'query', required: false, schema });
    }
    if (opts.auth && method !== 'get')
      parameters.push({
        name: 'x-csrf-token',
        in: 'header',
        required: true,
        schema: { type: 'string' },
      });
    paths[path] ??= {};
    paths[path]![method] = {
      ...(parameters.length ? { parameters } : {}),
      ...(opts.auth ? { security: [{ session: [] }] } : {}),
      ...(opts.body
        ? {
            requestBody: {
              required: true,
              content: { 'application/json': { schema: jsonSchema(opts.body) } },
            },
          }
        : {}),
      ...(opts.file
        ? {
            requestBody: {
              required: true,
              content: {
                'multipart/form-data': {
                  schema: {
                    type: 'object',
                    properties: { file: { type: 'string', format: 'binary' } },
                  },
                },
              },
            },
          }
        : {}),
      responses: {
        '2XX': { description: '{ success: true, data, meta }' },
        default: { description: '{ success: false, error: { code, message } }' },
      },
    };
  }
  return {
    openapi: '3.1.0',
    info: { title: 'TROVE API', version: '0.2.0', description: 'Testnet only. Unaudited.' },
    components: {
      securitySchemes: { session: { type: 'apiKey', in: 'cookie', name: 'trove_session' } },
    },
    paths,
  };
}
