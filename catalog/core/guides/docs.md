---
title: Documentation
last_verified: 2026-11-28
status: verified
---

# Documentation

| Doc | Lives in | Rule |
| --- | --- | --- |
| Plan | `docs/plans/<slug>.md` | One per task: acceptance criteria, test list, analytics events |
| Wiki | `docs/wiki/` | For people: getting started, environments, running tests, release. Present tense only |
| Architecture | `docs/architecture/` | The current system design, with Mermaid diagrams. Present tense only |
| ADR | `docs/adr/` | The only place for "why". Never edited once accepted; a new ADR supersedes an old one |
| Tracking plan | `docs/analytics/events.yaml` | Every analytics event (gourd-analytics) |

## Current state only

Wiki and architecture pages describe what is true now. When something changes, rewrite the page; don't add "previously" or "as of" notes. History belongs in ADRs and git. `gourd docs-check` flags history phrasing in these folders. If a line genuinely needs such a word ("tokens are no longer valid after an hour"), add `<!-- gourd:allow-history -->` at the end of that line.

## Diagrams

Use Mermaid in fenced blocks (```` ```mermaid ````). Keep one idea per diagram and under about 15 nodes. `gourd docs-check` rejects blocks that don't start with a diagram type.

## Freshness

`gourd docs-check` fails a change that touches module code without touching `docs/wiki`, `docs/architecture` or `docs/adr`, unless the plan's frontmatter says `docs: not-affected`.

Writing rules for every page: `.gourd/guides/writing.md`. Every wiki and architecture page you write or change goes through the humanizer skill (`.gourd/skills/humanizer/SKILL.md`) before you hand it back.
