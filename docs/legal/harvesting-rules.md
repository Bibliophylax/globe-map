# Harvesting rules for every connector

> Not legal advice. Draft by the ip-legal-crypto agent; counsel should review the ToS assessment method and the source registry before launch.

Status: draft v0.1 (2026-12-16). Binding on harvesting-engineer, data-engineer and distributed-systems-engineer. Related: [content-policy.md](content-policy.md), [licences.md](licences.md).

## 1. The gate (hard rule)
- **No request leaves our infrastructure for a source unless its source-registry row has `legal_status = approved`.**
- Enforced in two places:
  1. **CI check**: every connector declares its `source_id`; CI fails if the registry row is missing, `legal_status != approved`, `tos_reviewed_at` is older than 12 months, or required fields are empty.
  2. **Runtime check**: the harvester loads the registry at start-up and refuses to run (and alerts) for non-approved sources. Status changes to `suspended` take effect on the next job.
- Only ip-legal-crypto (or a human reviewer named in CODEOWNERS for the registry file) can set `approved`. Registry changes require a PR review from that owner.

### Required registry fields

| Field | Example |
|---|---|
| `source_id`, `name`, `homepage` | `openalex`, OpenAlex, https://openalex.org |
| `access_method` | `api`, `bulk_dump`, `oai-pmh`, `iiif`, `sitemap`, `html_scrape`, `firecrawl` |
| `tos_url`, `tos_snapshot_sha256`, `tos_reviewed_at`, `tos_reviewed_by` | Snapshot of ToS archived and hashed at review time |
| `tos_automated_access` | `allowed`, `allowed_with_limits`, `prohibited`, `silent` |
| `robots_txt_snapshot_sha256`, `robots_checked_at` | |
| `tdm_optout` | `none`, `robots`, `tdmrep`, `tos`, `http_header` (see section 6) |
| `rate_limit` | e.g. `10 req/s, polite pool with mailto` |
| `auth` | `none` or `api_key (own account, terms accepted by founder)` |
| `metadata_licence`, `content_licence_default` | URIs |
| `redistribution_allowed` | `metadata`, `metadata+content`, `none` |
| `attribution_text` | Exact credit line |
| `database_right_risk` | `low` / `high` (EU sui generis, licence needed for substantial extraction) |
| `legal_status` | `proposed`, `approved`, `approved_metadata_only`, `suspended`, `rejected` |
| `notes`, `evidence_urls` | |

