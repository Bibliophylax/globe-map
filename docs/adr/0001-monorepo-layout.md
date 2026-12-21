# ADR 0001: One monorepo, frontend stays at root until Phase 1

- Status: accepted (proposed by cto, Phase 0)
- Date: 2026-12-16

## Context
The repo holds a working React + Vite globe-map deployed to GitHub Pages from the root. The library adds Python services (harvesting, pipelines, API) and shared data contracts. Moving files now risks breaking the live site for no Phase 0 benefit.

## Decision
Keep a single repository. In Phase 0 add only `registry/`, `schemas/` and `docs/`. In Phase 1 move the frontend to `apps/web/` in one dedicated PR and add `services/`, `pipelines/`, `packages/` as described in [docs/architecture/monorepo.md](../architecture/monorepo.md).

## Consequences
- One place for schemas, policy and code; the licensing gate can be enforced by CI across everything.
- Mixed npm + Python tooling; CI must be path-filtered to stay fast.
- If the harvest/pipeline code grows large or needs different access controls, split `pipelines/` into its own repo later; the schemas package is the seam.
