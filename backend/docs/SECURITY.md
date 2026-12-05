# Security review

Self-review plus automated tools. **This is not an independent audit.** Testnet only.

## Threats and mitigations
| Threat | Mitigation | Tested |
| --- | --- | --- |
| Reentrancy, malicious receiver | nonReentrant, effects before calls | yes |
| Double purchase | deactivate before interactions | yes |
| Old listing revival | ownership version | yes |
| Price front-running | `expectedPrice` | yes |
| Reverting ETH recipient | pull payments | yes |
| Forced ETH | accounting independent of balance | yes |
| Fee manipulation | cap and per-listing snapshot | yes |
| SQL injection | Prisma and parameterized raw queries | one probe |
| XSS via metadata | stored as data; **the web app must escape and never render HTML** | n/a |
| CSRF | SameSite, Origin check, HMAC token | yes |
| Signature replay | atomic single-use nonce, domain/URI/chain/expiry checks | yes |
| Session theft | HttpOnly, hashed at rest, 7-day expiry | partly |
| Broken access control | owner-scoped queries | yes |
| SSRF | only `ipfs://` via configured gateway, redirect, size and time limits | yes |
| Malicious upload | magic bytes, no SVG, size limit, client filename discarded | yes |
| Resource exhaustion | rate limits, pagination and body bounds, quota | partly |
| RPC manipulation | chain ID and block hash checks; **a dishonest RPC is still trusted** | partly |
| Duplicate jobs | idempotent processors, deterministic IDs | partly |
| Secret leakage | env only, log redaction, no keys in repo | scan |

## Tool results
- Slither 0.11.5: one finding, `low-level-calls` in `withdrawProceeds`. Intentional; return value checked.
- `pnpm audit`: clean after upgrading vitest to 4.1.12 and overriding `effect` 3.22.1 and `tmp` 0.2.7 (transitive).
- Container vulnerability scan: not run.

## Open items (none rated critical or high by this review)
1. Medium: re-granting approval revives an uncancelled listing at its old price.
2. Medium: the indexer trusts a single RPC provider.
3. Low: uploads are not malware- or content-scanned; polyglot files could pass magic-byte checks.
4. Low: the admin is a single key. Use a multisig before any real deployment.
5. Low: rate limiting is per IP and fails open for non-auth routes if Redis is down.
6. Low: attacker-chosen query strings create short-lived cache entries.
7. Low: ERC-1271 smart wallets cannot sign in (deferred).
8. Low: Docker Compose uses a default database password; ports bind to localhost only.
