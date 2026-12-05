# Test report (5 December 2026)

## Environment
Linux cloud sandbox, Node 22, pnpm 10.28.0, Foundry 1.7.1 (npm binaries), PostgreSQL 16, Redis 7.0.15, local Anvil.
Solidity was compiled with **solc 0.8.30 WebAssembly** through `infra/scripts/solc-wasm.cjs` because native compiler
downloads were blocked. Prisma's schema engine was also blocked (a no-op stub let `prisma generate` run).

## Results
| Pipeline | Command Executed | Result | Tests Passed | Tests Failed | Notes |
| --- | --- | --- | --- | --- | --- |
| Full local validation | `pnpm validate` | PASSED | 75 | 0 | format, lint, typecheck, all suites below |
| Clean extract of ZIP | `pnpm install --frozen-lockfile && pnpm validate` | PASSED | 75 | 0 | same sandbox, warm package cache |
| Contracts | `pnpm contracts:test` | PASSED | 36 | 0 | unit, 4 fuzz (256 runs), 6 invariants (128 x 64) |
| Unit | `pnpm test` | PASSED | 9 | 0 | |
| Integration | `pnpm test:integration` | PASSED | 21 | 0 | real PostgreSQL, Redis, Anvil |
| Lifecycle e2e | `pnpm test:e2e` | PASSED | 9 | 0 | separate processes; restart and reorg |
| Coverage | `forge coverage` | PASSED | - | - | table below |
| Static analysis | `slither .` | PASSED | - | - | 1 intentional low-level call |
| Dependency audit | `pnpm audit` | PASSED | - | - | no known vulnerabilities |
| Workflow lint | `actionlint` | PASSED | - | - | syntax only |
| Compose config | `docker compose config -q` | PASSED | - | - | configuration only |
| Dev mode smoke | `pnpm dev` | PASSED | - | - | API, indexer, worker started and indexed |
| Docker image build and smoke | `docker compose build` | BLOCKED | - | - | registry access refused |
| Container scan | anchore | BLOCKED | - | - | no images |
| Prisma migrate deploy | `pnpm db:migrate` | BLOCKED | - | - | engine download refused; SQL applied with `db:migrate:sql` |
| Native solc build | `forge build` | BLOCKED | - | - | download refused |
| GitHub Actions | remote run | NOT RUN | - | - | no repository |
| Sepolia deployment | workflow | NOT RUN | - | - | no credentials or authorization |
| Pinata upload | live API | NOT RUN | - | - | no credentials; adapter tested with stubbed fetch for failures only |
| Frontend build and visual check | `next build` | BLOCKED | - | - | frontend not supplied |
| Windows WSL2 | - | NOT RUN | - | - | |

## Recheck (same day)
Run in a fresh git checkout of the ZIP with an empty pnpm store.

| Pipeline | Command Executed | Result | Notes |
| --- | --- | --- | --- |
| ci.yml steps | local equivalents | PASSED | includes ABI drift check |
| contracts.yml steps | local equivalents | PASSED | Slither with `--fail-medium` |
| integration.yml | integration and e2e, 3 times each | PASSED | no flaky failures observed |
| deploy-sepolia.yml run steps | local Anvil with chain ID 11155111, throwaway keystore | PASSED | rehearsal only; not Sepolia; no verification |
| Dockerfile commands | run on the host with ignored files removed | PASSED | not a container build |
| README quick start | `.env` file, `pnpm dev` | PASSED | `db:migrate:sql` used instead of `db:migrate` |

Found and fixed: demo seed used an invalid token URI, so seeded NFTs showed `FAILED` metadata.

Foundry base image user and binary paths are assumed, not verified.

## Coverage (contracts only)
| File | Lines | Statements | Branches | Functions |
| --- | --- | --- | --- | --- |
| TroveCollectionFactory | 100% (11/11) | 100% (18/18) | 100% (4/4) | 100% (2/2) |
| TroveMarketplace | 100% (98/98) | 98.51% (132/134) | 92.31% (24/26) | 100% (18/18) |
| TroveNFT | 100% (19/19) | 100% (20/20) | 100% (5/5) | 100% (5/5) |

TypeScript coverage was not measured.

## Defects found and fixed while building
- Reorg search window could falsely halt after a large backfill (regression test added).
- `pnpm dev` ran stale or missing output and Turbo hid environment variables.
- API and worker defaulted to different local storage directories.
- Demo seed produced NFTs without metadata.
- Blank `DEPLOYMENT_START_BLOCK` parsed as 0 (test added).
- Vulnerable dev and transitive dependencies upgraded or overridden.

## Not covered
Sepolia `finalized` mode, real RPC rate limiting, load testing, API response validation against OpenAPI,
Anvil state persistence across container restarts, base image tags.

Tests use a local `Vm` interface instead of forge-std.

## Reproduce
Start PostgreSQL (role `trove`/`trove` with CREATEDB) and Redis, put Foundry on PATH, then
`pnpm install && pnpm contracts:build && pnpm db:generate && pnpm validate`.
Override with `TEST_ADMIN_DATABASE_URL` and `TEST_REDIS_URL`. Tests drop and recreate `trove_e2e` and
`trove_integration`, flush Redis database 5, and use ports 4611, 8611 and 8612.
