# Smart contracts

Solidity 0.8.30, OpenZeppelin 5.4.0, EVM `cancun`. No proxies, no `delegatecall`, no unbounded loops.

## TroveNFT
ERC721, ERC721URIStorage, ERC2981, Ownable2Step.

| Function | Access | Notes |
| --- | --- | --- |
| `mint(recipient, uri)` | collection owner | IDs start at 1; URI cannot change |
| `ownershipVersion(tokenId)` | view | +1 on mint and every transfer |
| `contractURI()`, `totalMinted()` | view | |

Royalty (max 1000 bps) is set once, paid to the **original creator**, even if collection ownership moves.

## TroveCollectionFactory
`createCollection(name, symbol, collectionURI, royaltyBps)` is permissionless. Limits: name 64, symbol 16, URI 512 bytes.
Only factory deployments are registered. Event: `CollectionCreated(collection, creator, name, symbol, collectionURI, royaltyBps)`.

## TroveMarketplace
ReentrancyGuard, Pausable, Ownable2Step.

| Function | Access | While paused |
| --- | --- | --- |
| `listNFT(collection, tokenId, price)` | token owner, marketplace approved | blocked |
| `updateListingPrice(id, price)` | seller | blocked |
| `cancelListing(id)` | seller | allowed |
| `invalidateStaleListing(id)` | anyone, only if stale | allowed |
| `buyNFT(id, expectedPrice)` payable | anyone except seller | blocked |
| `withdrawProceeds()` | credited account | allowed |
| `setMarketplaceFee`, `setFeeRecipient`, `pause`, `unpause` | owner | allowed |
| `getListing`, `proceeds`, `activeListingId`, `totalProceeds` | view | |

`renounceOwnership` is disabled.

Events: `NFTListed`, `ListingPriceUpdated`, `ListingCancelled`, `ListingInvalidated`, `NFTSold`, `ProceedsWithdrawn`, `MarketplaceFeeUpdated`, `FeeRecipientUpdated`. `NFTSold` is emitted before the ERC-721 `Transfer`.

### Accounting
- `fee = price * feeBps / 10000` (default 250, max 500), snapshotted with the recipient at listing time.
- `royalty` from ERC-2981. Both round down; the seller gets the remainder, so the three parts equal the price.
- Invariant: `address(this).balance >= totalProceeds`. Force-sent ETH is unrecoverable and does not affect accounting.
- There is no admin withdrawal of user funds.

### Stale listings
A listing is stale if the seller no longer owns the token, the ownership version changed, or approval is missing.
A transfer permanently kills a listing. A **revoked approval does not**: if the seller approves again before anyone
cancels or invalidates the listing, it becomes buyable again at the old price. A UI should tell sellers to cancel, not just revoke.

Royalties are honored by TROVE sales only. Other marketplaces and direct transfers may ignore them.
