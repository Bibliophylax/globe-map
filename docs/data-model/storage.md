# Storage and pipeline view (data-engineer)

Principle: Postgres is the system of record for curated entities; raw harvested *metadata* payloads are immutable in object storage (no content files are stored, per ADR 0003); the search index and tiles are derived and rebuildable.

```
harvest -> raw/ (object storage, immutable) -> staging schema -> normalise/reconcile/dedup -> core schema (Postgres, SoR)
                                                                                       \-> search index (derived)  -> API/globe
```

## 1. Raw layer (object storage, S3-compatible)
- Layout: `raw/{source_id}/{harvest_run_id}/part-0000.jsonl.zst` (or `.parquet` for bulk dumps, e.g. CDLI, OpenAlex). One manifest per run: `raw/{source_id}/{run}/_manifest.json` with request params, source ToS/licence version, counts, per-file SHA-256.
- Each line: `{source_record_id, retrieved_at, http_status, content_type, payload}`; the record's `raw_payload_sha256` (see provenance schema) is the hash of the canonical payload bytes. Write-once (object lock / no overwrite); corrections create a new run.
- Parquet columns for dumps: partition by `source_id`, `run_date`. Retain forever (small compared to value); takedown = tombstone entry never silent edits.

## 2. Postgres core (sketch)
Types: ULIDs stored as `text` with CHECK on prefix pattern (or `uuid` + prefix in view); timestamps `timestamptz`; PostGIS for geometry.

```sql
source(id text pk, name, base_url, licence_uri, tos_url, legal_signed_off bool, signed_off_at timestamptz, cadence);
harvest_run(id text pk, source_id fk, started_at, finished_at, raw_uri, record_count, status);

work(id text pk, work_type text, title text, languages text[], cluster_id text, merged_into text, created_at, updated_at);
edition(id text pk, work_id fk, title, expression jsonb, carrier, container jsonb, ...);
item(id text pk, edition_id fk, item_type, access_url, iiif_manifest_url, holding jsonb, hosting jsonb, ...);
agent(id text pk, agent_type, pref_label, ids jsonb, reconciliation jsonb);
place(id text pk, pref_label, kind, geom geometry(Geometry,4326), uncertainty_radius_m, ids jsonb, valid_time jsonb);

work_agent(work_id, agent_id, role, attribution);
work_subject(work_id, scheme, subject_id, label);
identifier(entity_type, entity_id, scheme, value, normalized, unique(scheme, normalized) WHERE scheme in (authoritative set));

place_assertion(id bigserial pk, entity_type, entity_id, role, place_id fk null, label, geom geometry, radius_m, precision, certainty, provenance_id fk);
timespan(id bigserial pk, entity_type, entity_id, role, edtf text, start_year int, end_year int, precision, certainty, periodo_id, provenance_id fk,
         CHECK (start_year <= end_year));
rights(item_id pk fk, rights_statement, licence, basis, jurisdiction, determined_by, determined_at, evidence_url, host_allowed bool, review_status);
provenance(id bigserial pk, entity_type, entity_id, source_id fk, source_record_id, harvest_run_id fk, retrieved_at, raw_payload_sha256, method, confidence);

merge_log(id, kind, from_id, to_id, rule, score, decided_by, decided_at);
review_queue(id, kind 'agent_match'|'place_match'|'work_dedup'|'rights', payload jsonb, score, status, assigned_to, decided_at);
```
Indexes: GiST on `place_assertion.geom` and `place.geom`; btree on `timespan(start_year, end_year)` (or `int4range` GiST column `span`); GIN on `identifier` lookups; partial unique indexes for strong IDs. Rights `host_allowed` is checked by a DB constraint/trigger preventing `item.hosting.hosted=true` unless `host_allowed`.

## 3. Search index (derived)
Elasticsearch/OpenSearch or Typesense (search-engineer's choice, ADR). Built from Postgres by a deterministic projection job (document = Work with nested editions/items summaries, flattened `places[]` as `geo_point`/`geo_shape` and `time[]` as `integer_range`). Rebuild from scratch must be possible at any time; no data lives only in the index. Tiles/aggregations for the globe are derived the same way.

## 4. Migrations and versioning
- Schema migrations via a forward-only tool (Atlas/Alembic/sqitch; pick one in an ADR), reviewed in PRs, applied in CI against a fresh DB plus a snapshot of sample data.
- JSON Schemas in `/schemas` are versioned (`$id` stays, `schema_version` added to stored JSONB when breaking); additive changes only without a major bump. Backfills run as idempotent jobs reading from `raw/`, so a model change = re-run normalisation, not re-harvest.
- Idempotency: upsert key = `(source_id, source_record_id)` per entity; each run is replayable.
- Data-quality tests in CI/pipeline: schema validation, EDTF parse and start/end consistency, coordinate range, orphan references, duplicate strong IDs, source registry sign-off check.
- Backups: PITR for Postgres; raw bucket versioned and replicated (cloud-architect); preservation-archivist owns fixity of raw metadata payloads.
