---
title: Documentation
last_verified: 2026-12-21
status: verified
---

# Documentation

| Doc | Lives in | Rule |
| --- | --- | --- |
| Plan | `docs/plans/<slug>.md` | One per task: acceptance criteria, a test list and a `## Wiki` section. `status:` is `created`, `implemented`, `superseded` or `rejected`, and a resolved plan is never edited |
| Wiki | `docs/wiki/` | Explains everything the project has, as it is today: each feature, service, integration, build step and piece of setup, and how it works. Starts at `docs/wiki/README.md`. Present tense only |
| Architecture | `docs/architecture/` | Strict and specific: one problem or subsystem per page, its design stated precisely, with Mermaid diagrams. Present tense only |
| ADR | `docs/adr/` | The only place for "why". Never edited once accepted; a new ADR supersedes an old one |

## The wiki is the atlas

Someone new reads the wiki and understands the project: what it does, how each part works, and how to build, run and change it. Every part of the project that a person needs to understand has a page that explains it in prose. A page that is only a list of links isn't doing its job.

`docs/wiki/README.md` is the front page. It introduces the project in a paragraph and links every wiki page, grouped by topic, in a sensible reading order. A page can also be reached through another page (a topic page that links its own sub-pages), but every wiki page must be reachable from the front page.

Where a part has a strict design behind it, the wiki page explains it at a reader's level and links down to the architecture page that states the design. Read together, the wiki and architecture are one continuous story.

## Current state only

Wiki and architecture pages describe what is true now. When something changes, rewrite the page; don't add "previously" or "as of" notes, change logs, or the story of how the project got here. History belongs in ADRs and git. `gourd docs-check` flags history phrasing in these folders. If a line genuinely needs such a word ("tokens are no longer valid after an hour"), add `<!-- gourd:allow-history -->` at the end of that line.

## The plan's Wiki section

Every plan has a `## Wiki` section listing the pages the change touches:

```markdown
## Wiki

- create `docs/wiki/weather.md`: how the app fetches and caches the forecast.
- update `docs/wiki/getting-started.md`: the build now needs the PlatformIO CLI.
- remove `docs/wiki/legacy-import.md`: the importer is gone.
- keep `docs/wiki/mqtt.md`: timing fix only; the reconnect behaviour the page describes is unchanged.
```

A change that no page describes, such as most bug fixes, says why instead: `- none: fixes an off-by-one in the date picker; no page describes it.`

When the branch changes code, `gourd docs-check` holds it to the section, both ways. Every `create`, `update` and `remove` must have happened, and every wiki or architecture page the branch adds, changes or deletes must be listed. `create` and `remove` may name a folder (`create docs/wiki/billing/`) when a whole set of pages arrives or goes. `keep` and `none` need a reason.

## Coverage

A wiki or architecture page names the code it explains in its frontmatter:

```yaml
---
covers:
  - src/weather/**
  - platformio.ini
---
```

When a branch changes code a page covers, `gourd docs-check` fails unless the page changes too, or the plan lists it as `keep` with the reason it is still true. This catches the page nobody remembered. Write each `keep` as a real statement about the page, not a formality.

Patterns are repo-relative: `*` stays within one folder, `**` crosses folders, `?` is one character, and a plain path is that file or that folder. They match the files git sees (tracked, or new and not ignored), so build output never counts.

Choosing what to cover:

- Cover a feature's folder or a service's files: `src/weather/**`.
- Don't cover the whole tree (`src/**`): every change would trip the page.
- Don't cover a single function's file when the feature spans more: the rest would change unnoticed.
- `getting-started.md` covers the build files (`package.json`, `platformio.ini`, `Makefile`).
- A page about a concept with no code of its own has no `covers`.

A pattern that matches no file fails, on any page, so coverage can't go stale after a rename.

## Diagrams

Use Mermaid in fenced blocks (```` ```mermaid ````). Keep one idea per diagram and under about 15 nodes. `gourd docs-check` rejects blocks that don't start with a diagram type.

## Links

Relative links between pages must point at files that exist. `gourd docs-check` checks the pages a branch changes; `gourd docs-audit` checks them all.

## Audit

`gourd docs-audit` checks the whole wiki and architecture, touched or not: history phrasing, Mermaid, broken links, pages the front page can't reach, `covers` patterns that match nothing, and a missing front page. It also lists code that no page covers, grouped by folder; that list is for reading and doesn't fail the audit. To repair a wiki that has drifted, follow the audit procedure in the gourd-docs skill.

Writing rules for every page: `.gourd/guides/writing.md`. Every wiki and architecture page you write or change goes through the humanizer skill (`.agents/skills/humanizer/SKILL.md`) before you hand it back.
