# REST API

Base `http://localhost:4000`. Machine-readable OpenAPI 3.1: `GET /api/v1/openapi.json` (request schemas; response bodies are described only generically).

## Envelope
```json
{ "success": true, "data": {}, "meta": {} }
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "limit: Too big" } }
```
Wei and token IDs are decimal strings. Addresses are returned checksummed (raw event payloads in activity are as decoded).
Pagination: `?limit=1..100&cursor=<meta.nextCursor>`.

## Authentication (EIP-4361, EOA only)
1. `GET /api/v1/auth/nonce` (valid 5 minutes, single use)
2. Sign a SIWE message with matching `domain`, `uri`, `chainId`
3. `POST /api/v1/auth/verify` `{ "message", "signature" }` with an `Origin` header equal to `WEB_ORIGIN`
4. Server sets the `trove_session` cookie (HttpOnly, SameSite=Lax, Secure in production) and returns `csrfToken`
5. Every POST, PATCH and DELETE needs the cookie, `Origin` and `x-csrf-token`
- `GET /api/v1/auth/me`, `POST /api/v1/auth/logout`

SameSite=Lax means the web app and API must share a site (for example `app.example.com` and `api.example.com`).

## Endpoints
| Area | Endpoints |
| --- | --- |
| Health | `GET /health/live`, `/health/ready` |
| Marketplace | `GET /api/v1/marketplace/{stats,trending,listings,listings/:id,activity}` |
| NFTs | `GET /api/v1/nfts`, `/nfts/:chainId/:collection/:tokenId[/history\|/traits]` |
| Collections | `GET /api/v1/collections[/:address[/nfts\|/stats]]` |
| Users | `GET /api/v1/users/:address[/owned\|/created\|/listings]`, `PATCH /users/me` |
| Favorites | `GET`, `POST /api/v1/favorites`, `DELETE /favorites/:id` |
| Uploads | `POST /api/v1/uploads/artwork` (multipart `file`), `/uploads/metadata` (JSON) |
| Local artwork | `GET /api/v1/media/:cid` serves validated raster images from the local adapter |
| Chain | `GET /api/v1/blockchain/{config,sync-status}`, `/transactions/:hash` |

`:id` for listings is the on-chain listing ID.

## Filters
- Listings: `q` (NFT name), `collection`, `collectionName`, `category`, `creator`, `owner`, `seller`, `trait=Type:Value`, `minPrice`, `maxPrice`, `status`, `sort=recent|price_asc|price_desc`
- NFTs: `q`, `collection`, `collectionName`, `category`, `creator`, `owner`, `trait`, `sort=recently_minted|recently_sold`
- Trending: collections ranked by 24 h sale volume, then sale count. Collections without sales are omitted.

## Examples
```bash
curl 'http://localhost:4000/api/v1/marketplace/listings?sort=price_asc&limit=10'
curl -b cookies -H 'origin: http://localhost:3000' -H "x-csrf-token: $CSRF" -F file=@art.png \
  http://localhost:4000/api/v1/uploads/artwork
```
```json
{ "name": "Etherborn #001", "description": "A digital relic.", "image": "ipfs://ARTWORK_CID",
  "category": "Art", "attributes": [{ "trait_type": "Rarity", "value": "Legendary" }] }
```
Upload responses include `meta.storageProvider`, `meta.publiclyPinned` and `meta.minted: false`. With the local adapter,
CIDs start with `localmock-` and are not on IPFS.

## Limits
JSON 32 KB; images PNG, JPEG, WebP, GIF up to 10 MB; 300 requests/min per IP, auth 30/min, uploads 20/min and a daily quota.
Set `TRUST_PROXY_HOPS` behind a reverse proxy, or all clients share one limit.
