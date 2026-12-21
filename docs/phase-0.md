# Phase 0: foundations

Output of the first agent-team run (cto leading; ip-legal-crypto, librarian/data-engineer and harvesting-engineer as specialists). No harvesters were built.

| Deliverable | Where | Owner |
|---|---|---|
| Content policy: public domain by jurisdiction, host / link-out decision table, rights fields | [legal/content-policy.md](legal/content-policy.md) | ip-legal-crypto |
| Licence matrix (CC, PDM, ODbL…), NC/ND rules for API and RAG | [legal/licences.md](legal/licences.md) | ip-legal-crypto |
| Notice-and-takedown (DMCA, DSA), GDPR | [legal/takedown.md](legal/takedown.md) | ip-legal-crypto |
| Harvesting rules and the licensing gate | [legal/harvesting-rules.md](legal/harvesting-rules.md) | ip-legal-crypto |
| FRBR-lite data model, crosswalks, authorities, place + time on every record | [data-model/README.md](data-model/README.md) | librarian |
| Storage sketch (Postgres, immutable raw payloads) | [data-model/storage.md](data-model/storage.md) | data-engineer |
| JSON Schemas + 3 validated examples (`python3 schemas/validate.py`) | [../schemas/](../schemas/) | librarian |
| Source registry: 21 sources, endpoints, licences, rate limits, all `pending-review` | [../registry/](../registry/) | harvesting-engineer |
| Where Firecrawl fits | [harvesting/firecrawl.md](harvesting/firecrawl.md) | harvesting-engineer |
| Monorepo layout + ADR | [architecture/monorepo.md](architecture/monorepo.md), [adr/0001](adr/0001-monorepo-layout.md) | cto |
| Phase 1 backlog | [tickets/phase-1-backlog.md](tickets/phase-1-backlog.md) | cto |

## Open questions for the founder
1. ~~Commercial or non-profit?~~ **Decided:** non-profit; donations plus a subscription for tools and capacity, never for NC content ([ADR 0002](adr/0002-non-profit-funding-and-nc-content.md)).
2. Legal entity and home jurisdiction (drives DMCA agent, DSA/GDPR representatives).
3. ~~Works public domain in only one region?~~ **Decided:** aggregator model; show content only when PD in both EU and US, else metadata + link-out; no content stored on our servers; public items open in the browser's own viewer inside the page, with Download as a plain link to the holder (no relay); users keep their own copies client-side; shadow libraries excluded ([ADR 0003](adr/0003-aggregator-model.md)).
4. BCE years: astronomical numbering (year 0 = 1 BCE, EDTF-compatible), UI converts for display. Recommended.
5. Authority auto-link at confidence ≥ 0.9 (0.6–0.9 to review), dedup auto-cluster at ≥ 0.95. Recommended.

Not legal advice: get counsel before public launch.

## Caveats
- Registry entries list what could not be verified in an `unverified` field (British Library, DigiVatLib, parts of Wikidata, BHL, ORACC, CDLI, Gallica). robots.txt was not fetched live for any host; ticket 2 does that.
- Example identifiers in `schemas/examples/` are illustrative.
