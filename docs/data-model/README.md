# Data model (FRBR-lite) v0.1

Status: Phase 0 draft by librarian, pending ip-legal-crypto sign-off on the Rights fields and CTO ADR on open decisions at the end.
Machine-readable form: `/home/user/globe-map/schemas/*.schema.json` (JSON Schema 2020-12). Storage view: [storage.md](storage.md).

Standards applied: [FRBR/IFLA LRM](https://repository.ifla.org/handle/123456789/40), [RDA](https://www.rdatoolkit.org/), [BIBFRAME 2.0](https://www.loc.gov/bibframe/docs/bibframe2-model.html), [Dublin Core Terms](https://www.dublincore.org/specifications/dublin-core/dcmi-terms/), [EDTF (LoC)](https://www.loc.gov/standards/datetime/), ISO 639-3, ISO 15924, [GeoJSON RFC 7946](https://datatracker.ietf.org/doc/html/rfc7946), [RightsStatements.org](https://rightsstatements.org/), [W3C PROV-O](https://www.w3.org/TR/prov-o/), [IIIF Presentation 3](https://iiif.io/api/presentation/3.0/), [Linked Art](https://linked.art/model/).

## 1. Entities

```
Work 1 ──< 0..n Expression (optional) ──< 1..n Edition ──< 1..n Item
 │  (Expression is embedded in Edition until it is shared; an Edition always has one effective Expression)
 ├── n..m Agent       (creator, translator, scribe, publisher, holder; via role)
 ├── n..m Subject     (LCSH/FAST/Wikidata/DDC/UDC)
 ├── 1..n PlaceAssertion -> Place   (role-bearing)
 └── 1..n TimeSpan
Edition, Item also carry PlaceAssertion[] and TimeSpan[].
Every record -> 1..n Provenance -> Source (harvest source registry).  Item -> exactly 1 Rights.
```

| Entity | Meaning | FRBR / BIBFRAME | Key fields |
|---|---|---|---|
| Work | The abstract creation: "the Epic of Gilgamesh", "Maxwell 1865 paper", one administrative tablet text | Work | title(s), creators, languages, subjects, identifiers, places, time |
| Expression | A realisation: original text, translation, transliteration, critical edition. Optional; stored embedded in Edition (`expression`) | Expression | type, language, script, contributors |
| Edition (Manifestation) | A published or catalogued form: a printing, a journal article version of record, a CDLI transliteration, a codex as a document | Manifestation / Instance | title, publisher, container, carrier, identifiers (ISBN, DOI) |
| Item | A concrete copy: physical object or digital file/manifest. Rights gate lives here | Item | item_type, access_url, iiif_manifest_url, holding, hosting, rights |
| Agent | Person, organisation, family | Agent | pref_label, birth/death/active, authority ids |
| Place | Authority place with geometry | (Linked Art Place) | kind, geometry, uncertainty, authority ids, valid_time |
| TimeSpan | Dated assertion (EDTF + numeric) | (Linked Art Time-Span) | role, edtf, start_year, end_year, precision, certainty, periodo_id |
| Subject | Controlled topic | Topic | scheme, id, label, multilingual labels |
| Source | Harvest source registry entry (OAI endpoint, CDLI dump, BHL, Gutenberg) | Admin metadata | id (`src_*`), base URL, licence/ToS sign-off, cadence |
| Rights | Determination for an Item (and inherited down) | Usage rights | rights_statement, licence, basis, jurisdiction, determined_by/at, evidence_url, host_allowed |
| Provenance | Which source record and raw payload an assertion came from | PROV Entity/Activity | source_id, source_record_id, retrieved_at, harvest_run_id, raw_payload_sha256 |

Cardinalities: Work 1:n Expression (0 allowed), Expression 1:n Edition, Edition 1:n Item. An Edition without translation has an implicit "original" Expression. Work:Agent and Work:Subject are many-to-many. A Work with unknown anything still has >=1 PlaceAssertion and >=1 TimeSpan (use `certainty: unknown`) so it can always be mapped (section 3).

## 2. Examples (full JSON in `schemas/examples/`)

| Kind | Work | Edition | Item |
|---|---|---|---|
| Cuneiform tablet (CDLI P-number, ORACC text) | Text of one tablet; identifiers `cdli:P…`, `oracc:project/P…`; lang `sux`/`akk`, script `Xsux`; created_at find site, time `-2111/-2003` (Ur III) | Transliteration/ATF edition (Expression type transliteration) | The physical tablet: shelfmark, `held_at` museum, `found_at` site; rights metadata-only until cleared |
| Medieval codex (IIIF at a library) | The text (e.g. Psalter); created_at scriptorium city, time `1250/1299` | The codex as a document | IIIF manifest URL (identifier + `iiif_manifest_url`), holder agent, shelfmark; `hosted:false`, we link/embed the holder's manifest |
| 19th c. journal article (Crossref/BHL DOI) | Article; DOI identifier; published_at city | Journal version: container (title, ISSN, volume, pages) | PDF/page images at publisher or BHL; rights `public_domain_age` |
| arXiv preprint | Preprint; identifier `arxiv:YYMM.NNNNN`; published_at unknown/institution (`certainty` accordingly) | Each arXiv version (v1, v2) is an Edition; the journal version is another Edition of the same Work | PDF at arxiv.org; rights from the per-paper licence |
| Gutenberg book | Book (Wikidata QID if known) | The Gutenberg ebook release (`gutenberg:NNNN`) as Edition of the source print edition (note original imprint in `edition_statement`) | EPUB/HTML/TXT files; rights `public_domain_*` with Gutenberg's US-only caveat (jurisdiction `US`) |

Notes: BHL items: Edition = the BHL "Part" or "Item", identifiers `bhl`, `doi`. For arXiv, Crossref and Gutenberg, sources assert both pre-AI date and place poorly; we record `certainty: inferred/unknown` rather than guess.

## 3. Place and time on EVERY record (globe-map feed)

### Place roles
| role | Meaning |
|---|---|
| `created_at` | Where the work/text/object was made (scriptorium, workshop, author's seat) |
| `published_at` | Place of publication / imprint |
| `found_at`, `excavated_at` | Find-spot / excavation site (objects); `found_at` may be uncertain when from the antiquities market |
| `held_at` | Current holding institution's location (Item) |
| `about` | Place(s) discussed (subject geography) |

A `place_assertion` = `{role, place_id?, label?, geometry?, uncertainty_radius_m, precision, certainty, provenance?}`. `place_id` points to a Place authority row; `geometry` and `label` are denormalised so the indexer needs no join and unreconciled places still plot.
- Geometry: GeoJSON Point (default), Polygon/MultiPolygon for regions (e.g. "Mesopotamia"); lon/lat WGS84. Ancient sites use Pleiades coordinates; modern places GeoNames.
- `uncertainty_radius_m`: radius of the circle within which the true location lies (a region polygon needs none). Globe draws a fuzzy disc when > ~25 km at current zoom.
- `precision`: exact | site | settlement | district | region | country | continent | unknown. `certainty`: certain | probable | possible | uncertain | unknown.
- Places are reconciled to Wikidata, GeoNames, Pleiades (ancient), TGN (historic names); `reconciliation.status` in {matched, probable, unmatched, needs_review, rejected} with a confidence; below 0.8 goes to the review queue.

### Time
- `edtf` is the source of truth (EDTF levels 0-2): `1865`, `1250/1299`, `12XX`, `1865?`, `-2111/-2003`, `../1900`, `unknown`.
- Derived `start_year`/`end_year`: integers, astronomical numbering (EDTF/ISO 8601: year 0 = 1 BCE, so 2112 BCE = -2111). UI converts to BCE labels (display = `1 - year` for year <= 0). Null = unbounded/unknown. Uncertain/approximate dates widen the interval (e.g. `1250~` -> 1245..1255 by rule, pipeline-configurable).
- `precision`: day | month | year | decade | century | millennium | unknown. `certainty`: certain | approximate | uncertain | inferred | unknown.
- `role`: created, published, excavated, covered (period the work is about), digitized, active, valid.
- Named periods: `periodo_id` (+ `period_label`) from [PeriodO](https://perio.do/); when a source gives only "Ur III", we link the PeriodO period and fill numeric years from its bounds, marking `method: derived` in provenance.
- Provenance of each assertion: assertions may carry their own `provenance`; if absent they inherit the record's first provenance entry. Reconciled/derived values carry `method: reconciled|derived|ml_inferred` and `confidence`.

### How the frontend queries it
The search index (derived, see storage.md) holds one flattened document per Work (plus Item-level docs for map pins) with:
`places[] {role, lon, lat, radius_m, geo_shape?, certainty}`, `time[] {role, start_year, end_year, certainty}`, `work_type`, `languages`, `host_allowed`, `subjects`.
- Timeline slider `[t0,t1]`: filter `time.role in (created,published) AND start_year <= t1 AND end_year >= t0` (interval overlap; "covered" is an alternate toggle for subject time). Histogram = bucketed counts over `start_year..end_year` midpoints per decade/century based on zoom.
- Globe viewport: geo bounding-box or tile query on `places` with role chosen by a UI facet (made/published, found, held, about); clustering by geohash/H3 aggregations server-side; fuzzy discs use `radius_m`.
- Combined query = bbox AND time overlap AND facets (language, type, rights `host_allowed`); one point per (record, role) so a tablet shows at find-spot and museum with different markers.
- API returns the GeoJSON FeatureCollection with `properties: {id, title, role, start_year, end_year, certainty}`; detail view fetches the full record from Postgres.

## 4. Authority control

| Authority | Used for | Link/ID form |
|---|---|---|
| Wikidata | Hub for everything; Works, Agents, Places, Subjects | `Q123` |
| VIAF, ISNI, LCNAF | Persons/orgs | numeric; LCNAF `n79021164` style |
| ORCID | Modern researchers (preprints, post-1990) | `0000-0002-1825-0097` |
| GeoNames | Modern places | numeric |
| Pleiades | Ancient world places | numeric |
| TGN (Getty) | Historic place names/hierarchy | numeric |
| PeriodO | Named periods | `p0xxxxx` |
| LCSH / FAST | Subjects | `sh85…` / FAST number |
| DDC/UDC | Optional classification where source supplies | notation |

Matching: exact authority-ID match from source (confidence 1.0) > Wikidata external-ID crosswalk (0.95) > normalised-name + dates + place (0.7-0.9, via OpenRefine reconciliation APIs) > name only (<0.6, never auto-accepted). >= 0.9 auto-link, 0.6-0.9 `needs_review` queue (librarian), < 0.6 stay unmatched. Rejected pairs are remembered so they do not re-enter the queue. Labels: store language-tagged labels (en, de, fr, es, it, la, grc, ar, zh, ru at minimum) pulled from Wikidata, not machine-translated.

## 5. Mapping tables

### Work/Edition/Item to standards
| Our field | Dublin Core Terms | schema.org | BIBFRAME | Linked Art |
|---|---|---|---|---|
| Work.title | dcterms:title | name | bf:title / bf:Work | Name (`identified_by`) |
| Work.creators | dcterms:creator / contributor | author, contributor | bf:contribution (bf:Agent, role) | `produced_by.carried_out_by` |
| Work.languages | dcterms:language | inLanguage | bf:language | `language` |
| Work.subjects | dcterms:subject | about / keywords | bf:subject | `about` |
| Work.work_type | dcterms:type | CreativeWork -> Book, ScholarlyArticle, Manuscript, ArchiveComponent (collections/fonds-level), Map | bf:Work subtype | HumanMadeObject / LinguisticObject |
| places created_at | dcterms:spatial (no role) | locationCreated | bf:originPlace | `produced_by.took_place_at` |
| places published_at | dcterms:spatial | publication.location | bf:provisionActivity/bf:place | - |
| places about | dcterms:spatial | contentLocation | bf:geographicCoverage | `about` Place |
| places held_at | - | (Item) `holdingArchive` / location | bf:heldBy / bf:physicalLocation | `current_location` |
| time created | dcterms:created / temporal | dateCreated | bf:originDate | `produced_by.timespan` |
| time published | dcterms:issued | datePublished | bf:date (provisionActivity) | - |
| time covered | dcterms:temporal | temporalCoverage | bf:temporalCoverage | - |
| Edition.publisher | dcterms:publisher | publisher | bf:provisionActivity/bf:agent | - |
| Edition.container | dcterms:isPartOf | isPartOf (Periodical/PublicationIssue/Volume) | bf:partOf | `member_of` |
| identifiers | dcterms:identifier | identifier / sameAs / doi | bf:identifiedBy | `identified_by` |
| Item.access_url | dcterms:source / identifier | url, encoding.contentUrl | bf:electronicLocator | `representation` |
| Item.holding.shelfmark | - | - | bf:shelfMark | `identified_by` Identifier |
| rights | dcterms:rights, license | license, copyrightStatus | bf:usageAndAccessPolicy | `subject_to` Right |
| Edition.expression translation | dcterms:isVersionOf / hasVersion | translationOfWork, translator | bf:translationOf | - |

schema.org selection: tablets and codices -> `Manuscript` (codex) or `CreativeWork` + `additionalType` `HumanMadeObject` (tablet); articles -> `ScholarlyArticle`; books -> `Book`; archive fonds/series -> `ArchiveComponent`. Emission is the growth-seo/fullstack task; the model only guarantees the data.

### Source formats to core model (crosswalk summary)
| Source | Work | Edition | Item | Place/Time notes |
|---|---|---|---|---|
| OAI-PMH oai_dc | dc:title, creator, subject, language | dc:publisher, dc:date, dc:identifier(ISBN/DOI) | dc:identifier URL | dc:coverage/dc:date free text -> parse to EDTF, geocode, flag `inferred` |
| MARCXML | 245/1xx/7xx, 041, 6xx | 250, 260/264, 020/022, 035(OCLC) | 856 $u, 852 shelfmark | 008/07-14 dates (-> EDTF), 260 $a place, 651 about, 034 coordinates |
| MODS | titleInfo, name, subject | originInfo (place, dateIssued, dateCreated) | location/url | originInfo/place + dateCreated/@qualifier -> certainty |
| Crossref JSON | title, author (ORCID), subject | container-title, ISSN, volume, page, publisher, issued | URL, link[], license[] | publisher-location -> published_at (inferred) |
| OpenAlex | work id -> `openalex` identifier; authorships (ORCID, institution ROR) | primary_location.source | locations[].pdf_url, license | institution geo -> weak hint only |
| TEI header | titleStmt, msContents | publicationStmt, sourceDesc | msIdentifier (repository, idno), facsimile | origPlace, origDate@notBefore/@notAfter -> EDTF interval |
| IIIF Presentation manifest | label, metadata[], summary | metadata publisher/date | manifest `id`, `rights`, `provider` | navPlace extension -> geometry; `navDate` -> time |
| CDLI / ORACC catalogue | Text (P-number, designation, genre, language) | transliteration (ATF) | Artifact: museum no., collection | provenience -> Place (reconcile Pleiades), period -> PeriodO, dates_referenced -> EDTF |

## 6. Identity and deduplication rules

Stable internal IDs: `<type>_<ULID>` (Crockford base32, 26 chars): `wrk_`, `exp_`, `edt_`, `itm_`, `agt_`, `plc_`; sources use readable slugs `src_cdli`. IDs are minted once, never reused or recycled, and merged-away IDs stay as redirects (`merged_into`). ULID gives time-sortable, URL-safe keys; public URLs: `/w/{ulid}` (prefix dropped).

External identifiers are normalised and stored in `identifier(scheme, value, normalized)` with a unique index per scheme where the scheme is authoritative.

| Level | Strong keys (auto-merge) | Weak keys (candidate, needs score/review) |
|---|---|---|
| Item | IIIF manifest URL (normalised: https, no trailing slash/query); CDLI P-number (Artifact); (holder, shelfmark); content SHA-256 | access_url |
| Edition | DOI (lower-case, strip resolver prefix); ISBN-13 (convert ISBN-10, strip hyphens); OCLC number; arXiv id+version; Gutenberg id; BHL part/item id; LCCN | title+publisher+year |
| Work | Wikidata QID; CDLI P-number (for tablet texts); ORACC text id; DOI/arXiv "concept" links (preprint <-> VoR via Crossref `relation`, OpenAlex, arXiv `journal-ref`) | normalised title + first-author authority id + year +/-2 + language |
| Agent | ORCID, ISNI, VIAF, LCNAF, Wikidata | normalised name + life dates + place |
| Place | GeoNames, Pleiades, TGN, Wikidata | name + proximity (<5 km) + type |

Rules for the data-engineer:
1. Normalise then block: key = normalised identifier; second pass blocking on `(title_norm_trigram, first_author_id, decade)`.
2. Strong key collision: merge automatically, unless the two sides carry conflicting different strong keys of the same scheme (e.g. two DOIs for one ISBN) -> `needs_review`.
3. Weak match score = weighted title similarity (Jaro-Winkler/trigram >= 0.92), author match, year distance, language, container; >= 0.95 auto-cluster as Work-cluster (`cluster_id`, not destructive), 0.80-0.95 review queue, < 0.80 distinct.
4. Clustering is non-destructive: records keep their own rows; `cluster_id` groups Works; the display record is a survivorship merge (prefer source with authority IDs, then most complete, then highest source priority).
5. Never merge Works that differ in language only unless linked as Expressions (translation_of); never merge different volumes (volume/part mismatch is a hard blocker); different Items of the same Edition (two scans) stay separate Items.
6. Every merge is logged (who/rule/score/time) and reversible.
7. Dedup runs per source-run in a staging schema, and only then upserts into the core.

## 7. Validation rules (beyond the schemas)
- Every Work/Edition/Item has >=1 place assertion and >=1 TimeSpan; `start_year <= end_year`; start/end must equal the interval derived from `edtf`.
- `rights.host_allowed=true` requires `evidence_url` and (for production) `review_status=legal_signed_off`. `hosting.hosted=true` requires `host_allowed=true`. The index only exposes `host_allowed` content downloads; everything else is link-out.
- Source must exist in the registry with licence/ToS signed off before records referencing it can load.
- Language codes ISO 639-3, scripts ISO 15924, coordinates in range, ULIDs well-formed, referenced ids exist.
- Metadata describing copyrighted works is fine; we never store their full text or images (policy, enforced by `host_allowed`).

## 8. Open decisions
1. BCE year convention in numeric fields: astronomical (year 0 = 1 BCE, as EDTF) vs historical (no year 0). Proposed: astronomical.
2. Expression stays embedded in Edition for v0.1 (promote later). Confirm.
3. Rights default: records without a signed-off rule get `host_allowed=false` (metadata and link-out only). Confirm with ip-legal-crypto.
4. Search engine and migration tool choices (ADRs by search-engineer and data-engineer).
5. Auto-link threshold for authority matches (0.9) and dedup auto-cluster threshold (0.95).

Record answers as ADRs under `docs/adr/`.
