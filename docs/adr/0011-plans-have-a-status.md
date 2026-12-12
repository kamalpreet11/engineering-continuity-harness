---
status: superseded by 0012
date: 2026-12-11
---

# 0011. Plans have a status, and implemented means every criterion is ticked

## Context

A plan had to exist and nothing more. It carried no status, so nobody could tell a live plan from finished, replaced or dropped work. Its acceptance criteria were checkboxes nothing read: "the criteria are met" was an instruction in `gourd-task`, and an agent could hand over work with every box still empty. continuity-harness, which Bittergourd replaced, had a lifecycle (`state:` created, implemented, abandoned, superseded, with resolved plans locked), and the v0.2 rewrite left it out.

## Decision

Every plan carries `status:` in its frontmatter, one of `created`, `implemented`, `superseded` or `rejected`. The template starts at `created`.

- `implemented` needs at least one checkbox under `## Acceptance criteria` and none unticked.
- `superseded` needs `superseded_by` naming another plan that exists.
- `rejected` needs a `rejected_reason`.

`gourd verify` checks the status of every plan the branch touches and of the branch's own plan, and fails code changes on a branch whose plan is `superseded` or `rejected`. `gourd verify --land` also fails while the branch's plan is still `created`. CI and `gourd-land` run it; the pre-push hook runs plain `verify`, so work in progress still pushes.

A resolved plan is locked. The agent guard refuses edits to a plan whose status on disk is resolved, and `verify` fails a branch that changes or deletes a plan resolved on its base. New work gets a new plan.

Ticked boxes are the measure of "met". gourd doesn't link each criterion to a named test: the tests gate and the full test run in `verify` stay as they are.

## Consequences

- Every plan in `docs/plans/` says whether its work is live, done, replaced or dropped.
- A pull request goes green only when its plan is resolved, and an `implemented` plan can't have an open criterion.
- Ticking a box is still the agent's claim. The passing tests and the review back it up; gourd doesn't prove it.
- Only plans a branch touches are checked, so an upgraded project isn't failed for old plans without a status. Plans moved during adoption count as touched, so `gourd-adopt` gives each one a status.
- The agent guard only runs in agents that load it. The `verify` lock covers people and other tools, but only once the plan is resolved on the base.
