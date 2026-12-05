# Indexer

## Loop
1. Check the RPC chain ID.
2. Compare the cursor block hash with the chain; recover if different.
3. Sync up to the boundary: `finalized` tag, or `head - INDEXER_CONFIRMATION_DEPTH`.
4. Fetch factory logs, then logs for all known and newly created collections, then marketplace logs.
5. Order by block, transaction, log.
6. In one transaction: advisory lock, verify the cursor, store events, update projections, checkpoint, cursor, outbox.

New collections are covered from their creation block because discovery happens inside the same range.
Indexed: `CollectionCreated`, `Transfer`, `Approval`, `ApprovalForAll`, all marketplace events.

## Finality
Anvil uses depth 0. The local Sepolia Compose preview indexes a block once one newer block is available and polls every four seconds. Records indexed before finality can change if Sepolia reorganizes. Set `SEPOLIA_INDEXER_FINALITY_MODE=finalized` in the Sepolia Compose environment to wait for finality. The indexer uses `SEPOLIA_INDEXER_CONFIRMATION_DEPTH` if the finalized tag is unavailable.
Pending transactions are only visible through `GET /api/v1/transactions/:hash`.

## Deduplication and restarts
Events are unique per `(chainId, blockHash, logIndex)`; a canonical event is applied once. The cursor is persisted atomically.

## Reorganizations
Find the newest matching checkpoint (within `MAX_REORG_DEPTH + BATCH_SIZE` blocks), mark later events non-canonical,
delete projections and replay all canonical events in one transaction. If no checkpoint matches, the indexer logs
`manual recovery required` and exits non-zero.

Manual recovery: stop the indexer, delete rows for the chain from `IndexerCursor`, `BlockCheckpoint`, `BlockchainEvent`,
`OutboxJob` and `Collection`, then restart. Profiles and favorites are untouched.

**Scale limit:** a full replay has a 120 s transaction timeout. A large history needs snapshots or partial rewind.

## Reliability
Batch size halves on failure and recovers on success; exponential backoff with jitter (max 60 s). Lag is logged and
exposed at `/api/v1/blockchain/sync-status`.

## Worker queues
`metadata-fetch`, `metadata-retry`, `collection-stats`, `cache-invalidation`, `listing-reconciliation`.
Five attempts with exponential backoff; failed jobs are retained. Reconciliation runs every 60 s and only toggles
`Listing.executable`, never status or chain state.

Replay failed jobs (from `packages/database`, so imports resolve):
```bash
node -e "import('./dist/index.js').then(async m=>{const r=m.createRedis(process.env.REDIS_URL,true);for(const n of m.QUEUES){const q=m.createQueue(n,r);for(const j of await q.getFailed())await j.retry();await q.close()}await r.quit()})"
```
