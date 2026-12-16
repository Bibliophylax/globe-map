# ADR 0003: Aggregator model, no shadow libraries

- Status: accepted (founder decision, incl. no content storage)
- Date: 2026-12-16

## Decision
1. **Metadata only, no content storage.** We store and index metadata and link out to the holder. The platform stores no content files (no scans, PDFs, full text, images) on its servers.
2. **Public domain shown only when PD in both the EU and the US.** A work PD in one region only stays metadata + link-out (answers open question 3; avoids geo-blocking). Such works are shown by embedding the holder's own viewer or IIIF manifest (Gallica, Internet Archive, library IIIF servers), never copied to our storage.
3. **Read and download public items in the site.** For items PD in both EU and US, or under an open licence that allows redistribution, the record page opens an in-site reader immediately (PDF.js for PDF, an EPUB reader, a IIIF viewer for scans) and offers a **Download** button. Both load the file directly from the holder's URL in the user's browser; we never store it.
   - If the holder blocks cross-origin loading (no CORS), fall back to a **stateless streaming relay**: it passes bytes through without storing them, only for items whose rights record allows it, with per-source rate limits from the registry. If the source's terms forbid that, use the holder's own embed or a plain link.
   - Licence nuances win: e.g. arXiv's default licence (non-exclusive licence to distribute, granted to arXiv only) means we stream or link from arXiv, never re-host.
   - Later, optional: a CDN cache of PD files only (ADR needed; it would be storage).
4. **The user stores their own copies.** A book the user brings is opened client-side: kept in the browser (IndexedDB / File System Access API) or the user's own cloud storage, never uploaded to or stored on our servers, never shared or indexed. For the RAG reader companion the client sends only the passages needed for one request; the server keeps no copy (no logging of passage text, no retention). This keeps us out of EU DSM Directive Art. 17 (content-sharing services).
5. **Excluded sources.** Shadow libraries and piracy link sites (e.g. Anna's Archive, Library Genesis, Sci-Hub, Z-Library, piracy subreddits/link lists) are never sources, not even as links. Linking knowingly to infringing copies is itself infringement in the EU (CJEU C-160/15 GS Media, C-610/15 Stichting Brein v Ziggo / The Pirate Bay) and risks contributory liability in the US. The registry rejects them; see [registry/README.md](../../registry/README.md).

## Legal alternatives to evaluate (candidates, not yet in sources.yaml)
| Source | What it gives |
|---|---|
| Unpaywall | Legal open-access copy locations for DOIs |
| CORE | Aggregated full text from institutional repositories |
| Open Library | Book metadata, PD scans, borrowable editions (link out) |
| WorldCat | Library holdings ("find in a library near you"); check API terms |
| Publisher pages | DOI resolution and official landing pages |

## Consequences
- No object storage for content files; object storage holds only raw harvested metadata payloads.
- The reader is a client-side app (PDF.js, EPUB, IIIF) loading from the holder, with a download button; a small relay service may be needed for sources without CORS.
- Each Item needs a direct file URL, format and `download_allowed` flag from the rights engine.
- The rights engine needs both `us` and `eu` PD verdicts per item; `host_allowed` is true only when both are PD (or an open licence applies).
- Candidates above go through the normal registry + legal review (backlog ticket 2).
