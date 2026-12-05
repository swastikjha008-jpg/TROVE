CREATE TABLE "User" (
  "id" TEXT NOT NULL,
  "walletAddress" TEXT NOT NULL,
  "displayName" TEXT,
  "bio" TEXT,
  "avatarUrl" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Session" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "sessionTokenHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Favorite" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "nftId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Favorite_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Upload" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "cid" TEXT NOT NULL,
  "contentType" TEXT NOT NULL,
  "fileSize" INTEGER NOT NULL,
  "status" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Upload_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TokenMetadata" (
  "tokenURI" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "category" TEXT,
  "imageURI" TEXT NOT NULL,
  "attributes" JSONB NOT NULL,
  "fetchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TokenMetadata_pkey" PRIMARY KEY ("tokenURI")
);

CREATE TABLE "Collection" (
  "id" TEXT NOT NULL,
  "chainId" INTEGER NOT NULL,
  "contractAddress" TEXT NOT NULL,
  "creatorAddress" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "symbol" TEXT NOT NULL,
  "metadataURI" TEXT NOT NULL,
  "royaltyBps" INTEGER NOT NULL,
  "deploymentBlock" BIGINT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Collection_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "NFT" (
  "id" TEXT NOT NULL,
  "chainId" INTEGER NOT NULL,
  "collectionAddress" TEXT NOT NULL,
  "tokenId" DECIMAL(78,0) NOT NULL,
  "creatorAddress" TEXT NOT NULL,
  "ownerAddress" TEXT NOT NULL,
  "name" TEXT,
  "description" TEXT,
  "category" TEXT,
  "imageURI" TEXT,
  "tokenURI" TEXT NOT NULL,
  "metadataStatus" TEXT NOT NULL DEFAULT 'PENDING',
  "mintedAt" TIMESTAMP(3) NOT NULL,
  "lastSoldAt" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "NFT_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "NFTTrait" (
  "id" TEXT NOT NULL,
  "nftId" TEXT NOT NULL,
  "traitType" TEXT NOT NULL,
  "value" TEXT NOT NULL,
  CONSTRAINT "NFTTrait_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Listing" (
  "id" TEXT NOT NULL,
  "chainId" INTEGER NOT NULL,
  "marketplaceAddress" TEXT NOT NULL,
  "onChainListingId" DECIMAL(78,0) NOT NULL,
  "nftId" TEXT NOT NULL,
  "sellerAddress" TEXT NOT NULL,
  "priceWei" DECIMAL(78,0) NOT NULL,
  "ownershipVersion" DECIMAL(78,0) NOT NULL,
  "status" TEXT NOT NULL,
  "executable" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Listing_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Sale" (
  "id" TEXT NOT NULL,
  "chainId" INTEGER NOT NULL,
  "listingId" TEXT NOT NULL,
  "buyerAddress" TEXT NOT NULL,
  "sellerAddress" TEXT NOT NULL,
  "priceWei" DECIMAL(78,0) NOT NULL,
  "marketplaceFeeWei" DECIMAL(78,0) NOT NULL,
  "royaltyWei" DECIMAL(78,0) NOT NULL,
  "transactionHash" TEXT NOT NULL,
  "blockNumber" BIGINT NOT NULL,
  "logIndex" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Sale_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BlockchainEvent" (
  "id" TEXT NOT NULL,
  "chainId" INTEGER NOT NULL,
  "contractAddress" TEXT NOT NULL,
  "transactionHash" TEXT NOT NULL,
  "blockHash" TEXT NOT NULL,
  "blockNumber" BIGINT NOT NULL,
  "transactionIndex" INTEGER NOT NULL,
  "logIndex" INTEGER NOT NULL,
  "eventName" TEXT NOT NULL,
  "payload" JSONB NOT NULL,
  "blockTimestamp" TIMESTAMP(3) NOT NULL,
  "canonical" BOOLEAN NOT NULL DEFAULT true,
  "processedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BlockchainEvent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BlockCheckpoint" (
  "chainId" INTEGER NOT NULL,
  "blockNumber" BIGINT NOT NULL,
  "blockHash" TEXT NOT NULL,
  CONSTRAINT "BlockCheckpoint_pkey" PRIMARY KEY ("chainId", "blockNumber")
);

CREATE TABLE "IndexerCursor" (
  "id" TEXT NOT NULL,
  "chainId" INTEGER NOT NULL,
  "stream" TEXT NOT NULL,
  "lastProcessedBlock" BIGINT NOT NULL,
  "lastProcessedBlockHash" TEXT NOT NULL,
  "chainHead" BIGINT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "IndexerCursor_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "OutboxJob" (
  "id" BIGSERIAL NOT NULL,
  "queue" TEXT NOT NULL,
  "jobId" TEXT NOT NULL,
  "payload" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "dispatchedAt" TIMESTAMP(3),
  CONSTRAINT "OutboxJob_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "User_walletAddress_key" ON "User"("walletAddress");

CREATE UNIQUE INDEX "Session_sessionTokenHash_key" ON "Session"("sessionTokenHash");

CREATE INDEX "Session_userId_idx" ON "Session"("userId");

CREATE UNIQUE INDEX "Favorite_userId_nftId_key" ON "Favorite"("userId", "nftId");

CREATE INDEX "Upload_userId_createdAt_idx" ON "Upload"("userId", "createdAt");

CREATE UNIQUE INDEX "Collection_chainId_contractAddress_key" ON "Collection"("chainId", "contractAddress");

CREATE INDEX "Collection_creatorAddress_idx" ON "Collection"("creatorAddress");

CREATE UNIQUE INDEX "NFT_chainId_collectionAddress_tokenId_key" ON "NFT"("chainId", "collectionAddress", "tokenId");

CREATE INDEX "NFT_chainId_ownerAddress_idx" ON "NFT"("chainId", "ownerAddress");

CREATE INDEX "NFT_chainId_creatorAddress_idx" ON "NFT"("chainId", "creatorAddress");

CREATE INDEX "NFT_chainId_mintedAt_id_idx" ON "NFT"("chainId", "mintedAt", "id");

CREATE INDEX "NFTTrait_nftId_idx" ON "NFTTrait"("nftId");

CREATE INDEX "NFTTrait_traitType_value_idx" ON "NFTTrait"("traitType", "value");

CREATE UNIQUE INDEX "Listing_chainId_marketplaceAddress_onChainListingId_key" ON "Listing"("chainId", "marketplaceAddress", "onChainListingId");

CREATE INDEX "Listing_chainId_status_createdAt_id_idx" ON "Listing"("chainId", "status", "createdAt", "id");

CREATE INDEX "Listing_chainId_status_priceWei_id_idx" ON "Listing"("chainId", "status", "priceWei", "id");

CREATE INDEX "Listing_nftId_idx" ON "Listing"("nftId");

CREATE INDEX "Listing_sellerAddress_idx" ON "Listing"("sellerAddress");

CREATE UNIQUE INDEX "Sale_listingId_key" ON "Sale"("listingId");

CREATE UNIQUE INDEX "Sale_chainId_transactionHash_logIndex_key" ON "Sale"("chainId", "transactionHash", "logIndex");

CREATE INDEX "Sale_chainId_createdAt_idx" ON "Sale"("chainId", "createdAt");

CREATE UNIQUE INDEX "BlockchainEvent_chainId_blockHash_logIndex_key" ON "BlockchainEvent"("chainId", "blockHash", "logIndex");

CREATE INDEX "BlockchainEvent_chainId_canonical_blockNumber_transactionIndex_" ON "BlockchainEvent"("chainId", "canonical", "blockNumber", "transactionIndex", "logIndex");

CREATE INDEX "BlockchainEvent_transactionHash_idx" ON "BlockchainEvent"("transactionHash");

CREATE UNIQUE INDEX "IndexerCursor_chainId_stream_key" ON "IndexerCursor"("chainId", "stream");

CREATE INDEX "OutboxJob_dispatchedAt_id_idx" ON "OutboxJob"("dispatchedAt", "id");

ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Favorite" ADD CONSTRAINT "Favorite_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Upload" ADD CONSTRAINT "Upload_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "NFT" ADD CONSTRAINT "NFT_chainId_collectionAddress_fkey" FOREIGN KEY ("chainId", "collectionAddress") REFERENCES "Collection"("chainId", "contractAddress") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "NFTTrait" ADD CONSTRAINT "NFTTrait_nftId_fkey" FOREIGN KEY ("nftId") REFERENCES "NFT"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Listing" ADD CONSTRAINT "Listing_nftId_fkey" FOREIGN KEY ("nftId") REFERENCES "NFT"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Sale" ADD CONSTRAINT "Sale_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "Listing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Listing" ADD CONSTRAINT "Listing_price_positive" CHECK ("priceWei" > 0);

ALTER TABLE "Listing" ADD CONSTRAINT "Listing_status_valid" CHECK ("status" IN ('ACTIVE','SOLD','CANCELLED','INVALIDATED'));

CREATE UNIQUE INDEX "Listing_one_active_per_nft" ON "Listing"("chainId","marketplaceAddress","nftId") WHERE "status" = 'ACTIVE';
