---
title: Writing
last_verified: 2026-11-28
status: verified
---

# Writing

Applies to every human-facing text: wiki and architecture pages, READMEs, plans, ADRs, PR descriptions, release notes and marketing copy.

## The humanizer skill

The rules for prose that reads like a person wrote it live in one place: the **humanizer** skill at `.gourd/skills/humanizer/SKILL.md`, fetched from [blader/humanizer](https://github.com/blader/humanizer) (MIT) when the project was set up. It lists the patterns that make text sound machine-written, strongest first, and how to rewrite them without changing what the text says.

It's required: wiki and architecture pages are not done until they've been through it. The commit it's pinned at is in `.gourd/manifest.yaml` under `skills`. `.gourd/bin/gourd skills` shows whether upstream has changed, and `.gourd/bin/gourd skills update humanizer` pulls the latest version for you to review and commit.

| Text | Humanizer |
| --- | --- |
| Wiki and architecture pages, READMEs | Always, before handing back (gourd-docs) |
| Marketing briefs, posts, store listings | Always (gourd-campaign) |
| Release notes | Always (gourd-release) |
| ADRs, plans, PR descriptions | When they'll be read outside the team, or when they read stiffly |
| Code comments, commit messages | No; keep them short and literal |

After humanizing, check that every fact, command, path, number and name survived. Humanizer changes how a page reads, never what it says.

## House rules

These sit alongside humanizer and are specific to this project's docs:

- Lead with what the reader needs. The first sentence of a page says what it's for.
- Wiki and architecture pages are in the present tense. Reasons and history go in ADRs.
- Headings are labels, in sentence case.
- Use a list when items are parallel and scannable; otherwise write a paragraph. Use a table to compare things across the same attributes.
- Code, commands, paths and identifiers go in backticks, exactly as typed.
- Diagrams are Mermaid, one idea per diagram.
