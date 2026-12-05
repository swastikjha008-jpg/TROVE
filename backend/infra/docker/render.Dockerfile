# syntax=docker/dockerfile:1.7
FROM node:22.20.0-bookworm-slim AS base
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates openssl tini \
  && rm -rf /var/lib/apt/lists/*

FROM base AS tooling
ENV CI=true PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable && corepack prepare pnpm@10.28.0 --activate
COPY . .

FROM tooling AS build
RUN --mount=type=cache,id=trove-render-pnpm,target=/pnpm/store \
  pnpm install --frozen-lockfile --store-dir /pnpm/store && pnpm build

FROM tooling AS production-deps
RUN --mount=type=cache,id=trove-render-pnpm,target=/pnpm/store \
  pnpm install --prod --frozen-lockfile --store-dir /pnpm/store

FROM base
ENV NODE_ENV=production CHAIN_ID=11155111 STORAGE_PROVIDER=pinata \
    DEPLOYMENT_MANIFEST=/app/packages/contracts/deployments/11155111.json \
    LOCAL_STORAGE_DIR=/app/public-sepolia-media MAX_UPLOAD_SIZE_MB=4 \
    DATABASE_POOL_MAX=2 WORKER_CONCURRENCY=1 WORKER_OUTBOX_INTERVAL_MS=5000 \
    WORKER_RECONCILE_INTERVAL_MS=120000 INDEXER_FINALITY_MODE=finalized \
    INDEXER_POLL_INTERVAL_MS=15000 INDEXER_BLOCK_BATCH_SIZE=100 UV_THREADPOOL_SIZE=2
COPY --from=production-deps /app /app
COPY --from=build /app/apps/api/dist /app/apps/api/dist
COPY --from=build /app/apps/indexer/dist /app/apps/indexer/dist
COPY --from=build /app/apps/worker/dist /app/apps/worker/dist
COPY --from=build /app/packages/blockchain/dist /app/packages/blockchain/dist
COPY --from=build /app/packages/config/dist /app/packages/config/dist
COPY --from=build /app/packages/database/dist /app/packages/database/dist
COPY --from=build /app/packages/shared/dist /app/packages/shared/dist
USER node
EXPOSE 10000
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["node", "--max-old-space-size=32", "infra/docker/render-start.mjs"]
