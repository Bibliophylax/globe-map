# ADR 0003: Aggregator model, no shadow libraries

- Status: accepted (founder decision); user uploads pending founder confirmation
- Date: 2026-12-16

## Decision
1. **Aggregator first.** We store and index metadata and link out to the holder. Full content is shown beside the record only when the work is public domain or openly licensed.
2. **Public domain shown only when PD in both the EU and the US.** A work PD in one region only stays metadata + link-out (answers open question 3; avoids geo-blocking). Prefer embedding the holder's own viewer (IIIF manifest, Gallica, Internet Archive) over copying files.
3. **User uploads (pending confirmation, recommended):** an upload of a non-PD work stays private to the uploader. It is never shared with other users, never publicly indexed, never used for RAG for anyone else. Sharing uploads would make us a content-sharing service under EU DSM Directive Art. 17, with licensing and filtering duties.
4. **Excluded sources.** Shadow libraries and piracy link sites (e.g. Anna's Archive, Library Genesis, Sci-Hub, Z-Library, piracy subreddits/link lists) are never sources, not even as links. Linking knowingly to infringing copies is itself infringement in the EU (CJEU C-160/15 GS Media, C-610/15 Stichting Brein v Ziggo / The Pirate Bay) and risks contributory liability in the US. The registry rejects them; see [registry/README.md](../../registry/README.md).

## Legal alternatives to evaluate (candidates, not yet in sources.yaml)
| Source | What it gives |
|---|---|
| Unpaywall | Legal open-access copy locations for DOIs |
| CORE | Aggregated full text from institutional repositories |
| Open Library | Book metadata, PD scans, borrowable editions (link out) |
| WorldCat | Library holdings ("find in a library near you"); check API terms |
| Publisher pages | DOI resolution and official landing pages |

## Consequences
- The rights engine needs both `us` and `eu` PD verdicts per item; `host_allowed` is true only when both are PD (or an open licence applies).
- Candidates above go through the normal registry + legal review (backlog ticket 2).
