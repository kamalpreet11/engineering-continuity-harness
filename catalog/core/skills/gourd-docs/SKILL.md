---
name: gourd-docs
description: "Use after changing code, before handing work back, and whenever writing or editing a wiki or architecture page. Updates docs/wiki and docs/architecture to describe the system as it is now, then runs the humanizer skill so people can read them."
---

# Keep the docs current

The docs describe the system as it is now, for people. Rules: `.gourd/guides/docs.md` and `.gourd/guides/writing.md`.

1. List what changed for a reader: new behaviour, new config, new commands, new components or data flows.
2. **Architecture** (`docs/architecture/`): update the pages and diagrams so they match the code. Use Mermaid, and keep diagrams small enough to read.
3. **Wiki** (`docs/wiki/`): update how-to pages people use (getting started, running tests, and anything a new task needs explained). Add a page from `.gourd/templates/wiki-page.md` if a new task needs explaining.
4. **Present tense only** in wiki and architecture. No "previously", "we used to", "was changed to". If the reason for a change matters, it goes in an ADR (gourd-adr) and the page links to it.
5. Rewrite rather than append. A page that grows a "Notes" or "Changes" section at the bottom is drifting.
6. **Humanize.** Run the **humanizer** skill (`.agents/skills/humanizer/SKILL.md`) over every wiki and architecture page you wrote or changed, and over any README you touched. Give it the prose, not the code blocks, tables of commands or Mermaid. Then check the result against the code: every fact, command, path, number and name must survive unchanged. Humanizer changes how a page reads, never what it says.
7. Run `.gourd/bin/gourd docs-check`.

## Gate

`gourd docs-check` (part of `gourd verify`) fails when code changed but nothing under `docs/wiki`, `docs/architecture` or `docs/adr` did, unless the plan says `docs: not-affected`. It also fails on history phrasing in current-state docs and on malformed Mermaid blocks.
