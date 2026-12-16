# ADR 0003: Aggregator model, no shadow libraries

- Status: accepted (founder decision, incl. no content storage)
- Date: 2026-12-16

## Decision
1. **Metadata only, no content storage.** We store and index metadata and link out to the holder. The platform stores no content files (no scans, PDFs, full text, images) on its servers.
2. **Public domain shown only when PD in both the EU and the US.** A work PD in one region only stays metadata + link-out (answers open question 3; avoids geo-blocking). Such works are shown by embedding the holder's own viewer or IIIF manifest (Gallica, Internet Archive, library IIIF servers), never copied to our storage.
3. **Read and download public items in the site, with no relay and no file servers.** For items PD in both EU and US, or under an open licence that allows redistribution, the record page offers:
   - **Read:** opens the holder's file URL inside the page using the browser's own PDF viewer (iframe/embed), like clicking a PDF link in Google. Works when the holder's file is https, served `inline`, and frameable. On mobile it opens in a new tab. Where the holder allows CORS, the file can instead load straight into our PDF.js / EPUB / IIIF viewers.
   - **Download:** a plain link to the holder's file. The file goes from the holder to the user's computer; it never passes through us.
   - **Open a downloaded file:** a local reader (PDF, EPUB; IIIF for manuscripts) that opens a file from the user's own disk in the browser. This covers EPUBs and any holder that is not frameable.
   - **Open at the library:** link-out when none of the above works.
   Which buttons appear is decided per source by the registry's `file_delivery` fields (https, cors, frameable, inline vs attachment), kept current by a weekly automated check. No streaming relay, no proxy, no CDN cache.
   - Licence nuances win: e.g. arXiv's default licence (granted to arXiv only) means we link or frame arXiv's own URL, never re-host.
   - Firecrawl is not used per click; it stays a back-office tool for metadata and terms research.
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
- The reader is fully client-side (native PDF viewer in an iframe, PDF.js/EPUB/IIIF for CORS-enabled holders and for local files). No server component touches content.
- Each Item needs a direct file URL, format and `download_allowed` flag from the rights engine.
- The rights engine needs both `us` and `eu` PD verdicts per item; `host_allowed` is true only when both are PD (or an open licence applies).
- Candidates above go through the normal registry + legal review (backlog ticket 2).
