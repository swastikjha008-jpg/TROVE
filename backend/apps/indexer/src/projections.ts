import { listingKey, nftKey, type Prisma } from '@trove/database';

export interface IndexedEvent {
  chainId: number;
  contractAddress: string; // lowercase
  transactionHash: string;
  blockHash: string;
  blockNumber: bigint;
  transactionIndex: number;
  logIndex: number;
  eventName: string;
  payload: Record<string, string>;
  blockTimestamp: Date;
}
type Tx = Prisma.TransactionClient;
const ZERO = '0x0000000000000000000000000000000000000000';

export async function enqueue(
  tx: Tx,
  queue: string,
  jobId: string,
  payload: Record<string, string | number>,
) {
  await tx.outboxJob.create({ data: { queue, jobId: jobId.replaceAll(':', '-'), payload } });
}

export async function applyMetadata(tx: Tx, nftId: string, tokenURI: string): Promise<boolean> {
  const meta = await tx.tokenMetadata.findUnique({ where: { tokenURI } });
  if (!meta) return false;
  await tx.nFT.update({
    where: { id: nftId },
    data: {
      name: meta.name,
      description: meta.description,
      category: meta.category,
      imageURI: meta.imageURI,
      metadataStatus: 'READY',
    },
  });
  await tx.nFTTrait.deleteMany({ where: { nftId } });
  const traits = meta.attributes as { trait_type: string; value: string | number }[];
  if (traits.length) {
    await tx.nFTTrait.createMany({
      data: traits.map((t) => ({ nftId, traitType: t.trait_type, value: String(t.value) })),
    });
  }
  return true;
}

/** Apply one event to the derived tables. Used for both live indexing and replay. */
export async function applyEvent(tx: Tx, e: IndexedEvent, marketplace: string): Promise<void> {
  const p = e.payload;
  const lid = (id: string) => listingKey(e.chainId, marketplace, id);

  switch (e.eventName) {
    case 'CollectionCreated': {
      const contractAddress = p.collection!.toLowerCase();
      const id = `${e.chainId}:${contractAddress}`;
      await tx.collection.upsert({
        where: { id },
        update: {},
        create: {
          id,
          chainId: e.chainId,
          contractAddress,
          creatorAddress: p.creator!.toLowerCase(),
          name: p.name!,
          symbol: p.symbol!,
          metadataURI: p.collectionURI!,
          royaltyBps: Number(p.royaltyBps),
          deploymentBlock: e.blockNumber,
          createdAt: e.blockTimestamp,
        },
      });
      return;
    }
    case 'Transfer': {
      const id = nftKey(e.chainId, e.contractAddress, p.tokenId!);
      const to = p.to!.toLowerCase();
      if (p.from === ZERO) {
        const collection = await tx.collection.findUniqueOrThrow({
          where: {
            chainId_contractAddress: { chainId: e.chainId, contractAddress: e.contractAddress },
          },
        });
        await tx.nFT.upsert({
          where: { id },
          update: { ownerAddress: to },
          create: {
            id,
            chainId: e.chainId,
            collectionAddress: e.contractAddress,
            tokenId: p.tokenId!,
            creatorAddress: collection.creatorAddress,
            ownerAddress: to,
            tokenURI: p.tokenURI!,
            mintedAt: e.blockTimestamp,
          },
        });
        if (!(await applyMetadata(tx, id, p.tokenURI!))) {
          await enqueue(tx, 'metadata-fetch', `meta-${id}-${e.blockHash}`, {
            nftId: id,
            tokenURI: p.tokenURI!,
          });
        }
      } else {
        await tx.nFT.update({ where: { id }, data: { ownerAddress: to } });
        // The ownership version changed, so any open listing can never execute again.
        await tx.listing.updateMany({
          where: { nftId: id, status: 'ACTIVE' },
          data: { status: 'INVALIDATED' },
        });
      }
      return;
    }
    case 'Approval':
    case 'ApprovalForAll':
      await enqueue(tx, 'listing-reconciliation', `reconcile-${e.blockHash}-${e.logIndex}`, {
        collection: e.contractAddress,
      });
      return;
    case 'NFTListed': {
      const id = lid(p.listingId!);
      await tx.listing.upsert({
        where: { id },
        update: {},
        create: {
          id,
          chainId: e.chainId,
          marketplaceAddress: marketplace,
          onChainListingId: p.listingId!,
          nftId: nftKey(e.chainId, p.collection!, p.tokenId!),
          sellerAddress: p.seller!.toLowerCase(),
          priceWei: p.price!,
          ownershipVersion: p.ownershipVersion!,
          status: 'ACTIVE',
          createdAt: e.blockTimestamp,
        },
      });
      return;
    }
    case 'ListingPriceUpdated':
      await tx.listing.update({
        where: { id: lid(p.listingId!) },
        data: { priceWei: p.newPrice! },
      });
      return;
    case 'ListingCancelled':
      await tx.listing.update({ where: { id: lid(p.listingId!) }, data: { status: 'CANCELLED' } });
      return;
    case 'ListingInvalidated':
      await tx.listing.update({
        where: { id: lid(p.listingId!) },
        data: { status: 'INVALIDATED' },
      });
      return;
    case 'NFTSold': {
      const id = lid(p.listingId!);
      const listing = await tx.listing.update({ where: { id }, data: { status: 'SOLD' } });
      await tx.sale.upsert({
        where: { listingId: id },
        update: {},
        create: {
          chainId: e.chainId,
          listingId: id,
          buyerAddress: p.buyer!.toLowerCase(),
          sellerAddress: p.seller!.toLowerCase(),
          priceWei: p.price!,
          marketplaceFeeWei: p.marketplaceFee!,
          royaltyWei: p.royalty!,
          transactionHash: e.transactionHash,
          blockNumber: e.blockNumber,
          logIndex: e.logIndex,
          createdAt: e.blockTimestamp,
        },
      });
      await tx.nFT.update({ where: { id: listing.nftId }, data: { lastSoldAt: e.blockTimestamp } });
      return;
    }
    default:
      return; // ProceedsWithdrawn and admin events are kept as raw events only.
  }
}
