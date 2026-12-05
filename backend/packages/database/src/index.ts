import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/client.js';

export { Prisma, PrismaClient } from './generated/client.js';
export * from './generated/models.js';
export * from './queues.js';

export function createDb(connectionString: string, max = 10): PrismaClient {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString, max }) });
}

export const nftKey = (chainId: number, collection: string, tokenId: bigint | string) =>
  `${chainId}:${collection.toLowerCase()}:${tokenId}`;
export const listingKey = (chainId: number, marketplace: string, listingId: bigint | string) =>
  `${chainId}:${marketplace.toLowerCase()}:${listingId}`;
