# Phase 4 integration

## 0. Add the frontend
The frontend was not available, so **no types, routes, forms or mock services were matched against it**.
DTOs in `packages/shared` come from the written specification and will likely need mapping.

1. Copy it to `apps/web` (without `node_modules`, `.next` or its old lockfile).
2. Name it `@trove/web`, add `"build"` and `"dev"` scripts, run `pnpm install`, then `pnpm --filter @trove/web build`.
3. Compare screens before and after; change no visuals.
4. List UI features with no backing here: auctions, bids, offers, cross-chain, staking, governance and external collections are **not supported**. Hide or label them.

## 1. Dependencies
`pnpm --filter @trove/web add wagmi viem @rainbow-me/rainbowkit @tanstack/react-query @trove/api-client@workspace:* @trove/blockchain@workspace:* @trove/shared@workspace:*`
Check RainbowKit's supported wagmi major before choosing versions. Public env: `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_CHAIN_ID`.
Configure chains `foundry` and `sepolia`. Read contract addresses from `GET /api/v1/blockchain/config`.

## 2. Sign in
```ts
const api = createTroveClient(process.env.NEXT_PUBLIC_API_URL!);
const { nonce } = await api.auth.nonce();
const message = createSiweMessage({ address, chainId, domain: location.host, uri: location.origin, version: '1', nonce });
await api.auth.verify(message, await signMessageAsync({ message }));
```
After a reload call `api.auth.me()` to restore the CSRF token. Log out when the wallet account changes.

## 3. Create a collection and mint
```ts
await writeContractAsync({ address: factory, abi: troveCollectionFactoryAbi, functionName: 'createCollection',
  args: [name, symbol, collectionURI, 500n] });            // address is in the CollectionCreated log
const art = await api.uploads.artwork(file);
const meta = await api.uploads.metadata({ name, description, image: art.uri, attributes });
await writeContractAsync({ address: collection, abi: troveNFTAbi, functionName: 'mint', args: [recipient, meta.uri] });
```
Only the collection owner can mint. Uploading does not mint.

## 4. List, update, cancel
1. `approve(marketplace, tokenId)` on the collection and wait for the receipt.
2. `listNFT(collection, tokenId, parseEther(price))`
3. `updateListingPrice(listingId, newPrice)` / `cancelListing(listingId)`

## 5. Buy
```ts
await writeContractAsync({ address: marketplace, abi: troveMarketplaceAbi, functionName: 'buyNFT',
  args: [BigInt(listing.onChainListingId), BigInt(listing.priceWei)], value: BigInt(listing.priceWei) });
```
Simulate first and map errors such as `PriceMismatch`, `StaleListing`, `NotApproved`.

## 6. Withdraw
Read `proceeds(address)`; call `withdrawProceeds()`. Sales do not pay sellers automatically.

## 7. Transaction states
Wait for the wallet receipt, then poll `api.blockchain.transaction(hash)` until `indexed`, then refetch.
States: `unknown`, `pending`, `confirmed`, `indexed`, `reverted`. Never present pending as final; with finalized indexing,
`indexed` can take many minutes on Sepolia.

## 8. Rendering
Resolve `ipfs://` through your gateway. `localmock-` CIDs cannot be displayed from a gateway. Treat all metadata as untrusted text.
Use `formatEther` for display only; keep arithmetic in `bigint`.
