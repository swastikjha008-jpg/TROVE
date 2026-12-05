# TROVE debugging report

Updated 5 December 2026.

## Architecture and baseline

The frontend is a standalone Next.js 16.4.6 and React 19.3.1 app using Viem 2.58.10 and component-local request state. The backend has a separate pnpm workspace with Express, Prisma 7.10.1, PostgreSQL, Redis, BullMQ, a durable indexer, and Solidity 0.8.30 contracts. The workspace package managers are pnpm 11.11.0 at the root and 10.28.0 under backend. The frontend uses pnpm's hoisted linker for Windows OneDrive compatibility. There is no Wagmi or TanStack Query layer. The attached archive contains the same project layout and historical backend reports. This change targets the existing working directory and leaves its environment files intact.

The original Sunband report involved the seller account on Brave with Phantom. Source inspection showed that the shared connection hook invoked SIWE as soon as an injected wallet was chosen. It derived the displayed address from the session and discarded the provider on account, chain, or disconnect events. Checkout required that session and used indexed data plus a generic receipt-success check. It could not independently confirm a sale or show new ownership before indexing.

Read-only Sepolia checks confirmed the configured chain ID, registered collection, contract relationship, matching local compiled runtime code after masking immutable slots, and listing #1 at block 12276566. At that block, the seller owned token #1, the transfer was approved, and the listing was executable at exactly 1000000000000000 wei. The user subsequently purchased Sunband with a second Phantom account in Brave. Its receipt succeeded in block 12276728 and was independently verified as finalized. The TROVE API reported the sale indexed, and the buyer's account displayed Sunband under Owned artwork. [Sepolia receipt](https://sepolia.etherscan.io/tx/0x62ac99b2fcecc1097854902d38de9b8f2e7cc2cd8fa127f8c2b43b7012c84cee)

## Wallet and authentication

- Wallet discovery uses EIP-6963, named injected fallbacks, and Phantom's Ethereum provider. Connected state comes from that provider's accounts and chain. Account and chain events invalidate stale state, and focus or visibility changes reread the provider. Only authorized connections are restored.
- Sign in with Ethereum is an explicit account action on the testnet marketplace. A buyer can submit an on-chain purchase without SIWE. Account mismatch removes access to the previous session and signs it out. Successful SIWE rotates the prior cookie's server session. Origin, CSRF, nonce replay protection, domain, URI, chain, signature and expiry validation remain enforced.
- WalletConnect is optional and only configured for Sepolia. The AppKit wallet transitive dependency uses a scoped Zod 4.6.7 override for the upstream memory exhaustion advisory. [GitHub Advisory Database](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5) Live Reown project and QR validation requires the deployment project ID and a wallet with Sepolia support.

## Purchase pipeline

- Catalog and testnet listings share review, submission, and receipt handling in components/live/purchase.tsx and lib/live/client.ts. Reads target the configured chain independently of the selected signing provider. The listing is read at checkout and validated against its indexed identity, price and seller before simulation.
- The contract simulation enforces current owner, ownership version, transfer approval, registration and pause state. The buyer sees the wallet, exact price and estimated maximum fee. The signer and chain are checked again immediately before wallet submission.
- A submitted hash and its intended purchase are stored in tab session storage. The UI verifies the marketplace NFTSold event against the intended buyer, seller, collection, token, listing and price, reads ownership and listing state at the receipt block, and checks canonicality. It distinguishes mined, indexing and finalized states and returns to checking if the receipt block is reorganized. Backend projections reconcile separately.
- Catalog ownership is shown alongside the Sepolia listing and independently of the artwork's demo metadata. Indexing lag does not prevent receipt verification.

## Indexer and cache

The indexer keeps adaptive log batches, discovery, ordered projections, transactional cursors, checkpoints, replay, and durable metadata jobs. WebSocket new-head notifications can wake the HTTP loop, which continues polling and backs off on RPC failures. Configured finalized mode waits when the finalized tag is unavailable. Cache invalidation runs after commit with the durable outbox as fallback. The indexer logs processing duration, head lag and eligible lag. See TEST_REPORT.md for scope and results of measurements.

## Changes and security review

Main changes are in components/live, lib/live, the catalog route, backend API auth and configuration, the backend indexer, and the isolated test harness. Deployment wiring lives in vercel.json, backend/docker-compose.production.yml, and .github/workflows/validation.yml. Solidity and the existing Sepolia deployment were retained. Review covered self-purchase, exact value, stale listing checks, non-reentrant purchase and withdrawal, separate proceeds credits, pause and session controls. Contract unit, fuzz and invariant tests and backend lifecycle tests exercised those paths. See DEPLOYMENT.md for production prerequisites and the Phantom checklist.

## Next verification

The production frontend build, 36 Foundry tests, 41 backend tests, and the deterministic headless checkout fixture passed. The full local sale took 491 ms from the confirmed Anvil receipt to the indexed API response in one measurement. The release images built and the running-service images contained the Sepolia manifest. See TEST_REPORT.md for the command results.

Live Brave and Phantom acceptance passed for Sunband. Verify WalletConnect with an origin-restricted project ID, Pinata uploads with configured credentials, and the selected production host. The GitHub Actions workflow still needs its first remote run.

