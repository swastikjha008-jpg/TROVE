# Architecture

A modular monorepo with three independently deployable processes.

```mermaid
flowchart TB
  subgraph chain[Ethereum]
    F[TroveCollectionFactory] --> N[TroveNFT collections]
    M[TroveMarketplace]
  end
  API[apps/api] --> PG[(PostgreSQL)]
  API --> RD[(Redis: cache, nonces, limits)]
  API --> ST[Storage provider]
  IDX[apps/indexer] -->|getLogs| chain
  IDX -->|one transaction: events, projections, cursor, outbox| PG
  WRK[apps/worker] -->|reads outbox| PG
  WRK --> Q[(BullMQ)]
  WRK --> ST
  WRK -->|read-only reconciliation| M
```

## Data flow for a sale

```mermaid
sequenceDiagram
  participant B as Buyer wallet
  participant M as Marketplace
  participant I as Indexer
  participant DB as PostgreSQL
  participant W as Worker
  participant A as API
  B->>M: buyNFT(listingId, expectedPrice) + ETH
  M-->>I: NFTSold, Transfer
  I->>DB: events + projections + outbox (atomic)
  W->>DB: read outbox
  W->>W: invalidate cache, refresh stats
  A->>DB: query updated state
```

## Sources of truth

| Data | Authority |
| --- | --- |
| Ownership, listings, prices, sales, proceeds | Ethereum |
| Artwork and token metadata | IPFS |
| Indexed marketplace views | PostgreSQL (rebuildable) |
| Profiles, favorites, uploads, sessions | PostgreSQL (not rebuildable) |
| Nonces, cache, rate limits, queues | Redis |

No server key ever mints, transfers or buys. All writes are signed by users.

## Packages

- `contracts` Foundry project
- `blockchain` generated ABIs, chain clients
- `database` Prisma schema, migrations, queue definitions
- `shared` DTOs, Zod schemas, storage providers (`@trove/shared/storage`, Node only)
- `config` environment schemas, logging, TypeScript and lint config
- `api-client` typed REST client for the web app

The API is layered as routes (which act as controllers), services and repositories, with shared validators and middleware.
