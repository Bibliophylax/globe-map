# The startup team: Claude Code agents

Twelve Claude Code subagents for the open, legal library of pre-AI-era scientific and historical sources. One CTO plans and routes; eleven specialists do the work.

## Install
The agents live in `.claude/agents/` at the repo root. Claude Code picks them up automatically when you open the repo; check with `/agents`. The agents create `docs/adr/`, `docs/tickets/` and `docs/legal/` as they work.

## The team
| Agent | Role | Typical asks |
|---|---|---|
| `cto` | CTO and orchestrator | "Plan Phase 1", "Who should build X?", ADRs, final review |
| `librarian` | Library & Information Science | Data model, metadata crosswalks, authority IDs, place/time on records |
| `ip-legal-crypto` | IP law & cryptography | Copyright status rules, licensing gate, takedown policy, hashes and signing |
| `harvesting-engineer` | Ethical web harvesting | New source connector (API, OAI-PMH, IIIF, dumps) |
| `data-engineer` | Data engineering & ETL | Pipelines, dedup, OCR jobs, data-quality tests |
| `search-engineer` | Information retrieval & search | Index, ranking, hybrid search, RAG reader companion, author graph |
| `distributed-systems-engineer` | Distributed systems & networking | Queues, workers, rate limiting at scale, caching, torrents/IPFS dumps |
| `cloud-architect` | Cloud architecture | Hosting choices, Terraform/OpenTofu, environments, cost, backups |
| `security-engineer` | Cybersecurity & OpSec | Threat model, API abuse protection, supply chain, prompt-injection defense |
| `preservation-archivist` | Digital preservation & archival | OCFL, fixity, PREMIS, format migration, WARC |
| `fullstack-developer` | Website/app developer | Globe-map "Library" layer, reader + IIIF viewer, public REST API |
| `growth-seo` | Advertising & SEO | Structured data, sitemaps, Google Scholar, community, grants |

## How to use them
- Ask by name: `Use the librarian agent to draft the data model.`
- Or let Claude pick from the descriptions: `Add OpenAlex as a source.` (routes to harvesting-engineer).
- For big tasks, run the CTO as your main agent: `claude --agent cto`. It writes tickets in `docs/tickets/` and delegates to specialists. (A subagent cannot start other subagents, so when the CTO runs as a subagent it hands back tickets and the main session dispatches them.)

## Hand-off flow
```
                  cto  (plan, tickets, ADRs, final review)
                   |
 Phase 0   librarian <-> ip-legal-crypto      data model + source registry + licensing gate
                   |
 Phase 1   harvesting-engineer -> data-engineer -> search-engineer -> fullstack-developer
               (raw payloads)     (clean records)   (indexes, RAG)     (globe, reader, API)
                                cloud-architect provides environments throughout
                   |
 Phase 2-3 preservation-archivist, distributed-systems-engineer, security-engineer harden and scale
 Phase 4   growth-seo (starts once public record pages exist)
```
Rules every hand-off follows:
1. A ticket names the owner, inputs, expected output and definition of done.
2. No new source is harvested until ip-legal-crypto has signed off its license and terms of service in the source registry.
3. security-engineer reviews any new public endpoint before it ships.
4. Disagreements go to the CTO and end as an ADR in `docs/adr/`.

## Legal-only charter (built into every agent)
Index metadata for anything we can legally describe; host full content only when it is public domain or openly licensed; otherwise link out. No piracy, shadow-library mirroring, DRM/paywall/login/CAPTCHA circumvention, ignoring robots.txt or ToS, or identity masking to evade limits. Agents refuse such asks and propose the legal route (open-access version, partnership, metadata-only record). The legal agent drafts policy but is not a lawyer: get real legal review before launch.

## Tuning
Each file has `model:` (opus for CTO, legal, search, security; sonnet for the rest) and `tools:`. Change these freely; delete `model:` to inherit your session's model.
