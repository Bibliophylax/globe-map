# Licences: what we can do with each

> Not legal advice. Draft by the ip-legal-crypto agent; get qualified counsel to review before public launch.

Status: draft v0.1 (2026-12-16). Companion to [content-policy.md](content-policy.md). The source registry stores one licence URI per source and per record where they differ.

## 1. Our uses, defined
- **Host**: serve the full work on our website/reader.
- **API/dumps**: redistribute the work (or full text) through our public API, bulk dumps, torrents/IPFS. Recipients may be commercial.
- **Derivatives**: OCR text, cleaned/normalised text, translations, summaries, embeddings, search indexes, RAG answers that quote or paraphrase the work.
- **Commercial context**: if the project ever shows ads, sells API tiers, takes sponsored placements, or is run by a for-profit entity, our own use may be "commercial" for NC purposes. Decided: non-profit, subscriptions sell tools/capacity only, never NC content ([ADR 0002](../adr/0002-non-profit-funding-and-nc-content.md)).

## 2. Content licences

| Licence | Host | API / dumps | Derivatives (OCR, embeddings, RAG snippets) | Attribution / conditions |
|---|---|---|---|---|
| [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/legalcode) | Yes | Yes | Yes | None required; we credit anyway (good practice) |
| [Public Domain Mark 1.0](https://creativecommons.org/publicdomain/mark/1.0/) | Yes, if our status engine agrees (PDM is a label, not a licence) | Yes | Yes | None; keep the mark and source |
| [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/legalcode) | Yes | Yes | Yes | TASL credit (title, author, source, licence link), indicate changes, keep notices (s.3(a)) |
| [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/legalcode) | Yes | Yes | Yes, but shared adaptations (cleaned text, translations, possibly generated summaries) must be BY-SA or compatible (s.3(b)) | As BY + ShareAlike. Keep SA material in clearly separable fields so our CC0 metadata is not contaminated |
| [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/legalcode) | Only if our operation is non-commercial (Q1) | **Problem**: downstream API users may be commercial; we must pass the NC term with every item and cannot license it further | Internal search index OK if non-commercial; RAG output from NC text inherits NC | v1 default: **metadata + link only** |
| [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/legalcode) | As BY-NC | As BY-NC | As BY-NC + SA on shared adaptations | v1 default: **metadata + link only** |
| [CC BY-ND 4.0](https://creativecommons.org/licenses/by-nd/4.0/legalcode) | Yes, verbatim | Verbatim only | Format-shifting (e.g. OCR to plain text) is allowed as a technical modification (s.2(a)(4)); **no sharing** of translations, summaries, edited text. Embeddings for internal search are not shared adaptations, but RAG paraphrases/summaries shown to users may be | Host verbatim + exact quotes only; no generated summaries/translations. v1 default: **metadata + link** until counsel review |
| [CC BY-NC-ND 4.0](https://creativecommons.org/licenses/by-nc-nd/4.0/legalcode) | As NC + ND | As NC + ND | As NC + ND | v1 default: **metadata + link only** |
| CC 2.0 / 3.0 ports | Similar but check the version: earlier versions handle database rights and attribution differently ([CC license versions](https://wiki.creativecommons.org/wiki/License_Versions)) | | | Record exact version URI |
| [Open Government Licence v3.0 (UK)](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/) | Yes | Yes | Yes | Attribution statement as specified by the provider; excludes personal data, third-party rights, logos |
| [Licence Ouverte / Etalab 2.0 (FR)](https://www.etalab.gouv.fr/licence-ouverte-open-licence/) | Yes | Yes | Yes | Attribution with source and date of last update; CC BY compatible |
| [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) (databases) | Yes | Yes | Yes | Attribution; **share-alike on derivative databases** we publicly use; keep ODbL data (e.g. OpenStreetMap) in a separate layer, never merged into the CC0 metadata dump |
| [ODC-BY](https://opendatacommons.org/licenses/by/1-0/) / [PDDL](https://opendatacommons.org/licenses/pddl/1-0/) | Yes | Yes | Yes | ODC-BY: attribution. PDDL: none |
| "Free to read", "all rights reserved", custom "educational use only", publisher OA without licence | **No** | No | No | Metadata + link |
| rightsstatements.org `InC-EDU`, `InC-NC`, `NoC-NC`, `NoC-OKLR` | No (without counsel) | No | No | Metadata + link; `NoC-US` = host only if also PD outside US (see content-policy 2) |

### 2.1 NC consequences (API and RAG)
- NC means "not primarily intended for or directed towards commercial advantage or monetary compensation" (CC 4.0 s.1(i)). Hosting NC on a site with ads or paid API tiers is risky.
- Our API terms cannot narrow or relicense NC; any NC item served by API must carry its licence and an NC flag, and must be excluded from CC0 bulk dumps.
- Creative Commons reads NC as covering "all stages" of AI use, including sharing outputs ([CC, Using CC-licensed works for AI training](https://creativecommons.org/using-cc-licensed-works-for-ai-training-2/)). RAG answers built on NC text are therefore NC.

### 2.2 ND consequences
- CC states that following ND strictly "would require that ND-licensed content not be used as training data" (same source). We do not train models; for retrieval we allow **verbatim quotes with attribution** but **no generated paraphrase, summary or translation** of ND works shown to users.

### 2.3 RAG and quoting rules (all in-copyright or licensed text)
1. RAG may only retrieve from hosted content (PD/open). Metadata-only records contribute metadata, not text.
2. Every RAG answer cites the record and shows its licence + attribution line (CC recommends output-level attribution for RAG).
3. Quotes from BY-SA, NC, ND sources are marked with their licence; SA-derived generated text is labelled CC BY-SA.
4. Abstracts are not facts: Crossref notes abstracts are copyrighted by publisher or author ([Crossref licence info](https://crossref.org/documentation/retrieve-metadata/rest-api/rest-api-metadata-license-information)). Do not index abstracts into RAG or redistribute them unless the article licence allows (e.g. CC BY); display a short excerpt with link at most, after counsel review.

### 2.4 Text and data mining (EU)
- EU research organisations/cultural heritage institutions get a TDM exception (DSM Art. 3); everyone else relies on Art. 4, which **rightsholders can opt out of in machine-readable form** ([Directive (EU) 2019/790 Arts. 3-4](https://eur-lex.europa.eu/eli/dir/2019/790/oj)). Embeddings of in-copyright works are out of scope for us anyway (we only embed hosted PD/open content), but harvesters must record TDM opt-outs (see harvesting-rules.md).

## 3. Metadata licences

### 3.1 Our output
- **All metadata we publish (records, API, dumps) is CC0 1.0**, except fields sourced under a share-alike or attribution database licence, which are segregated and labelled.
- We waive rights in our own compilation so others can reuse it freely, and we still give provenance per field (`source_id`, `harvested_at`).

### 3.2 Upstream metadata

| Source | Metadata licence | Notes |
|---|---|---|
| OpenAlex | CC0 ([OpenAlex docs](https://docs.openalex.org/)) | Abstracts appear as inverted index; treat abstract text as publisher/author copyright (see 2.3) |
| Crossref | Facts, "not subject to copyright", free to reuse and redistribute ([Crossref](https://crossref.org/documentation/retrieve-metadata/rest-api/rest-api-metadata-license-information)) | Abstracts excepted; follow API etiquette (harvesting-rules) |
| Europeana | Metadata CC0 under the [Data Exchange Agreement](https://pro.europeana.eu/page/the-data-exchange-agreement) | Each media object carries its own rights statement; **do not assume the image is open** |
| Wikidata | CC0 ([Wikidata licensing](https://www.wikidata.org/wiki/Wikidata:Licensing)) | Wikipedia text is CC BY-SA 4.0: do not copy descriptions from Wikipedia into CC0 fields |
| Library of Congress, other US federal catalogues | US government work, no US copyright | Check for third-party content |
| VIAF / national library authorities | Mostly ODC-BY or CC0, varies per contributor | Record per-source |
| OpenStreetMap / Nominatim (places) | ODbL | Separate layer; attribution "(c) OpenStreetMap contributors" |
| GeoNames | CC BY 4.0 | Attribution |
| Museum/IIIF manifests | Per institution | Manifest `rights` property gives licence for images; metadata may differ |

Each upstream licence is recorded in the source registry (`metadata_licence`, `content_licence_default`, `attribution_text`) and reviewed before first harvest.

## 4. Attribution implementation
- Store `attribution_text` per record; render it on record pages, reader, IIIF viewer, API responses (`attribution` field) and dump README.
- Licence URIs are canonical (https, versioned); never paraphrase a licence.
- Changes we make (OCR, cropping, cleaning) are declared on the record ("OCR text generated by [project]; source scan CC BY 4.0 [institution]").
