# Where Firecrawl fits

Firecrawl is a tool for reading the web, not a harvester. It sits behind the source-order rule: dump, then API/protocol, then sitemap/feed, then HTML.

## Use it for
- **Discovery and research**: finding a source's API docs, ToS, licence pages, data-dump announcements and contacts, so registry entries carry doc URLs.
- **One-off extraction from small sites** that have no API or dump AND whose ToS and robots.txt allow automated access (`firecrawl_ok: true` in the registry, after ip-legal-crypto sign-off). Keep it small, polite, and store raw pages with provenance.
- **Change monitoring of source documentation**: watch API docs, ToS and rate-limit pages for changes, then open a registry review ticket.

## Do not use it for
- Bulk harvesting of sites that offer an API, OAI-PMH, IIIF or a dump. Use the connector instead.
- Bypassing robots.txt, blocks, rate limits, logins, paywalls or CAPTCHAs, or hiding identity.
- Any source whose registry entry is not `legal_status: approved`.

In the 2026-12-16 registry review no source qualifies: all have an API or dump, or forbid automated access (see `firecrawl_reason`).

## Tooling note
ALEX has the Firecrawl MCP and Playwright locally. Firecrawl works for doc/ToS research; Playwright is for testing our own pages and viewers, not for getting around a site's access controls. Observed in this review: some fetchers refuse hosts via robots rules (for example BHL doc paths) or bot protection (digitale-sammlungen.de). Treat that as a signal to ask for a data agreement.
