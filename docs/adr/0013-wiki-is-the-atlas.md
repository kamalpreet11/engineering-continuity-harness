---
status: accepted
date: 2026-12-21
---

# 0013. The wiki is the project's atlas, held to the plan and to the code it covers

## Context

In a project that runs gourd, the wiki fell so far behind the code that it stopped making sense. The docs gate didn't catch it, for three reasons:

- Any change under `docs/wiki`, `docs/architecture` or `docs/adr` satisfied it, so an ADR alone kept `verify` green while the wiki went stale.
- The plan's "Docs affected" list was free text, and nothing compared it with what the branch changed.
- Nothing noticed a page that the plan should have named and didn't. That is how a wiki usually drifts: the agent changes how something works and doesn't think of the page that explains it.

Gourd also described the wiki as a set of how-to pages, which is narrower than what a project needs.

## Decision

- The wiki explains everything the project has, as it is today, starting at `docs/wiki/README.md`. Architecture pages each state one design precisely, and the wiki links down to them. Neither holds history.
- Every plan has a `## Wiki` section that lists the pages its change creates, updates, removes or keeps, or says `none` with a reason. When a branch changes code, `gourd docs-check` holds it to the section both ways: every entry happened, and every page the branch changed is listed. This applies to the branch's own plan whether it is `created` or `implemented`. The `docs:` frontmatter key is retired.
- Wiki and architecture pages list the code they explain under `covers:`. When covered code changes, the page must change too, or the plan must list it as `keep` with the reason it is still true. A pattern that matches no file git sees fails on any page.
- On the pages a branch changes, relative links must resolve, and a new wiki page must be reachable from the front page.
- `gourd docs-audit` checks the whole wiki and architecture, and the audit procedure in `gourd-docs` turns what it finds into a plan. The audit lives in `gourd-docs` rather than a new skill, so `.gourd/skills/` keeps the process skills of ADR 0008.

This changes the "docs changed with code" gate of ADR 0008. The rest of 0008 stands.

## Consequences

- An agent that changes covered code has to update the page or say in one line why it is still true. That is a little friction on small fixes, and it is the point of the check.
- Projects that upgrade need a `## Wiki` section in the plans of live work. Resolved plans are left as they are.
- A page without `covers` isn't tripwired, so existing wikis can take on coverage one page at a time. The audit proposes it.
- Gates can't check that a page is true. The plan review, the agent's own work and the audit cover that.
