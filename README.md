# TROVE

TROVE includes an Ethereum Sepolia NFT marketplace and a demo catalog. The Obsidian Luxury design pairs an original gemstone vault identity with the Ethereum diamond as the network and ETH price mark.

See [deployment setup](DEPLOYMENT.md) for the frontend and backend release steps and [verification results](TEST_REPORT.md) for the Sepolia acceptance test.

## Run locally

Use Node.js 24 and pnpm 11.

```sh
pnpm install
pnpm dev
```

Open http://localhost:3000. The project builds without API keys or other environment variables.

```sh
pnpm lint
pnpm typecheck
pnpm build
pnpm start
```

## Marketplace routes

| Route | What you can do |
| --- | --- |
| `/` | View the animated hero, browse featured collections, check demo rankings, and filter the featured artwork |
| `/explore` | Search with the toolbar or Ctrl/Command+K, filter, sort, favorite and preview artwork |
| `/collections` | Sort the original collections by trending or newest |
| `/collections/[slug]` | View individual collections and their artwork |
| `/nft/[id]` | View artwork, traits, ownership and activity, or simulate a purchase or offer |
| `/create` | Upload and preview artwork in the browser, add properties and simulate minting |
| `/profile` | Edit a demo profile and browse collected, created, listed, and favorited artwork |
| `/activity` | Filter demo sales, listings, mints, and transfers |

The wallet menu simulates connecting MetaMask, Rabby, Coinbase Wallet or WalletConnect on Ethereum Sepolia. Wallet connections, purchases, offers, and ERC-721 mints are browser demonstrations. The demo catalog contains 350 artworks across seven collections of 50. ETH prices and activity are fixture data. User-created artwork and demo preferences are stored in the originating browser and subject to its storage quota.

Run `node scripts/generate-collection-art.mjs` to regenerate the collection covers, avatars, and TROVE Studio editions. Character Vault uses two Cristiano Ronaldo portraits from the supplied artwork archive in its cover and avatar.

## Design sources

- [Floodesign’s Modren and Stunning Hero section](https://21st.dev/@floodesign/components/modren-and-stunning-hero-section) supplies the original hero foundation and all 15 character illustrations, bundled locally under `public/peeps/original`.
- [Elegant Carousel by dev.yadhakim](https://21st.dev/@dev.yadhakim/components/elegant-carousel) supplies the split-panel, artwork transition and slide navigation patterns for the featured collections.
- [Ethereum brand assets](https://ethereum.org/assets) provide the reference for the ETH diamond, which has a TROVE palette treatment. The original TROVE wordmark and vault symbol are in `public/brand`.

## Run the V2 testnet marketplace

The existing catalog is a demo. The Testnet tab at `/testnet` uses the supplied V2 API, PostgreSQL, Redis, indexer, worker, and contracts in `backend/`.

1. Start Docker Desktop, then run `docker compose -f backend/docker-compose.yml up -d --build` from the frontend root.
2. Copy the root `.env.example` to `.env.local`. Run `pnpm dev` and open `http://localhost:3000/testnet`. Use `localhost` with port 3000 to match the stack's default SIWE origin. For another frontend origin, update `WEB_ORIGIN`, `SIWE_DOMAIN`, and `SIWE_URI` when starting Compose.
3. Select **Connect Wallet** and choose a detected Ethereum browser wallet. For local transactions, use a wallet that supports custom networks with Anvil RPC `http://127.0.0.1:8545` and chain ID `31337`. Use an account funded with local test ETH. The selected wallet approves purchases. Use **Sign in with Ethereum** separately for account features.
4. For Phantom, configure the V2 backend for a deployed Sepolia marketplace and enable **Testnet Mode → Ethereum Sepolia** in the extension. Phantom supports Sepolia but cannot add the local Anvil network.

### List a catalog artwork on Sepolia

On the artwork page, connect the catalog publisher wallet and choose **Publish on Sepolia**. Create a collection first if needed. Mint the artwork to the seller’s wallet and wait until the mint is indexed. With the seller wallet connected, use **Testnet → Account → Owned artwork → List NFT** to set its price. The wallet asks for NFT approval only if needed, then asks for listing confirmation. Buyers can choose **Buy Now** on the artwork page and review the purchase with a different wallet.

The frontend forwards `/api/v1/*` to the server-side `TROVE_API_URL`. Cookie and CSRF handling stay with the supplied API. Local artwork is served by the API, and pinned IPFS images use `TROVE_IPFS_GATEWAY`. Listings, collection data and activity come from the indexer. A wallet receipt confirms an on-chain transaction before the UI waits for its indexed record.

The imported contracts are unaudited. The local stack uses Anvil and its local storage adapter. Sepolia requires a funded test wallet, deployed contract addresses, an RPC endpoint, and a configured pinning provider. See [backend setup](backend/README.md) and [API reference](backend/docs/API.md).

## Release bundle

See the [release overview](RELEASE.md) and [screenshot gallery](screenshots/README.md).
