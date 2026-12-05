
<div align="center">

<img src="./public/brand/ethereum.svg" alt="Ethereum" height="100" />

# T R O V E

### DIGITAL TREASURES, REIMAGINED.

**A non-custodial NFT marketplace built on Ethereum.**

Discover. Create. Collect. Own.

<br/>

![Ethereum](https://img.shields.io/badge/ETHEREUM-SEPOLIA-0D0D0F?style=for-the-badge&logo=ethereum&logoColor=C2AFFB)
![Web3](https://img.shields.io/badge/WEB3-NFT_MARKETPLACE-0D0D0F?style=for-the-badge&logo=web3dotjs&logoColor=C2AFFB)
![Status](https://img.shields.io/badge/STATUS-TESTNET-0D0D0F?style=for-the-badge&logoColor=FFFFFF)

[Explore the Architecture](#-system-architecture) ·
[Preview TROVE](#-product-gallery) ·
[Verified Transaction](#-on-chain-verification) ·
[Get Started](#-getting-started)

<br/>

<img src="./screenshots/01-home.png" alt="TROVE Homepage" width="100%"/>

</div>

---

## ◈ What is TROVE?

TROVE is a full-stack Ethereum NFT marketplace that brings digital art, blockchain ownership and modern web engineering together in one seamless experience.

Built around an **Obsidian Luxury** visual identity, TROVE allows users to explore curated digital collections, connect Ethereum wallets, mint NFTs, list artwork and execute real on-chain purchases without surrendering custody of their assets.

TROVE combines a modern frontend with Solidity smart contracts, a blockchain indexer, asynchronous workers and decentralized media storage.

> Ownership is verified on-chain. The marketplace is the experience.

---

## ◈ Core Features

| Feature | Description |
|---|---|
| **NFT Marketplace** | Explore artworks, collections, listings and ownership history. |
| **NFT Minting** | Create ERC-721 NFTs with custom artwork, metadata and attributes. |
| **Non-Custodial Trading** | Buy and sell NFTs through Ethereum smart contracts. |
| **Wallet Integration** | Connect detected Ethereum wallets, including Phantom and MetaMask. |
| **Blockchain Indexing** | Synchronize on-chain events with the marketplace database. |
| **Wallet Authentication** | Sign-In with Ethereum (SIWE) and secure session management. |
| **Creator Royalties** | ERC-2981 royalty support for NFT creators. |
| **Decentralized Storage** | Store artwork and metadata using IPFS and Pinata. |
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

<sub>The purchased NFT appears in the buyer's TROVE account after indexing.</sub>

<br/><br/>

<a href="https://sepolia.etherscan.io/tx/0x62ac99b2fcecc1097854902d38de9b8f2e7cc2cd8fa127f8c2b43b7012c84cee">
<img src="https://img.shields.io/badge/VIEW_TRANSACTION-ETHERSCAN-0D0D0F?style=for-the-badge&logo=ethereum&logoColor=C2AFFB" alt="View verified transaction"/>
</a>

</div>

---

## ◈ System Architecture

TROVE separates the user experience, blockchain execution and data synchronization into independent architectural layers.

```mermaid
%%{init: {'theme':'dark','themeVariables':{'primaryColor':'#18181B','primaryTextColor':'#EDE9FE','primaryBorderColor':'#A78BFA','lineColor':'#A78BFA','secondaryColor':'#111113','tertiaryColor':'#222226'}}}%%
flowchart TD
    U[User] --> WEB[Next.js Frontend]

    WEB --> WALLET[Ethereum Wallet]
    WEB --> API[Backend API]

    WALLET --> SC[Solidity Smart Contracts]
    SC --> ETH[Ethereum Sepolia]

    ETH --> INDEXER[Blockchain Indexer]
    INDEXER --> DB[(PostgreSQL)]

    API --> DB
    API --> REDIS[(Redis / BullMQ)]
    API --> IPFS[Pinata / IPFS]

    DB --> WORKER[Background Worker]
    REDIS --> WORKER
    WORKER --> IPFS
```

### Architecture Breakdown

| Layer | Responsibility |
|---|---|
| Frontend | User interaction, NFT discovery and transaction controls. |
| Wallet | Account selection, signatures and transaction approval. |
| Smart Contracts | NFT ownership, minting, listings, sales and royalties. |
| API | Authentication, metadata, user profiles and marketplace queries. |
| Indexer | Synchronizes Ethereum events and ownership records. |
| Worker | Asynchronous jobs, metadata processing and background tasks. |
| PostgreSQL | Indexed marketplace data and application records. |
| Redis | Caching, queues and asynchronous job coordination. |
| IPFS | Decentralized NFT artwork and metadata storage. |

---

## ◈ NFT Transaction Lifecycle

```mermaid
%%{init: {'theme':'dark','themeVariables':{'primaryColor':'#18181B','primaryTextColor':'#F5F5F7','primaryBorderColor':'#A78BFA','lineColor':'#A78BFA'}}}%%
flowchart TD
    A[Connect Ethereum Wallet]
    A --> B[Select NFT]
    B --> C[Review Price and Gas]
    C --> D[Approve Transaction]
    D --> E[Smart Contract Execution]
    E --> F[Transaction Confirmed]
    F --> G[Blockchain Event Indexed]
    G --> H[Marketplace State Updated]
    H --> I[NFT Appears in Buyer Account]
```

The smart contract remains the source of truth for NFT ownership. PostgreSQL maintains an indexed representation for efficient marketplace queries.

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

### Infrastructure

![Docker](https://img.shields.io/badge/Docker-0D0D0F?style=for-the-badge&logo=docker&logoColor=2496ED)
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
├── app/                    # Next.js application routes
├── components/             # Reusable interface components
├── lib/                    # Frontend utilities and Web3 integration
├── public/                 # Artwork, branding and static assets
│   └── brand/              # TROVE and Ethereum logos
│
├── backend/
│   ├── apps/
│   │   ├── api/             # REST API and authentication
│   │   ├── indexer/         # Blockchain event synchronization
│   │   └── worker/          # Background job processing
│   │
│   ├── packages/
│   │   ├── contracts/       # Solidity smart contracts
│   │   ├── database/        # Prisma and database schema
│   │   ├── blockchain/      # Ethereum integrations
│   │   ├── shared/          # Shared types and utilities
│   │   ├── config/          # Runtime configuration
│   │   └── api-client/      # API client
│   │
│   ├── infra/               # Docker and infrastructure scripts
│   ├── tests/               # Integration and end-to-end tests
│   └── docs/                # Backend documentation
│
├── screenshots/             # Product and transaction screenshots
├── scripts/                 # Verification and development scripts
├── .github/                 # CI/CD workflows
├── DEPLOYMENT.md
├── TEST_REPORT.md
└── README.md
```

---

## ◈ Getting Started

### Prerequisites

- Node.js
- Corepack and pnpm
- Docker & Docker Compose
- Foundry for smart contract development
- An Ethereum-compatible wallet

### 01 — Clone the Repository

```bash
git clone https://github.com/swastikjha008-jpg/TROVE---Nft-Marketplace.git

cd TROVE---Nft-Marketplace
```

### 02 — Install Dependencies

```bash
corepack enable
pnpm install --frozen-lockfile
```

The frontend uses pnpm 11.11.0, while the independent backend workspace uses pnpm 10.28.0.

### 03 — Configure Environment

```bash
cp .env.example .env.local
```

Configure the frontend environment variables as required:

```env
TROVE_API_URL=http://localhost:4000
TROVE_IPFS_GATEWAY=
NEXT_PUBLIC_TROVE_SEPOLIA_RPC_URL=
NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=
```

For the production backend, use the supplied environment template:

```bash
cd backend
cp production.env.example .env.production
```

Populate the template with your PostgreSQL, Redis, Alchemy, Pinata and session configuration.

**Never commit populated environment files or private keys.**

### 04 — Start the Local Backend

From the repository root:

```bash
docker compose -f backend/docker-compose.yml up -d --build
```

### 05 — Start the Frontend

```bash
pnpm dev
```

Open:

```text
http://localhost:3000
```

For blockchain-backed marketplace functionality, navigate to `/testnet`.

The curated demo catalog can also be explored independently of the backend.

---

## ◈ Testing & Reliability

The recorded release verification covers frontend compilation, Solidity smart contracts, API integration, blockchain indexing and wallet checkout.

<div align="center">

![Contract Tests](https://img.shields.io/badge/SOLIDITY-36_TESTS_PASSED-0D0D0F?style=for-the-badge&logo=solidity&logoColor=C2AFFB)
![Backend Tests](https://img.shields.io/badge/BACKEND-41_TESTS_PASSED-0D0D0F?style=for-the-badge&logo=nodedotjs&logoColor=C2AFFB)
![Build](https://img.shields.io/badge/RELEASE_BUILD-PASSED-0D0D0F?style=for-the-badge&logo=githubactions&logoColor=C2AFFB)

</div>

### Recorded Verification Results

| Validation | Result |
|---|---|
| Frontend lint and type checking | Passed |
| Next.js production build | Passed |
| Solidity contract tests | 36 passed |
| Backend unit and integration tests | 41 passed |
| PostgreSQL migrations | Passed |
| Docker image builds | Passed |
| Wallet checkout verification | Passed |
| Sepolia contract verification | Passed |
| Real Sepolia NFT purchase | Passed |
| Live production hosting | Deployment in progress |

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
| Backend API | Render |
| Blockchain Indexer | Render |
| Background Worker | Render |
| PostgreSQL | Neon |
| Redis | Redis Cloud |
| NFT Storage | Pinata / IPFS |
| Ethereum RPC | Alchemy |
| Network | Ethereum Sepolia |

The hosted deployment is being prepared for the Render and Vercel environments.

For deployment configuration, environment variables, migrations and rollback instructions, refer to [DEPLOYMENT.md](./DEPLOYMENT.md).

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
> TROVE is a testnet and educational project. Its smart contracts have not undergone an independent security audit. Do not use real funds or deploy them to Ethereum mainnet without proper auditing and further security validation.

---

## ◈ Documentation

| Document | Description |
|---|---|
| [Deployment Guide](./DEPLOYMENT.md) | Hosting and production configuration |
| [Release Overview](./RELEASE.md) | Release details and verified deployment context |
| [Test Report](./TEST_REPORT.md) | Recorded testing and validation results |
| [Backend Documentation](./backend/README.md) | Backend setup and architecture |
| [API Reference](./backend/docs/API.md) | API endpoints and integration |
| [Smart Contracts](./backend/docs/SMART_CONTRACTS.md) | Contract architecture and behavior |
| [Screenshot Gallery](./screenshots/README.md) | Complete product demonstrations |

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

<a href="https://github.com/swastikjha008-jpg">
<img src="https://img.shields.io/badge/GITHUB-SWASTIK-0D0D0F?style=for-the-badge&logo=github&logoColor=C2AFFB"/>
</a>

<br/><br/>

*Building at the intersection of software engineering and decentralized technology.*

<br/>

**T R O V E**

<sub>Discover the rare. Own the extraordinary.</sub>

<br/>

<img src="./public/brand/ethereum.svg" width="20" alt="Ethereum"/>

</div>
