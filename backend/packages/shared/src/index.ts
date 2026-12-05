import { getAddress, isAddress } from 'viem';
import { z } from 'zod';

/** Accepts any case, returns the lowercase form used for database lookups. */
export const addressSchema = z
  .string()
  .refine((v) => isAddress(v, { strict: false }), 'Invalid Ethereum address')
  .transform((v) => v.toLowerCase());

export const checksum = (address: string): string => getAddress(address);

export const weiSchema = z.string().regex(/^(0|[1-9]\d{0,77})$/, 'Expected an integer wei string');
export const tokenIdSchema = weiSchema;

export const paginationSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().max(400).optional(),
});

export const nftQuerySchema = paginationSchema.extend({
  q: z.string().trim().max(100).optional(),
  collection: addressSchema.optional(),
  collectionName: z.string().trim().max(64).optional(),
  category: z.string().trim().max(40).optional(),
  creator: addressSchema.optional(),
  owner: addressSchema.optional(),
  trait: z
    .string()
    .regex(/^[^:]{1,64}:.{1,128}$/, 'Use traitType:value')
    .optional(),
  sort: z.enum(['recently_minted', 'recently_sold']).default('recently_minted'),
});

export const listingQuerySchema = paginationSchema.extend({
  q: z.string().trim().max(100).optional(),
  collection: addressSchema.optional(),
  collectionName: z.string().trim().max(64).optional(),
  category: z.string().trim().max(40).optional(),
  creator: addressSchema.optional(),
  owner: addressSchema.optional(),
  seller: addressSchema.optional(),
  trait: nftQuerySchema.shape.trait,
  minPrice: weiSchema.optional(),
  maxPrice: weiSchema.optional(),
  status: z.enum(['ACTIVE', 'SOLD', 'CANCELLED', 'INVALIDATED']).default('ACTIVE'),
  sort: z.enum(['recent', 'price_asc', 'price_desc']).default('recent'),
});

export const verifyBodySchema = z.object({
  message: z.string().min(1).max(4000),
  signature: z.string().regex(/^0x[0-9a-fA-F]{130}$/),
});

export const profileBodySchema = z
  .object({
    displayName: z.string().trim().min(1).max(50).nullable(),
    bio: z.string().trim().max(500).nullable(),
    avatarUrl: z
      .string()
      .regex(/^ipfs:\/\/[A-Za-z0-9._\-/]{1,200}$/)
      .nullable(),
  })
  .partial()
  .strict();

export const favoriteBodySchema = z.object({
  chainId: z.number().int(),
  collection: addressSchema,
  tokenId: tokenIdSchema,
});

export const traitSchema = z.object({
  trait_type: z.string().trim().min(1).max(64),
  value: z.union([z.string().max(128), z.number().finite()]),
});

export const metadataInputSchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    description: z.string().max(2000).default(''),
    image: z.string().regex(/^ipfs:\/\/[A-Za-z0-9._\-/]{1,200}$/),
    category: z.string().trim().max(40).optional(),
    attributes: z.array(traitSchema).max(50).default([]),
  })
  .strict();

/** Schema for metadata fetched from IPFS. Unknown keys are dropped. */
export const remoteMetadataSchema = z.object({
  name: z.string().max(200),
  description: z.string().max(5000).default(''),
  image: z.string().regex(/^ipfs:\/\/[A-Za-z0-9._\-/]{1,200}$/),
  category: z.string().max(40).optional(),
  attributes: z.array(traitSchema).max(100).default([]),
});

export type NftQuery = z.infer<typeof nftQuerySchema>;
export type ListingQuery = z.infer<typeof listingQuerySchema>;
export type MetadataInput = z.input<typeof metadataInputSchema>;

export type ApiSuccess<T> = { success: true; data: T; meta: Record<string, unknown> };
export type ApiFailure = { success: false; error: { code: string; message: string } };
export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;

export interface UserDto {
  walletAddress: string;
  displayName: string | null;
  bio: string | null;
  avatarUrl: string | null;
  createdAt: string;
}
export interface CollectionDto {
  chainId: number;
  contractAddress: string;
  creatorAddress: string;
  name: string;
  symbol: string;
  metadataURI: string;
  royaltyBps: number;
  deploymentBlock: string;
  createdAt: string;
}
export interface NftDto {
  id: string;
  chainId: number;
  collectionAddress: string;
  tokenId: string;
  creatorAddress: string;
  ownerAddress: string;
  name: string | null;
  description: string | null;
  category: string | null;
  imageURI: string | null;
  tokenURI: string;
  metadataStatus: 'PENDING' | 'READY' | 'FAILED';
  mintedAt: string;
}
export interface ListingDto {
  id: string;
  chainId: number;
  marketplaceAddress: string;
  onChainListingId: string;
  sellerAddress: string;
  priceWei: string;
  ownershipVersion: string;
  status: 'ACTIVE' | 'SOLD' | 'CANCELLED' | 'INVALIDATED';
  executable: boolean;
  createdAt: string;
  nft: NftDto;
}
export interface ActivityDto {
  type: string;
  contractAddress: string;
  transactionHash: string;
  blockNumber: string;
  logIndex: number;
  data: Record<string, unknown>;
  timestamp: string;
}
