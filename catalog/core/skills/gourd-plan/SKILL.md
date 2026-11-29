---
name: gourd-plan
description: "Use when a task has no plan in docs/plans/ yet. Writes the plan from the template with acceptance criteria, a test list and analytics events, before any code."
---

# Write a plan

1. Find the slug: branch `feat/shared-lists` → `docs/plans/shared-lists.md`.
2. Copy `.gourd/templates/plan.md` there and fill every section:
   - **Goal:** one or two sentences in the user's terms.
   - **Acceptance criteria:** observable, testable statements. "A user can share a list by link and the recipient sees it read-only", not "sharing works".
   - **Test list:** for every acceptance criterion, UI or not, the tests that prove it: unit, integration (endpoints, databases, HTTP), migration, and end-to-end flows for UI. Name them; they become the first code you write. If the change genuinely has no testable behaviour (build config, a pure rename), set `tests: not-affected` in the frontmatter and a one-sentence `tests_reason`.
   - **Analytics events:** events the feature must emit, by name, or "none". New events also go in `docs/analytics/events.yaml` (gourd-analytics). If analytics is off for this project (no kinds in `.gourd/providers/analytics/destinations.yaml`), write "none".
   - **Docs affected:** which wiki and architecture pages change. If none do, set `docs: not-affected` in the frontmatter and say why in one sentence.
   - **Out of scope:** what you are deliberately not doing.
3. Keep it short. A plan is a page, not a design doc. Decisions with lasting consequences go in an ADR (gourd-adr) and the plan links to it.
4. Show the plan to the user and wait for a go-ahead before writing tests, unless they already told you to proceed.

## Gate

`.gourd/bin/gourd verify` fails when a branch changes module code and its plan file is missing, and when it changes code without changing tests (unless the plan sets `tests: not-affected` with a reason).
