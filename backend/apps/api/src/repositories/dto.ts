import type { Prisma } from '@trove/database';
import { checksum } from '@trove/shared';

type NftRow = Prisma.NFTGetPayload<object>;
type ListingRow = Prisma.ListingGetPayload<{ include: { nft: true } }>;
type CollectionRow = Prisma.CollectionGetPayload<object>;
type UserRow = Prisma.UserGetPayload<object>;

export const nftDto = (n: NftRow) => ({
  id: n.id,
  chainId: n.chainId,
  collectionAddress: checksum(n.collectionAddress),
  tokenId: n.tokenId.toFixed(0),
  creatorAddress: checksum(n.creatorAddress),
  ownerAddress: checksum(n.ownerAddress),
  name: n.name,
  description: n.description,
  category: n.category,
  imageURI: n.imageURI,
  tokenURI: n.tokenURI,
  metadataStatus: n.metadataStatus,
  mintedAt: n.mintedAt.toISOString(),
});

export const listingDto = (l: ListingRow) => ({
  id: l.id,
  chainId: l.chainId,
  marketplaceAddress: checksum(l.marketplaceAddress),
  onChainListingId: l.onChainListingId.toFixed(0),
  sellerAddress: checksum(l.sellerAddress),
  priceWei: l.priceWei.toFixed(0),
  ownershipVersion: l.ownershipVersion.toFixed(0),
  status: l.status,
  executable: l.executable,
  createdAt: l.createdAt.toISOString(),
  nft: nftDto(l.nft),
});

export const collectionDto = (c: CollectionRow) => ({
  chainId: c.chainId,
  contractAddress: checksum(c.contractAddress),
  creatorAddress: checksum(c.creatorAddress),
  name: c.name,
  symbol: c.symbol,
  metadataURI: c.metadataURI,
  royaltyBps: c.royaltyBps,
  deploymentBlock: String(c.deploymentBlock),
  createdAt: c.createdAt.toISOString(),
});

export const userDto = (u: UserRow) => ({
  walletAddress: checksum(u.walletAddress),
  displayName: u.displayName,
  bio: u.bio,
  avatarUrl: u.avatarUrl,
  createdAt: u.createdAt.toISOString(),
});
