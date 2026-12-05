# Deploying TROVE to Sepolia

## Render Free and Vercel Hobby

This configuration is for the personal Sepolia testnet. Render runs the API, indexer and worker in one service. Neon, Redis Cloud and Pinata retain data outside the container. The existing Sepolia deployment manifest is built into the image.

| Render setting | Value |
| --- | --- |
| Service | Web Service, Docker, Free |
| Region and branch | Ohio, `main` |
| Root directory | `backend` |
| Docker build context | `.` relative to the root directory |
| Dockerfile | `infra/docker/render.Dockerfile` relative to the root directory |
| Docker command | Leave blank to use the image command |
| Health check | `/health/live` |
| Auto-deploy | Off for initial setup. Enable after the first verified deployment if desired. |

Create a Web Service from Git or use the root `render.yaml` Blueprint. Render provides `PORT`. The container binds to `0.0.0.0` and uses port 10000 when run without that variable. The supervisor validates configuration and runs `prisma migrate deploy` before launching services. It uses the direct database connection for migration only. Failed migration stops startup, and an unexpected API, indexer or worker exit shuts down the other processes so Render can restart the container.

**Required Render environment variables**

- `DATABASE_URL` for the Neon pooled connection and `DATABASE_MIGRATION_URL` for the direct connection to the same Neon database and branch. Use TLS for both. Back up any existing database before the first release.
- `REDIS_URL` for a dedicated Redis Cloud database. Use its secure connection URL when available and select **No eviction** for BullMQ.
- `ETHEREUM_RPC_URL` for private Alchemy Sepolia HTTP and `PINATA_JWT` for Pinata.
- `WEB_ORIGIN` and `SIWE_URI` for the final Vercel HTTPS origin, `SIWE_DOMAIN` for its host, and `SESSION_SECRET` for the session signing secret. The origin values omit a trailing slash.

Set secrets in the dashboards or an ignored local environment file. `backend/production.env.example` contains placeholders. From the repository root, use `docker build -t trove-render -f backend/infra/docker/render.Dockerfile backend` and `docker run --rm --env-file backend/.env.production -p 127.0.0.1:10000:10000 trove-render`. Startup runs migrations on the configured database, so use a dedicated test database when rehearsing.

### Render migration failures

Render logs report Prisma codes, PostgreSQL SQLSTATE codes when available, and read-only checks for connectivity, schema permissions, and migration history. The supervisor retries a connection failure or migration advisory-lock timeout up to twice. It uses a 15-second connection timeout unless the direct URL already sets `connect_timeout`.

To inspect the configured database without running any migration, run `docker run --rm --env-file backend/.env.production trove-render node infra/docker/render-start.mjs --diagnose-migrations`. Use an ignored environment file and share only the resulting diagnostic output.

