---
name: gourd-plan
description: "Use when a task has no plan in docs/plans/ yet. Writes the plan from the template with acceptance criteria, a test list and the wiki pages it touches, before any code."
---

# Write a plan

1. Find the slug: branch `feat/shared-lists` → `docs/plans/shared-lists.md`.
2. Copy `.gourd/templates/plan.md` there and fill every section:
   - **Goal:** one or two sentences in the user's terms.
   - **Acceptance criteria:** observable, testable statements. "A user can share a list by link and the recipient sees it read-only", not "sharing works".
   - **Test list:** for every acceptance criterion, UI or not, the tests that prove it: unit, integration (endpoints, databases, HTTP), migration, and end-to-end flows for user journeys. Name them; they become the first code you write. If the change genuinely has no testable behaviour (build config, a pure rename), set `tests: not-affected` in the frontmatter and a one-sentence `tests_reason`.
   - **Wiki:** the wiki and architecture pages this change touches, one line each: `create`, `update` or `remove` with the page's path and what changes, or `keep` for a page whose code changes but whose text stays true, with the reason. Think about every page a reader would now find wrong or missing: the feature's own page, getting started, the architecture page for the design. A change no page describes, such as most bug fixes, says `- none: <why>` instead. Once code changes, `.gourd/bin/gourd docs-check` names any page whose `covers` matches it; add those too.
   - **Out of scope:** what you are deliberately not doing.
   - **Status:** leave `status: created`. It stays that way while the work is live.
3. Keep it short. A plan is a page, not a design doc. Decisions with lasting consequences go in an ADR (gourd-adr) and the plan links to it.
4. Show the plan to the user and wait for a go-ahead before writing tests, unless they already told you to proceed.

## Status

A plan is always in one of four states, set in its frontmatter:

| Status | When | Also needs |
| --- | --- | --- |
| `created` | The work is live. The only state in which the plan is edited. | |
| `implemented` | Every acceptance criterion is met and its box ticked. | No `- [ ]` left under `## Acceptance criteria` |
| `superseded` | A newer plan replaces this one. | `superseded_by: <slug>` naming a plan that exists |
| `rejected` | The work is dropped. | `rejected_reason:` one sentence on why |

Changing the status away from `created` is the last edit the plan gets. Make it in one edit with everything the new status needs: from then on the agent guard refuses edits to the file, and `gourd verify` fails any branch that changes a plan already resolved on `main`. To change course later, write a new plan.

## Gate

`.gourd/bin/gourd verify` fails when a branch changes code and its plan file is missing, when it changes code without changing tests (unless the plan sets `tests: not-affected` with a reason), when the plan's `## Wiki` section is missing or doesn't match the pages the branch changed or the pages covering its code (gourd-docs), when any plan in `docs/plans/` has no status or an unknown one, and when a plan the branch touches lacks what its status needs. Code changes on a branch whose plan is `superseded` or `rejected` fail too. `gourd verify --land`, which CI and gourd-land run, also fails while the branch's plan is still `created`.
