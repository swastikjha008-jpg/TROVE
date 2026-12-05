# Deployment

## Local, Docker
`docker compose up -d --build` starts postgres, redis, anvil, contracts-init, db-migrate, api, indexer, worker.
Selective start: `docker compose up -d postgres redis anvil`.

Anvil state, database and deployment manifest persist in volumes and must stay together.
**Reset all local chain and database data:** `docker compose down -v`. Never delete only one of these volumes.
Restoring Anvil state across restarts has not been verified; if the indexer reports a deep reorg, reset.

## Local, without Docker apps
See the README. For a standalone Anvil run `anvil` in a second terminal. Restarting it wipes the chain, so also reset the database.

## Sepolia with Phantom

With the contracts compiled by Foundry, run `node scripts/sepolia-deploy.mjs` from the TROVE frontend root. Open
`http://localhost:3101` in a browser with Phantom on Ethereum Sepolia. Review and approve both deployments. The
browser keeps signing in Phantom, and the local tool checks the receipts and the marketplace configuration before
writing `packages/contracts/deployments/11155111.json` in the backend. The signing address becomes both the admin
and the fee recipient.

From the frontend root, start the separate Sepolia services once the manifest exists:

```sh
docker compose --env-file backend/.env.sepolia -f backend/docker-compose.sepolia.yml up -d --build
```

Set `SEPOLIA_SESSION_SECRET` to a random value of at least 32 characters in the ignored `backend/.env.sepolia`.
`SEPOLIA_RPC_URL` defaults to a public Sepolia RPC and may be overridden. Start the frontend on port 3001 with
`TROVE_API_URL=http://127.0.0.1:4001` and open `http://localhost:3001/testnet`. The Sepolia Docker project uses its
own database and Redis data. Its default storage adapter serves local demo media. Set
`SEPOLIA_STORAGE_PROVIDER=pinata` and `PINATA_JWT` before minting if artwork and metadata should resolve over IPFS.

## Sepolia with a Foundry keystore

Use a funded Sepolia account in an encrypted keystore. Never use an Anvil key on a public network.

```bash
cast wallet import trove-deployer --interactive      # encrypted keystore
export SEPOLIA_RPC_URL=... MARKETPLACE_FEE_RECIPIENT=0x... MARKETPLACE_ADMIN=0x... DEPLOYER=0x...
test "$(cast chain-id --rpc-url $SEPOLIA_RPC_URL)" = 11155111
cd packages/contracts
forge script script/Deploy.s.sol:Deploy --rpc-url $SEPOLIA_RPC_URL --sender $DEPLOYER            # simulate
forge script script/Deploy.s.sol:Deploy --rpc-url $SEPOLIA_RPC_URL --sender $DEPLOYER \
  --account trove-deployer --broadcast --verify                                                  # needs ETHERSCAN_API_KEY
cd ../.. && CHAIN_ID=11155111 pnpm exec tsx infra/scripts/export-deployment.ts
```
Or run the `deploy-sepolia` workflow after creating a protected `sepolia` environment with required reviewers.
Secrets: `SEPOLIA_RPC_URL`, `DEPLOYER_KEYSTORE_JSON`, `DEPLOYER_KEYSTORE_PASSWORD`, `ETHERSCAN_API_KEY`.
Variables: `DEPLOYER_ADDRESS`, `MARKETPLACE_FEE_RECIPIENT`, `MARKETPLACE_ADMIN`.

## Production-like backend
Set `NODE_ENV=production`, a random `SESSION_SECRET`, `STORAGE_PROVIDER=pinata`, `PINATA_JWT`, real `WEB_ORIGIN`/`SIWE_*`,
`CHAIN_ID=11155111`. Run the `migrate` image target once, then api, indexer (one instance) and worker.
Neon PostgreSQL works through `DATABASE_URL` (use the direct, not pooled, URL for migrations). Redis must use `noeviction`.
