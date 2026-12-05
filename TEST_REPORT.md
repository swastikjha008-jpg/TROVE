# TROVE verification on 5 December 2026

| Check | Status | Result |
| --- | --- | --- |
| Frontend frozen install, lint, typecheck and production build | PASSED | pnpm 11.11.0 frozen install. ESLint, TypeScript and the Next.js 16.4.6 Turbopack build passed. Next generated 367 static pages. |
| Production build browser checkout | PASSED | Headless Edge used deterministic Brave and Phantom providers. Verified discovery, seller guard, automatic account sync, stale session logout, network switching, review invalidation, exact buyer calldata, pending hash recovery after reload, verified owner and listing state, indexing status, and disconnect. |
| Foundry build and tests | PASSED | Native Solidity 0.8.30. 36 tests passed across five suites, including fuzz and invariants. |
| Backend production build | PASSED | All eight build tasks completed in the release containers. The backend installed from the frozen pnpm lockfile. |
| Prisma client and migration | PASSED | Client generated and Prisma applied 0001_init to a disposable PostgreSQL 16 database. |
| Backend type check, unit, integration and end-to-end | PASSED | 41 tests passed across five files with disposable PostgreSQL, Redis and Anvil. Includes SIWE cookie rotation, purchase, ownership, fees, royalties, duplicate prevention, withdrawal, WebSocket notifications, strict finalized policy, worker/indexer lifecycle and reorg recovery. |
| Compose and Docker images | PASSED | Local, Sepolia preview and production Compose configurations validated. Migration, API, indexer and worker release images built. |
| Frontend and backend advisory checks | PASSED | No known advisories reported after pinning AppKit Wallet's Zod dependency to 4.6.7. |
| Sepolia read-only contract verification | PASSED | Factory and marketplace runtime matched local Forge artifacts after masking immutable slots. At block 12276566 the seller owned Sunband and listing #1 was active, approved, and executable for 0.001 ETH. |
| Real Phantom and Brave purchase | PASSED | The user completed the Sunband purchase for 0.001 Sepolia ETH. The receipt succeeded in block 12276728 and was independently verified as finalized. The TROVE API reported it indexed, and the buyer's Account view showed Sunband under Owned artwork. [Sepolia receipt](https://sepolia.etherscan.io/tx/0x62ac99b2fcecc1097854902d38de9b8f2e7cc2cd8fa127f8c2b43b7012c84cee) |
| Live WalletConnect and Pinata | NOT RUN | Requires configured project ID or credentials and a real wallet for QR acceptance. |
| Remote GitHub Actions and Vercel deployment | NOT RUN | CI and Vercel configuration added. |
| Local receipt to indexed API | PASSED | A 0.001 ETH Anvil sale appeared in the API 491 ms after the confirmed receipt, with WebSocket notifications and depth zero. |
| Sunband media compatibility | PASSED | API and worker TypeScript checks, targeted lint, and all 12 backend unit tests passed after adding the bundled, hash-verified media. The new tests read the actual Sunband metadata and JPEG with Pinata selected and reject a file whose bytes differ from its named hash. |

## API timing

Eight sequential requests per group were timed through the running local Sepolia preview API. An identical warmed listing query took a median 13.9 ms and a maximum 32.6 ms. Unique listing search keys took a median 15.8 ms and a maximum 97.1 ms. Unique searches returned empty results. These timings are one local snapshot, with no concurrent load. The running preview index cursor was one block behind its observed head. That is a block-lag snapshot. In the WebSocket-backed Anvil lifecycle test, a single confirmed 0.001 ETH sale reached the indexed API in 491 ms. There is no representative timing sample for the new indexer under production Sepolia finality.

## Reproduction

- Root frontend commands are pnpm install --frozen-lockfile, pnpm lint, pnpm typecheck and pnpm build.
- From backend/packages/contracts, run forge build and forge test -vvv.
- From backend, run pnpm install --frozen-lockfile, pnpm db:generate, pnpm lint, pnpm typecheck, pnpm build, pnpm test, pnpm test:integration and pnpm test:e2e. Set test connection URLs to disposable local services.
- node scripts/verify-sepolia.mjs 1 verifies the existing Sepolia deployment and Sunband listing without sending a transaction.
- For the browser fixture, start the app on port 3091. Install playwright-core in the ignored .qa directory, set PLAYWRIGHT_CORE_PATH to .qa/node_modules/playwright-core/index.mjs and TROVE_BROWSER_EXECUTABLE to a local Chromium browser binary, then run node scripts/test-checkout-browser.mjs. TROVE_TEST_URL and NEXT_PUBLIC_TROVE_SEPOLIA_RPC_URL can match your local server settings.

The Windows pnpm script runner attempted a redundant install of optional packages for other operating systems after the frozen install succeeded. Frontend validation therefore ran the installed entry points directly with node node_modules/eslint/bin/eslint.js ., node node_modules/typescript/bin/tsc --noEmit, and node node_modules/next/dist/bin/next build.