| Result | Follow-up |
| --- | --- |
| `P1000`, `P1001`, `P1003`, or `P1011` | In Neon, select the same branch and database as the runtime URL. Verify the direct URL, role credentials, network access, and TLS. |
| `P1002`, `55P03`, or `57014` | Check for overlapping deploys and inspect the migration role's `statement_timeout` and `lock_timeout`. Keep Prisma's advisory lock enabled. |
| `P1010` or `42501` | Check database `CONNECT`, schema `USAGE` and `CREATE`, and ownership or access to objects modified by migrations. Correct the migration role's permissions without broadening the runtime role. |
| `P3005` with existing tables | Back up the branch and compare the live schema with the checked-in migration. Only baseline an existing migration once its schema changes are verified as fully applied. [Prisma baselining](https://www.prisma.io/docs/orm/v7/prisma-migrate/workflows/baselining) |
| `P3009` or `P3018` | Inspect the failed migration and any changes it already applied before resolving migration history. [Prisma migration recovery](https://www.prisma.io/docs/orm/v7/prisma-migrate/workflows/patching-and-hotfixing) |

**Vercel** uses the repository root, Next.js, Node 22, Corepack and the commands in `vercel.json`. Enable Fluid Compute for the API proxy’s 240-second function budget and 200-second upstream timeout. Set `ENABLE_EXPERIMENTAL_COREPACK` and `TROVE_API_URL` on Vercel. The API URL is the Render HTTPS origin. Optionally set `TROVE_IPFS_GATEWAY`, `NEXT_PUBLIC_TROVE_SEPOLIA_RPC_URL` and `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID`. Keep the private Alchemy URL in Render. The browser uses Vercel’s same-origin proxy for session cookies and CSRF. Only the configured frontend origin can perform authenticated mutations. Keep `TRUST_PROXY_HOPS` at its default of zero unless the exact trusted proxy chain has been verified. With that default the API ignores client-supplied IP headers. [Vercel Fluid Compute limits](https://vercel.com/docs/fluid-compute)

Once deployed, check Render `/health/live`, `/health/ready` and `/api/v1/blockchain/sync-status`. Check Vercel `/api/v1/blockchain/config`, then sign in with Phantom and verify **Testnet → Account → Owned artwork**. Recheck sync after an actual idle wake. The indexer resumes from its PostgreSQL checkpoint, deduplicates events and retains reorganization checks. Its default Render poll interval is 15 seconds with finalized blocks and adaptive batches. Set `ETHEREUM_WS_RPC_URL` only if the additional requests fit the Alchemy allowance. The container uses two database connections per process and one job per worker queue.

Render Free sleeps after 15 idle minutes and can take about a minute to wake. Indexing and workers pause while it sleeps. The triggering request may be served Render’s wake page, so retry after it is ready. One free instance shares 512 MB RAM and 0.1 CPU across all three processes. Monitor the workspace’s 750 monthly instance hours, build and outbound quotas, and remain within the providers’ free allowances. Redis Cloud Essentials Free is limited to 30 MB and Vercel Hobby is for personal, non-commercial use. [Render Free](https://render.com/docs/free) · [Render compute limits](https://render.com/articles/from-side-project-to-production-scaling-your-first-app) · [Redis Cloud Essentials](https://redis.io/docs/latest/operate/rc/subscriptions/) · [Vercel Hobby](https://vercel.com/docs/plans/hobby)

## Frontend on Vercel

Use the repository root, Next.js, Node 22, and the Corepack commands in vercel.json. Set ENABLE_EXPERIMENTAL_COREPACK=1 in the Vercel project so its package-manager detection uses the root's pnpm 11.11.0 pin. The frontend runs the same-origin API proxy and pages. Serve the API, indexer and worker on long-running containers. [Vercel build configuration](https://vercel.com/docs/builds/configure-a-build#corepack)

| Variable | Applies to | Value |
| --- | --- | --- |
| TROVE_API_URL | Vercel server | HTTPS origin of the container API |
| TROVE_IPFS_GATEWAY | Vercel server | HTTPS IPFS gateway for artwork |
| NEXT_PUBLIC_TROVE_SEPOLIA_RPC_URL | Vercel client build | Browser-accessible CORS-enabled Sepolia RPC URL with no private key |
| NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID | Vercel client build | Optional public Reown project ID restricted to TROVE frontend origins |

The browser and API use the same checked-in Sepolia deployment manifest. Use distinct HTTPS origins and configuration for preview and production if both must support sign-in. The API validates the frontend origin exactly. The production API and its same-origin proxy keep session cookies HTTP-only and Secure.

## Persistent services

Use backend/docker-compose.production.yml as the container configuration or select the api, indexer, worker and migrate targets from backend/infra/docker/app.Dockerfile in your hosting system. Backend installs with pnpm 10.28.0. The compose configuration binds the API to loopback for a TLS reverse proxy. For a managed container host, map its HTTPS ingress to API port 4000.

| Variable | Services | Configuration |
| --- | --- | --- |
| DATABASE_URL | API, indexer, worker | Managed PostgreSQL URL with TLS. Use a pooler or cap the connection budget across replicas. |
| DATABASE_MIGRATION_URL | Migration job | Direct PostgreSQL URL when the runtime URL is pooled. Otherwise use DATABASE_URL. |
| REDIS_URL | API, indexer, worker | Redis 7 or compatible TLS URL with BullMQ command support, noeviction and sufficient capacity. |
| ETHEREUM_RPC_URL | API, indexer, worker | Private Sepolia HTTP RPC. It must serve historical logs and the selected finality tag. |
| ETHEREUM_WS_RPC_URL | Indexer | Optional Sepolia WSS endpoint. The indexer uses HTTP for catch-up and canonical projection. |
| DEPLOYMENT_MANIFEST | API, indexer, worker | The production Compose file supplies the existing 11155111 manifest inside the image. |
| WEB_ORIGIN, SIWE_URI | API | The exact HTTPS frontend origin, with no trailing slash. |
| SIWE_DOMAIN | API | Frontend host, with a port only if part of the public origin. |
| SESSION_SECRET | API | Private randomly generated secret of at least 32 characters. |
| TRUST_PROXY_HOPS | API | Set to match the actual trusted ingress topology. |
| PINATA_JWT, IPFS_GATEWAY_URL | API and worker | Private Pinata write token and an HTTPS read gateway. |
| LOCAL_STORAGE_DIR | API and worker | The production image includes Sunband's historical public media at `/app/public-sepolia-media`. Set this path on standalone container hosts. |
| INDEXER_* | Indexer | Production defaults to finalized blocks and a 4-second HTTP poll. Configure limits for your RPC. |
| WORKER_CONCURRENCY | Worker | Begin with the configured default of five and monitor database connections. |

The Sepolia preview compose file is a local development configuration. Production uses managed data services and requires HTTPS. The production Compose API defaults MAX_UPLOAD_SIZE_MB to 4 to fit Vercel's default 4.5 MB Function payload limit. Larger browser uploads require a suitable Vercel payload configuration or a separately implemented direct upload path. [Vercel Functions limits](https://vercel.com/docs/functions/limitations)

Sunband's existing Sepolia token references content from the local preview storage adapter. The production API and worker use the bundled, hash-verified files for those references. New uploads use Pinata. A fresh indexer can recover Sunband’s ownership and sale from the chain without restoring the preview database.

## Release and rollback

1. Run the validation workflow and verify existing chain configuration with node scripts/verify-sepolia.mjs 1 from the repository root. Run Forge build first for byte-for-byte comparison. This script reads Sepolia and sends no transactions.
2. Back up the database. From backend, copy production.env.example to .env.production and fill in the credentials and endpoints. Run `docker compose --env-file .env.production -f docker-compose.production.yml config --quiet` and `docker compose --env-file .env.production -f docker-compose.production.yml build`.
3. With release approval, apply migrations once with `docker compose --env-file .env.production -f docker-compose.production.yml run --rm migrate`. Then start the long-running services with `docker compose --env-file .env.production -f docker-compose.production.yml up -d api indexer worker`.
4. Verify /health/live, /health/ready, /api/v1/blockchain/config and /api/v1/blockchain/sync-status. Check for advancing indexer checkpoints and draining worker jobs. Validate uploads, sessions, and browsing in a preview with the intended SIWE origin.
5. Promote the verified frontend and service images after approval. Roll the frontend back to its last verified deployment and restore the prior immutable service images if needed. Check database schema compatibility first. For schema loss or incompatible migrations, stop writers and restore the reviewed backup. Keep the existing Sepolia addresses, Redis outbox recovery and canonical database cursor; recover a deep reorg with the indexer runbook.

## Manual Brave and Phantom acceptance

1. Open /nft/character-vault-sunband at the configured Sepolia frontend in Brave with Phantom Ethereum and Brave Wallet enabled. Enable Phantom Testnet Mode. Choose Phantom in TROVE and compare the displayed address to the seller account ending 5824.
2. Check that the seller sees “Switch to a Buyer Wallet.” If signed in as the seller on /testnet, leave that session active for the switch test.
3. Switch Phantom to a different authorized Ethereum account without reloading. Confirm TROVE updates the displayed address. If the new account is not exposed to this site, grant account access in Phantom and reconnect. Verify the old account's profile actions require sign-in with the selected buyer. Confirm the buyer has Sepolia ETH for the price and gas.
4. Review “Buy Now” on Sunband and check the buyer address, 0.001 ETH, and estimated gas. Confirm the Phantom prompt is an Ethereum Sepolia transaction to 0xCD1fE78F4043dd9a6fdA9607C502D230d2B028Df for 0.001 ETH. The buyer approves the transaction.
5. Record the hash and timestamp, check success on Sepolia Etherscan, and confirm the NFT owner and inactive listing update in TROVE before or during indexing, with no page reload. Measure time from receipt to display and from indexing eligibility to the API update. After indexing, open the buyer profile and check the owned NFT and activity.

