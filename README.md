
<div align="center">

<img src="./public/brand/ethereum.svg" alt="Ethereum" height="100"/>

# T R O V E

### DIGITAL TREASURES, REIMAGINED.

**A non-custodial NFT marketplace built on Ethereum.**

Discover. Create. Collect. Own.

<br/>

![Ethereum](https://img.shields.io/badge/ETHEREUM-SEPOLIA-0D0D0F?style=for-the-badge&logo=ethereum&logoColor=C2AFFB)
![Web3](https://img.shields.io/badge/WEB3-NFT_MARKETPLACE-0D0D0F?style=for-the-badge&logo=web3dotjs&logoColor=C2AFFB)
![Docker](https://img.shields.io/badge/DOCKER-PUBLISHED-0D0D0F?style=for-the-badge&logo=docker&logoColor=2496ED)
![Status](https://img.shields.io/badge/STATUS-TESTNET-0D0D0F?style=for-the-badge&logoColor=FFFFFF)

<br/>

[Product Gallery](#-product-gallery) ·
[Architecture](#-system-architecture) ·
[On-Chain Verification](#-on-chain-verification) ·
[Docker Hub](#-docker-installation) ·
[Get Started](#-getting-started)

<br/>

<img src="./screenshots/01-home.png" alt="TROVE Homepage" width="100%"/>

</div>

---

## ◈ What is TROVE?

TROVE is a full-stack Ethereum NFT marketplace that brings digital art, decentralized ownership and modern software engineering together in one seamless experience.

Built around an **Obsidian Luxury** visual identity, TROVE allows users to explore curated digital collections, connect Ethereum wallets, mint NFTs, list artwork and execute on-chain purchases without surrendering custody of their assets.

Behind the interface lies an architecture powered by Solidity smart contracts, blockchain indexing, asynchronous workers, persistent databases and decentralized media storage.

> Ownership is verified on-chain. The marketplace is the experience.

---

## ◈ Core Features

| Feature | Description |
|---|---|
| **NFT Marketplace** | Explore digital artwork, collections, listings and ownership history. |
| **NFT Minting** | Create ERC-721 NFTs with custom artwork, metadata and attributes. |
| **Non-Custodial Trading** | Buy and sell NFTs directly through Ethereum smart contracts. |
| **Wallet Integration** | Connect compatible Ethereum wallets, including Phantom and MetaMask. |
| **Blockchain Indexing** | Synchronize blockchain events with the marketplace database. |
| **Wallet Authentication** | Sign-In with Ethereum (SIWE) and secure session management. |
| **Creator Royalties** | ERC-2981 royalty support for NFT creators. |
| **Decentralized Storage** | Store artwork and metadata using IPFS and Pinata. |
| **Asynchronous Processing** | Background jobs powered by Redis and BullMQ. |
| **Containerized Backend** | Published Docker image for portable backend deployment. |
| **Responsive Experience** | A premium interface designed for desktop and mobile. |

---

## ◈ Product Gallery

<div align="center">

### 01 — The Marketplace

<img src="./screenshots/01-home.png" alt="TROVE landing page" width="100%"/>

<sub>An immersive gateway to the world of digital collectibles.</sub>

<br/><br/>

### 02 — Curated Collections

<img src="./screenshots/02-collections.png" alt="NFT collections" width="100%"/>

<sub>Discover curated collections and distinctive digital artwork.</sub>

<br/><br/>

### 03 — Explore

<img src="./screenshots/03-explore.png" alt="NFT exploration interface" width="100%"/>

<sub>Browse, search and filter the TROVE demo catalog.</sub>

<br/><br/>

### 04 — NFT Details

<img src="./screenshots/04-sunband-detail.png" alt="Sunband NFT details" width="100%"/>

<sub>Artwork, attributes, transaction activity and blockchain ownership.</sub>

<br/><br/>

### 05 — Mobile Experience

<img src="./screenshots/05-home-mobile.png" alt="TROVE mobile experience" width="32%"/>

<sub>Designed to feel just as premium on smaller screens.</sub>

</div>

---

## ◈ On-Chain Verification

<div align="center">

<img src="./public/brand/ethereum.svg" height="56" alt="Ethereum"/>

### FROM LISTING TO OWNERSHIP

A real NFT purchase executed on the Ethereum Sepolia testnet.

![Verified](https://img.shields.io/badge/TRANSACTION-FINALIZED-0D0D0F?style=for-the-badge&logo=ethereum&logoColor=C2AFFB)
![Indexed](https://img.shields.io/badge/OWNERSHIP-INDEXED-0D0D0F?style=for-the-badge&logoColor=C2AFFB)

</div>

| Transaction Details | Information |
|---|---|
| NFT | Sunband |
| Collection | Character Vault |
| Network | Ethereum Sepolia |
| Chain ID | `11155111` |
| Sale Price | `0.001 ETH` |
| Wallet | Phantom |
| Transaction Status | Finalized |
| Marketplace Listing | Closed |
| Ownership | Transferred to buyer |

<div align="center">

### Before Purchase

<img src="./screenshots/06-sunband-before-purchase.png" width="100%" alt="Sunband active listing"/>

<sub>Active listing with smart contract self-purchase protection.</sub>

<br/><br/>

### Transaction Finalized

<img src="./screenshots/07-sunband-finalized.png" width="100%" alt="Finalized Sepolia transaction"/>

<sub>Successful on-chain purchase and updated ownership.</sub>

<br/><br/>

### Ownership Updated

<img src="./screenshots/08-sunband-owned-in-trove.png" width="100%" alt="Sunband in the buyer's account"/>

<sub>The purchased NFT appears in the buyer's TROVE account after blockchain indexing.</sub>

<br/><br/>

<a href="https://sepolia.etherscan.io/tx/0x62ac99b2fcecc1097854902d38de9b8f2e7cc2cd8fa127f8c2b43b7012c84cee">
  <img src="https://img.shields.io/badge/VIEW_TRANSACTION-ETHERSCAN-0D0D0F?style=for-the-badge&logo=ethereum&logoColor=C2AFFB" alt="View verified transaction"/>
</a>

</div>

---

## ◈ System Architecture

TROVE separates the user experience, blockchain execution, application services and data synchronization into independent architectural layers.

<div align="center">

<img src="./TROVE%20Ethereum%20Marketplace%20System%20Flow%20%281%29.png" alt="TROVE Ethereum Marketplace System Architecture" width="100%"/>

<br/>

<sub>End-to-end system architecture of the TROVE Ethereum NFT marketplace.</sub>

</div>

---

## ◈ Technology Stack

<div align="center">

### Frontend

![Next.js](https://img.shields.io/badge/Next.js-0D0D0F?style=for-the-badge&logo=nextdotjs&logoColor=FFFFFF)
![React](https://img.shields.io/badge/React-0D0D0F?style=for-the-badge&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-0D0D0F?style=for-the-badge&logo=typescript&logoColor=3178C6)
![TailwindCSS](https://img.shields.io/badge/Tailwind_CSS-0D0D0F?style=for-the-badge&logo=tailwindcss&logoColor=38BDF8)
![Motion](https://img.shields.io/badge/Motion-0D0D0F?style=for-the-badge&logo=framer&logoColor=C2AFFB)

### Blockchain

![Ethereum](https://img.shields.io/badge/Ethereum-0D0D0F?style=for-the-badge&logo=ethereum&logoColor=C2AFFB)
![Solidity](https://img.shields.io/badge/Solidity-0D0D0F?style=for-the-badge&logo=solidity&logoColor=FFFFFF)
![Foundry](https://img.shields.io/badge/Foundry-0D0D0F?style=for-the-badge&logoColor=FFFFFF)
![Viem](https://img.shields.io/badge/Viem-0D0D0F?style=for-the-badge&logoColor=FFFFFF)
![Alchemy](https://img.shields.io/badge/Alchemy-0D0D0F?style=for-the-badge&logo=alchemy&logoColor=7C9AFF)

### Backend & Database

![Node.js](https://img.shields.io/badge/Node.js-0D0D0F?style=for-the-badge&logo=nodedotjs&logoColor=68A063)
![Express](https://img.shields.io/badge/Express.js-0D0D0F?style=for-the-badge&logo=express&logoColor=FFFFFF)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-0D0D0F?style=for-the-badge&logo=postgresql&logoColor=6999D4)
![Prisma](https://img.shields.io/badge/Prisma-0D0D0F?style=for-the-badge&logo=prisma&logoColor=C2AFFB)
![Redis](https://img.shields.io/badge/Redis-0D0D0F?style=for-the-badge&logo=redis&logoColor=DC382D)
![BullMQ](https://img.shields.io/badge/BullMQ-0D0D0F?style=for-the-badge&logoColor=FFFFFF)

### Infrastructure & DevOps

![Docker](https://img.shields.io/badge/Docker-0D0D0F?style=for-the-badge&logo=docker&logoColor=2496ED)
![Docker Hub](https://img.shields.io/badge/Docker_Hub-0D0D0F?style=for-the-badge&logo=docker&logoColor=2496ED)
![Vercel](https://img.shields.io/badge/Vercel-0D0D0F?style=for-the-badge&logo=vercel&logoColor=FFFFFF)
![Render](https://img.shields.io/badge/Render-0D0D0F?style=for-the-badge&logo=render&logoColor=C2AFFB)
![Neon](https://img.shields.io/badge/Neon-0D0D0F?style=for-the-badge&logo=neon&logoColor=00E599)
![IPFS](https://img.shields.io/badge/IPFS-0D0D0F?style=for-the-badge&logo=ipfs&logoColor=65C2CB)
![pnpm](https://img.shields.io/badge/pnpm-0D0D0F?style=for-the-badge&logo=pnpm&logoColor=F69220)
![GitHub Actions](https://img.shields.io/badge/GitHub_Actions-0D0D0F?style=for-the-badge&logo=githubactions&logoColor=2088FF)

</div>

---

## ◈ Project Structure

```text
TROVE/
│
├── app/                      # Next.js application routes
├── components/               # Reusable interface components
├── lib/                      # Frontend utilities and Web3 integration
├── public/                   # Artwork, branding and static assets
│   └── brand/                # TROVE and Ethereum logos
│
├── backend/
│   ├── apps/
│   │   ├── api/              # REST API and authentication
│   │   ├── indexer/          # Blockchain event synchronization
│   │   └── worker/           # Background job processing
│   │
│   ├── packages/
│   │   ├── contracts/        # Solidity smart contracts
│   │   ├── database/         # Prisma and database schema
│   │   ├── blockchain/       # Ethereum integrations
│   │   ├── shared/           # Shared types and utilities
│   │   ├── config/           # Runtime configuration
│   │   └── api-client/       # API client
│   │
│   ├── infra/                # Docker and infrastructure
│   ├── tests/                # Integration and E2E tests
│   ├── docs/                 # Backend documentation
│   └── docker-compose.yml
│
├── screenshots/              # Product and transaction screenshots
├── scripts/                  # Verification and development scripts
├── .github/                  # CI/CD workflows
├── DEPLOYMENT.md
├── TEST_REPORT.md
└── README.md
```

---

## ◈ Docker Installation

<div align="center">

<img src="https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/docker/docker-original.svg" width="130" alt="Docker"/>

### BUILD ONCE. RUN ANYWHERE.

TROVE's backend container image is published on Docker Hub.

<br/>

[![Docker Hub](https://img.shields.io/badge/DOCKER_HUB-TROVE_BACKEND-2496ED?style=for-the-badge&logo=docker&logoColor=FFFFFF)](https://hub.docker.com/r/swastik7/trove-backend)
[![Docker Pulls](https://img.shields.io/docker/pulls/swastik7/trove-backend?style=for-the-badge&logo=docker&logoColor=2496ED&color=0D0D0F)](https://hub.docker.com/r/swastik7/trove-backend)
[![Docker Image Size](https://img.shields.io/docker/image-size/swastik7/trove-backend/latest?style=for-the-badge&logo=docker&logoColor=2496ED&color=0D0D0F)](https://hub.docker.com/r/swastik7/trove-backend/tags)

</div>

### Published Container Image

| Image | Tag | Platform |
|---|---|---|
| `swastik7/trove-backend` | `latest` | Linux AMD64 |
| `swastik7/trove-backend` | `822dbe9` | Linux AMD64 |

### 01 — Pull the Docker Image

```bash
docker pull swastik7/trove-backend:latest
```

To pull the commit-specific release:

```bash
docker pull swastik7/trove-backend:822dbe9
```

### 02 — Verify the Image

```bash
docker images swastik7/trove-backend
```

### 03 — Configure the Backend

Clone the repository to access the environment template:

```bash
git clone https://github.com/swastikjha008-jpg/TROVE.git

cd TROVE

cp backend/production.env.example backend/.env.production
```

Configure your PostgreSQL, Redis, Ethereum RPC, Pinata and session credentials before deploying.

### 04 — Run the Backend

For the combined Render-compatible backend image:

```bash
docker run -d \
  --name trove-backend \
  --env-file backend/.env.production \
  -p 127.0.0.1:10000:10000 \
  swastik7/trove-backend:latest
```

> Use a dedicated testnet database. The combined backend starts database migrations as part of initialization.

### 05 — Monitor the Container

```bash
docker ps

docker logs -f trove-backend
```

Check the backend health:

```bash
curl http://localhost:10000/health/ready
```

### Docker Compose — Local Development

To build the complete local backend development environment from source:

```bash
docker compose -f backend/docker-compose.yml up -d --build
```

| Service | Responsibility |
|---|---|
| API | Authentication and marketplace endpoints |
| Indexer | Blockchain event synchronization |
| Worker | Asynchronous background processing |
| PostgreSQL | Persistent application data |
| Redis | Job queues and caching |
| Anvil | Local Ethereum development blockchain |
| Migration Service | Database schema initialization |
| Contracts Init | Local smart contract deployment |

Stop the environment:

```bash
docker compose -f backend/docker-compose.yml down
```

<div align="center">

<br/>

<a href="https://hub.docker.com/r/swastik7/trove-backend/tags">
  <img src="https://img.shields.io/badge/EXPLORE_CONTAINER-TAGS-0D0D0F?style=for-the-badge&logo=docker&logoColor=2496ED"/>
</a>

</div>

---

## ◈ Getting Started

### Prerequisites

- Node.js 22+
- Corepack and pnpm
- Docker and Docker Compose
- Foundry for smart contract development
- An Ethereum-compatible wallet

### 01 — Clone the Repository

```bash
git clone https://github.com/swastikjha008-jpg/TROVE.git

cd TROVE
```

### 02 — Install Dependencies

```bash
corepack enable

pnpm install --frozen-lockfile
```

The frontend uses pnpm `11.11.0`, while the independent backend workspace uses pnpm `10.28.0`.

### 03 — Configure Environment

```bash
cp .env.example .env.local
```

Frontend environment variables:

```env
TROVE_API_URL=http://127.0.0.1:4000
TROVE_IPFS_GATEWAY=https://gateway.pinata.cloud
NEXT_PUBLIC_TROVE_SEPOLIA_RPC_URL=https://ethereum-sepolia-rpc.publicnode.com
NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=
```

For the combined Docker backend, change `TROVE_API_URL` to `http://127.0.0.1:10000`.

Never commit populated environment files, API keys or wallet private keys.

### 04 — Start the Local Backend

```bash
docker compose -f backend/docker-compose.yml up -d --build
```

This starts the local Anvil development environment.

For Ethereum Sepolia functionality, use the Sepolia backend configuration or the published backend container with valid testnet credentials.

### 05 — Start the Frontend

```bash
pnpm dev
```

Open:

```text
http://localhost:3000
```

Navigate to `/testnet` to access blockchain-backed marketplace functionality with a configured Sepolia backend.

The curated demo catalog can also be explored independently of the backend.

---

## ◈ Testing & Reliability

The recorded release verification covers frontend compilation, Solidity smart contracts, API integration, blockchain indexing and wallet checkout.

<div align="center">

![Contract Tests](https://img.shields.io/badge/SOLIDITY-36_TESTS_PASSED-0D0D0F?style=for-the-badge&logo=solidity&logoColor=C2AFFB)
![Backend Tests](https://img.shields.io/badge/BACKEND-41_TESTS_PASSED-0D0D0F?style=for-the-badge&logo=nodedotjs&logoColor=C2AFFB)
![Build](https://img.shields.io/badge/RELEASE_BUILD-PASSED-0D0D0F?style=for-the-badge&logo=githubactions&logoColor=C2AFFB)
![Docker](https://img.shields.io/badge/DOCKER-PUBLISHED-0D0D0F?style=for-the-badge&logo=docker&logoColor=2496ED)

</div>

### Recorded Verification Results

| Validation | Result |
|---|---|
| Frontend lint and type checking | Passed |
| Next.js production build | Passed |
| Solidity smart contract tests | 36 passed |
| Backend unit and integration tests | 41 passed |
| PostgreSQL migrations | Passed |
| Docker image builds | Passed |
| Docker Hub publication | Published |
| Wallet checkout verification | Passed |
| Sepolia contract verification | Passed |
| Real Sepolia NFT purchase | Passed |

See the complete [verification report](./TEST_REPORT.md) for reproduction steps and limitations.

### Run Frontend Checks

```bash
pnpm lint

pnpm typecheck

pnpm build
```

### Run Backend Checks

```bash
cd backend

pnpm install --frozen-lockfile
pnpm db:generate
pnpm lint
pnpm typecheck
pnpm contracts:test
pnpm test
pnpm build
```

---

## ◈ Deployment Architecture

| Service | Platform |
|---|---|
| Next.js Frontend | Vercel |
| Backend API | Render / Docker |
| Blockchain Indexer | Render / Docker |
| Background Worker | Render / Docker |
| Container Registry | Docker Hub |
| PostgreSQL | Neon |
| Redis | Redis Cloud |
| NFT Storage | Pinata / IPFS |
| Ethereum RPC | Alchemy |
| Blockchain Network | Ethereum Sepolia |

TROVE is designed for containerized backend deployment with managed persistent infrastructure.

For deployment configuration, environment variables, database migrations and rollback instructions, refer to [DEPLOYMENT.md](./DEPLOYMENT.md).

---

## ◈ Security

TROVE incorporates security mechanisms across the blockchain and application layers:

- Non-custodial wallet-signed transactions.
- Smart contract self-purchase protection.
- ERC-721 ownership and approval verification.
- Sign-In with Ethereum authentication.
- HTTP-only sessions and CSRF protection.
- Transaction validation and duplicate event prevention.
- Reorganization-aware blockchain indexing.
- Environment-based secret management.

> [!IMPORTANT]
> TROVE is an educational testnet project. Its smart contracts have not undergone an independent security audit. Do not use real funds or deploy them to Ethereum mainnet without further security validation and auditing.

---

## ◈ Documentation

| Resource | Description |
|---|---|
| [Deployment Guide](./DEPLOYMENT.md) | Hosting and production configuration |
| [Release Overview](./RELEASE.md) | Release details and verification context |
| [Test Report](./TEST_REPORT.md) | Recorded testing and validation |
| [Backend Documentation](./backend/README.md) | Backend setup and architecture |
| [API Reference](./backend/docs/API.md) | API endpoints and integration |
| [Smart Contracts](./backend/docs/SMART_CONTRACTS.md) | Contract architecture and behavior |
| [Screenshot Gallery](./screenshots/README.md) | Complete product demonstrations |
| [Docker Hub](https://hub.docker.com/r/swastik7/trove-backend) | Published backend container |

---

## ◈ Design Philosophy

**Obsidian Luxury.**

TROVE combines deep black surfaces, soft Ethereum-inspired lavender accents, expressive typography and carefully crafted interactions.

The original TROVE gemstone identity represents digital value, while the Ethereum diamond represents verifiable ownership.

Design foundations include selected components from [21st.dev](https://21st.dev), including Floodesign's hero section and dev.yadhakim's Elegant Carousel.

Ethereum branding is inspired by the official [Ethereum brand assets](https://ethereum.org/assets).

---

<div align="center">

<img src="./public/brand/trove-symbol.svg" width="64" alt="TROVE"/>

### Built by Swastik Jha

**Full-Stack Developer · DevOps · Web3**

<br/>

<a href="https://github.com/swastikjha008-jpg">
  <img src="https://img.shields.io/badge/GITHUB-SWASTIK-0D0D0F?style=for-the-badge&logo=github&logoColor=C2AFFB"/>
</a>
<a href="https://hub.docker.com/u/swastik7">
  <img src="https://img.shields.io/badge/DOCKER_HUB-SWASTIK7-0D0D0F?style=for-the-badge&logo=docker&logoColor=2496ED"/>
</a>

<br/><br/>

*Building at the intersection of software engineering and decentralized technology.*

<br/>

**T R O V E**

<sub>Discover the rare. Own the extraordinary.</sub>

<br/><br/>

<img src="./public/brand/ethereum.svg" width="20" alt="Ethereum"/>

</div>
