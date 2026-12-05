# TROVE

**Digital treasures, reimagined.** A non-custodial, fixed-price Ethereum NFT marketplace: contracts, API, indexer and workers.

![network](https://img.shields.io/badge/network-Sepolia%20%7C%20Anvil-7c3aed) ![status](https://img.shields.io/badge/status-testnet%20only-111111) ![audit](https://img.shields.io/badge/audit-unaudited-f5f3ff)

> **Testnet only and unaudited.** Do not use with real funds. Nothing has been deployed to Sepolia yet.
>
> **The web frontend is not in this repository.** `apps/web` is an empty slot.

## Architecture

```mermaid
flowchart LR
  W[Web app - not included] -->|REST| API
  W -.->|user-signed transactions, Phase 4| ETH[(Ethereum)]
  API --> PG[(PostgreSQL)]
  API --> R[(Redis)]
  API --> IPFS[IPFS / Pinata]
  ETH -->|logs| IDX[Indexer] --> PG
  PG -->|outbox| WRK[Worker] --> R
  WRK --> IPFS
```

## Features

- Creator-owned ERC-721 collections with ERC-2981 royalties (max 10%)
- Non-custodial listings, 2.5% marketplace fee (max 5%), pull-payment withdrawals
- Sign-In with Ethereum, HTTP-only sessions, CSRF protection
- Reorg-aware, idempotent indexer; transactional outbox into BullMQ
- IPFS uploads with a Pinata adapter and an offline test adapter

## Quick start

Needs Node 22+, pnpm 10, [Foundry](https://getfoundry.sh) 1.7.1 and Docker. On Windows use WSL2 Ubuntu.

```bash
curl -L https://foundry.paradigm.xyz | bash && foundryup --install v1.7.1
pnpm install
cp .env.example .env
```

Everything in Docker:

```bash
docker compose up -d --build
curl http://127.0.0.1:4000/health/ready
```

Lightweight (only databases and Anvil in Docker):

```bash
pnpm infra:up
pnpm contracts:build
pnpm contracts:deploy:local --seed   # prints three values to put in .env
# --seed writes demo files to the default local storage folder; export LOCAL_STORAGE_DIR if you changed it
pnpm db:generate && pnpm db:migrate && pnpm db:seed
pnpm dev
```

## Commands

| Command | Purpose |
| --- | --- |
| `pnpm infra:up` / `pnpm infra:down` | Start or stop local infrastructure (data is kept) |
| `pnpm db:generate` / `db:migrate` / `db:seed` | Prisma client, migrations, demo profile |
| `pnpm contracts:build` / `contracts:test` | Compile and test Solidity |
| `pnpm contracts:deploy:local` / `contracts:export` | Deploy to Anvil, regenerate ABIs |
| `pnpm test` | Unit tests |
| `pnpm test:integration` / `test:e2e` | Need PostgreSQL, Redis and Foundry; they start their own Anvil |
| `pnpm lint` / `typecheck` / `build` / `validate` | Quality gates (`validate` runs everything) |

## Layout

```
apps/       api  indexer  worker  web (empty)
packages/   contracts  database  shared  blockchain  config  api-client
infra/      docker  scripts
tests/      integration  e2e
docs/
```

## Documentation

[Architecture](docs/ARCHITECTURE.md) · [Contracts](docs/SMART_CONTRACTS.md) · [API](docs/API.md) · [Database](docs/DATABASE.md) · [Indexer](docs/INDEXER.md) · [Deployment](docs/DEPLOYMENT.md) · [Security](docs/SECURITY.md) · [Phase 4](docs/PHASE_4_INTEGRATION.md) · [Test report](docs/TEST_REPORT.md)
