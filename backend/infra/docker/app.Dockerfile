# syntax=docker/dockerfile:1.7
# One build for api, indexer, worker and the migration job; select with --target.
FROM node:22.20.0-bookworm-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true
RUN corepack enable && corepack prepare pnpm@10.28.0 --activate \
  && apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app

FROM base AS build
COPY . .
RUN pnpm install --frozen-lockfile && pnpm build

FROM base AS runtime
ENV NODE_ENV=production
COPY --from=build --chown=node:node /app /app
RUN mkdir -p /data/ipfs && chown node:node /data/ipfs
USER node

FROM runtime AS migrate
WORKDIR /app/packages/database
CMD ["node_modules/.bin/prisma", "migrate", "deploy"]

FROM runtime AS api
EXPOSE 4000
HEALTHCHECK --interval=10s --timeout=3s --retries=10 CMD ["node", "-e", "fetch('http://127.0.0.1:4000/health/ready').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "apps/api/dist/main.js"]

FROM runtime AS indexer
CMD ["node", "apps/indexer/dist/main.js"]

FROM runtime AS worker
CMD ["node", "apps/worker/dist/main.js"]
