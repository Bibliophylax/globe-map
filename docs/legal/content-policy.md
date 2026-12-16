# Content policy (legal-only charter)

> Not legal advice. Draft by the ip-legal-crypto agent; get qualified counsel (US + EU/UK at minimum) to review before public launch.

Status: draft v0.1 (Phase 0, 2026-12-16). Owner: ip-legal-crypto. Related: [licences.md](licences.md), [takedown.md](takedown.md), [harvesting-rules.md](harvesting-rules.md).

> **Founder decision ([ADR 0003](../adr/0003-aggregator-model.md)):** we store no content files. "Host" below means *display by embedding the holder's viewer/IIIF*, only for works PD in both EU and US or openly licensed. User-supplied copies stay on the user's device.

## 1. The three tiers

| Tier | What | Condition |
|---|---|---|
| **Index** | Bibliographic metadata (title, creator, dates, identifiers, subjects, place/time, links) | Any work we can lawfully describe, from sources whose licence/ToS allows it (see licences.md section 3). Facts are not copyrightable; avoid copying expressive metadata such as abstracts or long descriptions unless licensed. |
| **Host** | Full text, images, scans, OCR, audio | Only if the record's status is public domain (PD) in the relevant jurisdictions **or** under an open licence that permits redistribution (CC0, PDM, CC BY, CC BY-SA, OGL, etc.). |
| **Link out** | Everything else | Metadata record + link to the rightsholder, publisher, library or open-access repository copy. |

**Default rule: uncertain = metadata only.** A human or rule may only upgrade a record to "host" with recorded evidence (section 5).

Never: shadow-library mirroring, DRM/paywall/login/CAPTCHA/geo-block circumvention, hosting "leaked" or user-uploaded copyrighted files without permission.

## 2. Public-domain rules by jurisdiction

We serve worldwide, so a work is hosted openly only if it is PD in **the US and the EU/UK**, unless we geo-restrict (not planned for v1). Where US and EU status diverge, store both and treat as metadata-only (or host only with geo-scoping after counsel review).