## 2. Access method order of preference
1. **Official bulk dumps / snapshots** (e.g. OpenAlex snapshot, Wikidata dumps, Crossref public data file) — least load on the source.
2. **Official APIs**, including [OAI-PMH](https://www.openarchives.org/OAI/openarchivesprotocol.html) and [IIIF](https://iiif.io/api/) endpoints, within documented limits.
3. **Sitemaps / feeds** the source publishes for reuse.
4. **HTML scraping** only when none of the above exist, ToS permits or is silent, robots.txt allows the paths, and the registry records why.
5. **Never**: logins we are not entitled to, shared or purchased credentials, paywalls, CAPTCHAs, hidden/undocumented APIs behind authentication, shadow libraries.

## 3. Robots.txt and ToS
- Parse and obey robots.txt per [RFC 9309](https://www.rfc-editor.org/rfc/rfc9309) for our User-Agent token and `*`; re-fetch at least every 24 h; obey `Crawl-delay` where present even though RFC 9309 does not define it.
- If robots.txt is unreachable with 5xx, treat as full disallow (RFC 9309 s.2.3.1.4); 4xx = no rules.
- A ToS that prohibits automated access is binding on us (contract), regardless of whether robots.txt allows it. Prohibited -> `rejected` or ask the source for permission/partnership.
- In the US, circumventing technical barriers risks CFAA claims (cf. *Van Buren v. United States*, 593 U.S. 374 (2021); *hiQ Labs v. LinkedIn*, 9th Cir. 2022) and contract claims; in the EU, substantial extraction from a protected database requires permission (Directive 96/9/EC Art. 7). Our rule is simpler than the case law: if a barrier exists, we stop.
- If a source blocks us, we **stop and contact them**; we never rotate IPs, user agents or proxies to evade the block.

## 4. Identification
- Honest User-Agent on every request, e.g. `OpenLibraryHarvester/1.0 (+https://<project-domain>/bot; bot@<project-domain>)`. Use a role mailbox, not a personal address.
- Publish a `/bot` page: what we collect, rate limits, how to opt out or contact us, our IP ranges.
- Where APIs ask for it (Crossref/OpenAlex "polite pool" `mailto`), pass the role mailbox.
- No residential proxies, no rotation of IPs or User-Agents, no headless browsers pretending to be human users, no fingerprint spoofing, no geo-location spoofing.

## 5. Rate limits and load
- Default: **1 request/second per host**, one concurrent connection, unless the source documents a higher limit; never exceed documented limits.
- Honour `429` and `503` with `Retry-After`; exponential backoff with jitter; circuit-breaker after repeated errors.
- Harvest in the source's off-peak hours for large jobs; prefer incremental harvests (OAI-PMH `from`, API `updated_since`).
- Shared token-bucket per host across all workers (distributed-systems-engineer owns the implementation).

## 6. TDM opt-outs (EU DSM Art. 4)
Record and honour machine-readable reservations of text-and-data-mining rights ([Directive (EU) 2019/790 Art. 4(3)](https://eur-lex.europa.eu/eli/dir/2019/790/oj)): ToS clauses, robots.txt rules targeting AI/TDM agents, the [W3C TDMRep community group](https://www.w3.org/community/tdmrep/) `tdm-reservation` header/file. If a reservation exists, we may still store **metadata** (facts) but must not mine or embed the content.

## 7. Caching and storage
- Cache raw responses (WARC or raw JSON) with request URL, timestamp, response headers, SHA-256 of the body, and the connector version. This is our provenance.
- Respect `ETag`/`Last-Modified` with conditional requests to avoid re-downloading.
- Content from `approved_metadata_only` sources: raw payloads may be cached for parsing but **content bodies (full text, images) are discarded** after metadata extraction, or never fetched.
- Harvest logs are append-only, hashed per batch into a Merkle manifest and signed (Ed25519/Sigstore) so we can prove what we fetched, when, under which ToS snapshot.

## 8. Third-party scraping services (Firecrawl and similar)
Allowed **only** when all of these hold, and recorded with `access_method = firecrawl`:
1. The source has **no API, dump, OAI-PMH, IIIF or feed** that covers the data.
2. The source's **ToS allows or does not prohibit automated access**, and **robots.txt allows** the paths (we check robots ourselves; do not rely on the vendor).
3. The data is **publicly accessible** without login, paywall or CAPTCHA.
4. Configuration: proxy mode `basic` only (Firecrawl documents `basic`, `enhanced` and `auto`, and routes through proxies by default; `auto` escalates to `enhanced` on failure) ([Firecrawl proxies docs](https://docs.firecrawl.dev/features/proxies)). **Never `enhanced`/`auto`/stealth modes, never `location` settings to get around geo-blocks**. Set our honest User-Agent header where the service supports custom headers.
5. If a basic request fails because of a block, the answer is **stop**, not escalate.
6. Same rate limits as section 5; the vendor's own ToS and DPA are reviewed and recorded.
7. Results pass through the same licensing gate: scraped text is metadata-only unless the source's content licence allows hosting.

## 9. Before the first harvest (checklist)
- [ ] Registry row complete, ToS + robots snapshot hashed, `legal_status = approved`.
- [ ] Access method is the most preferred available (section 2).
- [ ] User-Agent and contact set; `/bot` page live.
- [ ] Rate limit configured; backoff tested.
- [ ] Licence mapping to `rights_statement` defined (content-policy section 5).
- [ ] Personal-data fields minimised (takedown.md section 5).
- [ ] Sample of 50 records reviewed by ip-legal-crypto for licence correctness.

## 10. Ongoing
- ToS and robots re-check every 12 months or on notice of change; a diff in the ToS snapshot hash triggers re-review and pauses the connector if automated-access terms changed.
- Any complaint from a source -> pause connector within 1 business day, review, respond.
