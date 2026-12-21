# Phase 1 backlog (prioritised)

Phase 1 = MVP: harvest a few sources, store clean records, search them, show them on the globe, expose a read-only API. Each item names its owner agent. Nothing is harvested until its registry row has `legal_status: approved`.

| # | Ticket | Owner | Depends on | Done when |
|---|---|---|---|---|
| 1 | Founder decisions (non-profit decided, ADR 0002): legal entity/jurisdiction, BCE year convention, authority-match thresholds (see "Open questions" in [Phase 0 summary](../phase-0.md)) | founder + cto | – | Answers recorded as ADRs |
| 2 | Legal sign-off of P1 sources (OpenAlex, Crossref, arXiv, Wikidata, Gutenberg, CDLI, ORACC, Wellcome, e-codices); fill the `unverified` fields; fetch and record robots.txt per host; evaluate ADR 0003 candidates (Unpaywall, CORE, Open Library, WorldCat) | ip-legal-crypto + harvesting-engineer | 1 | P1 rows `approved` or `rejected` with evidence |
| 3 | CI: validate `registry/sources.yaml` and `schemas/examples/` on every PR; licensing-gate check | data-engineer + security-engineer | – | Workflow green on main, fails on a bad row |
| 4 | Move frontend to `apps/web/`, set up npm + uv workspaces, path-filtered CI (ADR 0001) | fullstack-developer | 3 | Pages site still live after merge |
| 5 | Postgres schema + migrations from `docs/data-model/storage.md`; raw payload store (JSONL/Parquet) | data-engineer + cloud-architect | 1 | Example records load and round-trip |
| 6 | First connectors from dumps/APIs: Wikidata (places/people/works with coords+dates), OpenAlex (snapshot), CDLI + ORACC | harvesting-engineer | 2, 5 | Incremental run reproducible, raw kept, provenance on every record |
| 7 | Transform + authority linking (Wikidata, GeoNames, Pleiades, PeriodO) and dedup | data-engineer + librarian | 6 | Records validate; place + time on >90% of P1 records |
| 8 | Search index (BM25 + geo + time filters, facets); pick engine via ADR (OpenSearch vs Meilisearch vs Typesense vs Postgres FTS) | search-engineer | 7 | Search by text, bbox, year range under 300 ms on MVP data |
| 9 | Read-only REST API (FastAPI): /works, /search, /places, /timeline with OpenAPI docs; API keys and rate limits | fullstack-developer + security-engineer | 8 | Security review passed |
| 10 | "Library" layer on the globe-map + simple record page with link-out / embedded holder IIIF viewer for PD items; client-side reader for the user's own files (stored in the browser, never uploaded) | fullstack-developer | 9 | Records appear on globe and timeline |
| 10b | Read / Download / Open-a-downloaded-file / Open-at-library buttons per ADR 0003: native PDF viewer in iframe (new tab on mobile), PDF.js/EPUB/IIIF for CORS-enabled holders and local files; no relay, no file servers | fullstack-developer + ip-legal-crypto | 10, 13 | A PD book and an open-access paper read in-page and download from the holder; EPUB opens from disk; nothing passes through our servers |
| 11 | Hosting plan beyond GitHub Pages (API + DB + object storage for raw metadata only; no content files), cost on a non-profit budget | cloud-architect | 5 | ADR with monthly cost estimate |
| 13 | Weekly delivery check: for each approved source, fetch a sample file URL (HEAD/polite GET within rate limits) and record https, CORS, frame headers, Content-Disposition into `file_delivery`; open a PR on changes | harvesting-engineer | 2 | GitHub Action runs weekly; registry updated |
| 12 | Takedown inbox + transparency log stub, `/bot` page for our User-Agent | ip-legal-crypto + fullstack-developer | 9 | Published before any public launch |

Deferred to Phase 2+: OCR/HTR, embeddings and RAG reader companion, preservation of metadata snapshots, scaling workers, SEO.
