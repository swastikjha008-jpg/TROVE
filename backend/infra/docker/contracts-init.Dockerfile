FROM ghcr.io/foundry-rs/foundry:v1.7.1 AS foundry

FROM node:22.20.0-bookworm-slim
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true
RUN corepack enable && corepack prepare pnpm@10.28.0 --activate \
  && apt-get update && apt-get install -y --no-install-recommends ca-certificates \
  && rm -rf /var/lib/apt/lists/*
COPY --from=foundry /usr/local/bin/forge /usr/local/bin/forge
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile --ignore-scripts && mkdir -p packages/contracts/deployments \
  && chown -R node:node /app
USER node
# Compile at build time so startup needs no network access.
RUN cd packages/contracts && forge build
CMD ["node_modules/.bin/tsx", "infra/scripts/deploy-local.ts"]
