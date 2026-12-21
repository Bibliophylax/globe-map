# Monorepo layout

Goal: add the library (registry, harvesters, pipelines, API, search) next to the globe-map frontend without breaking the live GitHub Pages site. Decision record: [ADR 0001](../adr/0001-monorepo-layout.md).

## Now (Phase 0, this PR)
The frontend stays at the repo root, untouched. Phase 0 adds only docs and data contracts:

```
globe-map/
├── src/, public/, scripts/, index.html, vite.config.ts, package.json   # globe-map frontend (unchanged)
├── .github/workflows/pages.yml                                          # Pages deploy (unchanged)
├── .claude/agents/                                                      # the 12-agent team
├── registry/            # source registry: sources.yaml + schema (the licensing gate reads this)
├── schemas/             # JSON Schemas for Work/Edition/Item/Agent/Place/TimeSpan/Rights/Provenance + examples
└── docs/
    ├── legal/           # content policy, licences, takedown, harvesting rules
    ├── data-model/      # FRBR-lite model, place/time, storage
    ├── harvesting/      # Firecrawl and other tooling notes
    ├── architecture/    # this file
    ├── adr/             # decisions
    └── tickets/         # Phase 1 backlog
```

## Target (during Phase 1)
```
globe-map/
├── apps/
│   └── web/             # the globe-map frontend, moved here in ONE dedicated PR
├── services/
│   └── api/             # public REST API (FastAPI, OpenAPI docs)
├── pipelines/
│   ├── connectors/      # one package per source id from registry/sources.yaml
│   ├── transform/       # raw payload -> records that validate against schemas/
│   └── quality/         # data-quality checks
├── packages/
│   └── schemas/         # schemas/ moved here; generates TS types (web) and Pydantic models (api, pipelines)
├── registry/            # stays at root: it is policy, not code
├── infra/               # IaC, added when we leave GitHub Pages-only hosting
└── docs/
```

Rules:
- **Two toolchains, one repo.** npm workspaces for `apps/web` and the TS side of `packages/schemas`; `uv` workspace for Python (`services/api`, `pipelines/*`).
- **Path-filtered CI.** `pages.yml` only builds on changes under `apps/web/` or `packages/schemas/`; Python CI only on `services/`, `pipelines/`, `registry/`, `schemas/`.
- **The move of the frontend is its own PR**, with `pages.yml` updated (`working-directory: apps/web`, artifact `apps/web/dist`) and the live site checked after merge. Nothing else in that PR.
- **Schemas are the contract.** Pipelines must emit records that validate; the API serves the same shapes; the web types are generated, not hand-written.
- **Gate in CI.** A job fails if any connector under `pipelines/connectors/<id>` exists for a registry entry whose `legal_status` is not `approved`.
