# Source registry

`sources.yaml` is the single list of every external source the open library may ingest. `sources.schema.json` (JSON Schema 2020-12) validates one entry. Review date of the current content: 2026-12-16.

## The gate rule
A connector under `harvesters/<source>/` may run (locally, in CI against live hosts, or in production) **only when its entry has `legal_status: approved`**. Loaders must read the registry and refuse otherwise. Only `ip-legal-crypto` changes `legal_status`. All entries start as `pending-review`. Other values: `needs-agreement` (ask the institution for a data agreement), `rejected`.

CI never hits live sources; contract tests use recorded fixtures.

## Excluded sources
Shadow libraries and piracy link sites (Anna's Archive, Library Genesis, Sci-Hub, Z-Library, piracy subreddits or link lists, and similar) are never added, not even as link targets. See [ADR 0003](../docs/adr/0003-aggregator-model.md). Legal candidates still to evaluate: Unpaywall, CORE, Open Library, WorldCat, publisher landing pages.

## Field definitions
| Field | Meaning |
|---|---|
| id | Lowercase slug, equals the `harvesters/<id>/` directory |
| name, homepage | Human name and landing page |
| content_types | What records are (works, manuscripts, entities, ...) |
| coverage | eras, languages, approx_records (state date/source or say unverified) |
| access_methods | List of `{type, endpoint, doc_url, verified}`. type: api, oai-pmh, bulk-dump, iiif, sitemap, sru, sparql, feed, web-only. `verified: true` only if confirmed in official docs at `last_checked` |
| auth | none / api-key / polite-email / token / application / none-recommended-key, plus notes and doc URL |
| rate_limit | Documented numbers with the doc URL beside them; "unverified" if none found |
| metadata_licence | Licence of the descriptive metadata, with source URL |
| content_licence | Licence of the objects/text/images; `per_item: true` when it varies per record (then the connector must record the item-level licence) |
| tos_url, robots_notes | Terms of service link; robots.txt findings (the harvester must fetch and store robots.txt per host) |
| harvest_method | Recommended route in the order bulk dump, API/protocol, sitemap, HTML last |
| incremental_strategy | type: cursor / from-date / dump-diff / etag / manifest-diff / none, with details |
| place_time_fields | Geo and time data the source exposes for the globe |
| file_delivery | Optional. `https`, `cors`, `frameable`, `disposition` (inline/attachment), `formats`, `checked_at`, `sample_url`: how the holder serves files to browsers. `null` = not yet checked. Filled by the weekly delivery check (backlog ticket 13); decides how the site's Read / Download buttons behave (ADR 0003) |
| firecrawl_ok | true only if ToS and robots allow automated access AND no API or dump exists. Otherwise false, with `firecrawl_reason` |
| legal_status | pending-review / approved / needs-agreement / rejected |
| priority | P1 / P2 / P3 (below) |
| unverified | List of claims not confirmed against official docs. Empty = fully verified |
| last_checked | Date of the last doc review |

Conventions: licence strings quote the source; never upgrade a licence (for example "CC0" only if stated). "unverified" is a valid and honest value.

## Adding a source
1. Read the official docs and ToS. Prefer dump, then API/protocol, then sitemap, HTML last.
2. Add an entry to `sources.yaml` with `legal_status: pending-review`. Put the doc URL next to every number and licence. List what you could not confirm under `unverified`.
3. Validate: Validate each item of `sources:` against `sources.schema.json` (for example with Python `yaml` + `jsonschema`, run with `-I`), and check ids are unique. Fix until 0 errors.
4. Hand to `ip-legal-crypto` for ToS and licence sign-off. Mapping questions go to `librarian`, storage questions to `data-engineer`.
5. Only after `approved` does `harvesting-engineer` build the connector (`list_records(since)`, `fetch(id)`, `normalize(raw)`), keeping raw payload, URL, retrieval timestamp, stated licence and hash on every item.

Re-check docs at least every 6 months; rates and access change (for example OpenAlex now uses API keys and a daily budget, and PMC retired its OA Web Service in 2026).

## Priorities
P1 = MVP: best metadata licences and place/time value, with bulk or protocol access. P2 = valuable, but rights or access need work. P3 = later or needs an agreement.

| Priority | Sources | Why |
|---|---|---|
| P1 | openalex, crossref, arxiv | Scholarly backbone; CC0 or near; snapshots/OAI |
| P1 | wikidata | CC0 gazetteer and authority hub (places, dates, people) |
| P1 | gutenberg | Catalogue feeds; PD texts (US status only) |
| P1 | cdli, oracc | Ancient Near East; rich provenience and period fields; image and per-project licences need care |
| P1 | wellcome, e-codices | IIIF libraries with clearest metadata terms (CC0 / CC BY) |
| P2 | hathitrust, gallica, europeana, bhl, internet-archive, loc, bodleian | Large; per-item rights or throttling to manage |
| P3 | pmc-oa, doaj, wikisource, british-library, digivatlib | Low historical value, SA obligations, or unverified/closed |

Unverified items are listed in each entry's `unverified` field; the largest gaps are british-library, digivatlib, oracc, cdli, bhl and internet-archive.
