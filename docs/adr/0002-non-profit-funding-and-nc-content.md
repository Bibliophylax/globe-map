# ADR 0002: Non-profit operation; subscriptions sell tools, never NC content

- Status: accepted (founder decision)
- Date: 2026-12-16

## Context
Whether NC-licensed content (CC BY-NC and variants) can ever be hosted depends on whether our operation is commercial (open question 1 in [phase-0.md](../phase-0.md); see [legal/licences.md](../legal/licences.md)).

## Decision
The project is **non-profit**. Funding: donations plus an optional subscription for extra tools, capacity and more sources.

Subscriptions may pay for:
- higher API rate limits, bulk exports, saved searches, RAG reader-companion usage and other tools;
- sources and features whose licences allow commercial use (PD, CC0, CC BY, CC BY-SA).

Subscriptions must never be the price of access to NC-licensed content, and NC content is never placed behind a paywall. NC/ND items stay **metadata + link-out** in v1, as in the licence matrix. Hosting NC content openly to everyone is a later decision that needs counsel's review.

## Consequences
- Paid tiers stay compatible with the NC definition ("not primarily intended for commercial advantage") only if NC content stays free and outside them.
- The API must tag each item's licence so paid features can exclude NC items automatically.
- Revisit if ads are ever added.