### 2.1 United States (17 U.S.C. ch. 3)
- **Published > 95 years ago: PD.** As of 2026 works published in 1930 or earlier are PD; on **1 January 2027** works published in 1931 join them, and the cut-off rolls forward every 1 January (17 U.S.C. 304(b); [Duke CSPD, Public Domain Day 2026](https://web.law.duke.edu/cspd/publicdomainday/2026/); [Public Domain Review 2027](https://publicdomainreview.org/features/entering-the-public-domain/2027/)). Implement as `pub_year <= current_year - 96`. Sound recordings follow separate Music Modernization Act rules (17 U.S.C. 1401); treat as metadata-only.
- **Published 1931–1963:** protected 95 years only if published with notice **and** renewed in the 28th year. Many books were never renewed and are PD, but this must be shown by a search of renewal records ([Catalog of Copyright Entries / renewal records](https://onlinebooks.library.upenn.edu/cce/), [NYPL CCE search](https://cce-search.nypl.org/about), Stanford Copyright Renewal Database, HathiTrust Copyright Review determinations). Store the search as evidence.
- **Published 1964–1977:** renewal automatic (Copyright Renewal Act 1992) -> protected 95 years from publication.
- **Published 1931–1977 without notice; 1978–1 Mar 1989 without notice and not registered within 5 years:** generally PD, **but** foreign works may have been restored by the URAA (17 U.S.C. 104A). Foreign works: do not rely on notice/renewal failure without counsel.
- **1978 onward:** life + 70; anonymous, pseudonymous and works made for hire 95 years from publication or 120 from creation, whichever first (17 U.S.C. 302).
- **Unpublished works:** life + 70 (authors who died 1955 or earlier are PD in 2026; died 1956 on 1 Jan 2027); unknown author / corporate: 120 years from creation (17 U.S.C. 302-303). Unpublished works published 1978–2002 are protected at least until end of 2047 (17 U.S.C. 303(a)).
- **US federal government works:** no US copyright (17 U.S.C. 105) but may be protected abroad; state/local edicts of government are not copyrightable (Georgia v. Public.Resource.Org, 590 U.S. 255 (2020)). Third-party material inside government publications keeps its own status.
- Reference chart: [Cornell, Copyright Term and the Public Domain](https://guides.library.cornell.edu/copyright/publicdomain); [Copyright Office Circular 15A](https://www.copyright.gov/circs/circ15a.pdf).

### 2.2 European Union
- **Life + 70** from 1 January after the author's death; joint works from death of the last surviving co-author ([Directive 2006/116/EC, Art. 1](https://eur-lex.europa.eu/eli/dir/2006/116/oj)). In 2026: authors who died 1955 or earlier.
- **Anonymous/pseudonymous:** 70 years after lawfully made available; if never made available within 70 years of creation, protection ends (Art. 1(3)-(6)).
- **Editio princeps:** first lawful publication of a previously unpublished PD work gives the publisher **25 years** of protection (Art. 4). **Critical and scientific editions** of PD works may be protected up to 30 years (Art. 5); e.g. Germany 25 years ([§ 70 UrhG](https://www.gesetze-im-internet.de/urhg/__70.html)). Relevant to edited manuscripts and transliterations.
- **Rule of the shorter term** applies to non-EU works (Art. 7) — EU status can be shorter than US status.
- **Database right:** a sui generis right for 15 years protects substantial investment in databases; extraction/re-use of a substantial part needs permission ([Directive 96/9/EC, Art. 7, 10](https://eur-lex.europa.eu/eli/dir/1996/9/oj)). Bulk harvesting of EU databases requires a licence or a source ToS that allows it.
- **Art. 14 DSM Directive:** once a work of visual art is PD, material resulting from its reproduction is not protected by copyright or related rights unless itself original ([Directive (EU) 2019/790, Art. 14](https://eur-lex.europa.eu/eli/dir/2019/790/oj)). Scope "visual art" vs 3D objects and text documents is debated; treat non-2D cases as uncertain.

### 2.3 United Kingdom
- Life + 70 ([CDPA 1988 s.12](https://www.legislation.gov.uk/ukpga/1988/48/section/12)); unknown authorship 70 years from making or from being made available (s.12(3)).
- **"2039 rule":** certain literary, dramatic and musical works unpublished at the author's death and still unpublished on 1 Aug 1989 are protected until end 2039 regardless of age (CDPA Sch. 1 para 12). Archival manuscripts are therefore often *not* PD in the UK.
- **Crown copyright:** 125 years from creation, or 50 years from commercial publication if published within 75 years (s.163). Most current Crown material is under the OGL (see licences.md).
- Photos of 2D PD works: the UKIPO considers simple reproductions unlikely to be original ([UKIPO Copyright Notice: digital images, photographs and the internet](https://www.gov.uk/government/publications/copyright-notice-digital-images-photographs-and-the-internet/copyright-notice-digital-images-photographs-and-the-internet)); this is guidance, not statute (Art. 14 DSM does not bind the UK).

### 2.4 Photos of PD works and cultural-heritage restrictions
- **US:** slavish photographic copies of 2D PD works lack originality (Bridgeman Art Library v. Corel Corp., 36 F. Supp. 2d 191 (S.D.N.Y. 1999)); persuasive, not binding nationwide. Photos of 3D objects can be original.
- **Germany:** BGH *Museumsfotos* (I ZR 104/17, 20 Dec 2018) protected photos of PD paintings as *Lichtbilder* (§ 72 UrhG, 50 years). Since 7 June 2021 [§ 68 UrhG](https://www.gesetze-im-internet.de/urhg/__68.html) removes related-rights protection from reproductions of PD *visual* works. Photos of 3D objects remain *Lichtbilder*. Museum house rules/contract terms still bind whoever agreed to them.
- **France:** Art. 14 was not transposed because non-original reproductions were considered unprotected already ([COMMUNIA DSM tracker, France](https://eurovision.communia-association.org/detail/france/)). Separate restriction: commercial use of images of buildings of the national estates (*domaines nationaux*, e.g. Chambord) needs authorisation (Code du patrimoine L.621-42, upheld by [Conseil constitutionnel 2017-687 QPC, 2 Feb 2018](https://www.dalloz-actualite.fr/document/cons-const-2-fevr-2018-n-2017-687-qpc); [Ministry of Culture, domaines nationaux](https://www.culture.gouv.fr/thematiques/monuments-sites/monuments-historiques-sites-patrimoniaux/les-monuments-historiques/les-domaines-nationaux)).
- **Italy:** reproductions of cultural property held by the State are regulated by the Cultural Heritage Code (D.Lgs. 42/2004, Arts. 107-108) independently of copyright; Italy's Art. 14 implementation preserves these rules. Fees per Ministerial Decree 161/2023 as replaced by **DM 108 of 21 March 2024**, which made open-access and non-profit research/scholarly uses free ([Finestre sull'Arte summary](https://finestresullarte.info/en/news/reproductions-of-cultural-property-discipline-finally-changes-increased-gratuities)). Courts have enforced image rights over PD works (Michelangelo's *David*, Trib. Firenze 2022; Leonardo's *Vitruvian Man*, Trib. Venezia 2022). **Policy:** host Italian state-collection images only when the institution releases them under an open licence/PDM; otherwise link to its viewer.
- **Other EU states** may have similar heritage-code rules (e.g. Greece). Record the holding institution's stated terms as evidence.

### 2.5 Japan, Canada, Australia (brief)
- **Japan:** life + 70 since 30 Dec 2018 (TPP11), not retroactive: authors who died 1967 or earlier are PD; others life + 70 ([Agency for Cultural Affairs](https://www.bunka.go.jp/seisaku/chosakuken/hokaisei/kantaiheiyo_hokaisei/index.html)). Wartime extensions apply to certain Allied-nation works.
- **Canada:** life + 70 since 30 Dec 2022, not retroactive: authors who died 1971 or earlier are PD (Copyright Act s.6 as amended by Budget Implementation Act 2022 No. 1; [Canada Gazette SI/2022-58](https://gazette.gc.ca/rp-pr/p2/2022/2022-12-07/html/si-tr58-eng.html); [U. Alberta summary](https://www.ualberta.ca/en/copyright/about-the-copyright-office/news/2023/extension-to-copyright-term.html)).
- **Australia:** life + 70 since 1 Jan 2005; authors who died before 1955 PD. Since 1 Jan 2019 unpublished works have fixed terms (generally life + 70 or 70 years from creation if author unknown) ([Copyright Act 1968 s.33](https://www.legislation.gov.au/C1968A00063/latest/text)).

### 2.6 Ancient artefacts (cuneiform tablets, papyri, inscriptions)
The **object and its ancient text are PD** (never protected or long expired). Layers made later may carry rights and are assessed separately:

| Layer | Typical status | Default |
|---|---|---|
| Object-level metadata (museum no., provenance, find-spot, period) | Facts | Index |
| Photograph / 3D scan of the object | Possibly protected (3D = creative choices; DE § 72 Lichtbild; IT heritage code) | Host only if institution licence is open (e.g. CC0/CC BY) |
| Hand copy (line drawing) | Likely original work of the copyist | Host only if licensed |
| Transliteration / normalisation | Possibly protected as scientific edition (EU Art. 5, DE § 70) or as original work | Host only if licensed (many corpora use CC BY / CC BY-SA, check each) |
| Translation | Original work of the translator, life + 70 | Host only if PD or licensed |
| Commentary | Original | Host only if licensed |

## 3. Decision table

| Content status | Action |
|---|---|
| PD in US **and** EU/UK, evidence recorded, no heritage-code restriction | **Host** |
| CC0 / PDM / CC BY / CC BY-SA / OGL / Etalab / other approved open licence | **Host** (+ attribution, share-alike carried over) |
| Faithful reproduction of 2D PD visual art (US, EU Art. 14 states, UK guidance) | **Host**; record basis `art14_reproduction` |
| PD text but only available inside a protected edition (editio princeps, critical edition, modern typesetting with apparatus) | **Host derivative**: our own OCR/transcription of the PD text only, without apparatus; otherwise metadata-only |
| CC BY-NC / NC-SA | **Metadata-only** in v1 (see licences.md; may move to "host, non-API" after counsel) |
| CC BY-ND / NC-ND | **Host verbatim** only after counsel review; no shared derivatives; default metadata-only |
| PD in US only, or EU only | **Metadata-only** (store both statuses) |
| Orphan work / unknown author / unknown date | **Metadata-only** (EU Orphan Works Directive 2012/25/EU is limited to listed institutions) |
| In copyright, no licence; open-access copy exists elsewhere | **Metadata + link** to the OA copy (repository, publisher) |
| In copyright, no licence | **Metadata + link** to rightsholder |
| Infringing source, shadow library, leaked, DRM-stripped | **Exclude** entirely (not even a link) |
| Personal data of living persons beyond bibliographic need, or sensitive data | **Exclude / redact** (takedown.md section 5) |

## 4. Status engine rules
1. Compute status per jurisdiction (US, EU, UK, plus source jurisdiction) from death year, publication year, authorship type, and government status.
2. Missing death year for a personal author: assume death at `birth_year + 110` (so life + 70 PD only after `birth_year + 180`); no birth year either -> life + 70 status is `undetermined`. The US publication-date rule can still apply.
3. Any rule hit that depends on unverified data -> `status=undetermined`, metadata-only.
4. Rules are versioned; each record stores the rule version used. Re-run on 1 January each year.

## 5. Per-record rights fields (required)

| Field | Content |
|---|---|
| `rights_statement` | URI from [rightsstatements.org](https://rightsstatements.org/page/1.0/) (e.g. `http://rightsstatements.org/vocab/NoC-US/1.0/`, `.../InC/1.0/`, `.../UND/1.0/`) or a CC/PDM URI (e.g. `https://creativecommons.org/publicdomain/zero/1.0/`) |
| `rights_basis` | enum: `pd_term_expired`, `pd_no_renewal`, `pd_no_notice`, `pd_government_work`, `art14_reproduction`, `open_licence`, `licensed_by_agreement`, `in_copyright`, `undetermined` |
| `rights_jurisdiction` | ISO 3166 code(s) the determination covers, e.g. `US`, `EU`, `GB`; one row per jurisdiction |
| `determined_by` | `rule:<engine-version>` or `human:<reviewer-id>` or `source:<source-id>` (asserted upstream) |
| `determined_at` | ISO 8601 timestamp |
| `evidence_url` | URL(s) to renewal search, licence page, institution terms, death-date authority (VIAF/Wikidata) |
| `hosting_decision` | `host`, `host_derivative`, `metadata_only`, `exclude` |
| `attribution_text` | Required credit line (TASL: title, author, source, licence) |
| `rights_holder` | Optional; name/URI if known |

Upstream statements are evidence, not proof: if a source labels something PD/CC0 that our rules contradict, fall back to metadata-only and flag for review.
