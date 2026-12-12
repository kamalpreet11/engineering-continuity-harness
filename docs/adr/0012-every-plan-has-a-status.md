---
status: accepted
date: 2026-12-11
supersedes: 0011
---

# 0012. Every plan has a status, and implemented means every criterion is ticked

## Context

ADR 0011 gave plans a status and made `implemented` depend on ticked acceptance criteria. It checked only the plans a branch touched, so that an upgraded project wouldn't fail for its old plans. In practice that let a project run with no statuses at all: in lofi-weather none of the six plans had one, and `gourd plan-check` passed on a branch that hadn't changed them.

## Decision

Every plan carries `status:` in its frontmatter, one of `created`, `implemented`, `superseded` or `rejected`. The template starts at `created`.

`gourd verify` and `gourd plan-check` fail while any plan in `docs/plans/` has no status or an unknown one, whether or not the branch touched it.

The plans a branch touches, and the branch's own plan, must also have what their status needs:

- `implemented` needs at least one checkbox under `## Acceptance criteria` and none unticked.
- `superseded` needs `superseded_by` naming another plan that exists.
- `rejected` needs a `rejected_reason`.

Code changes on a branch whose plan is `superseded` or `rejected` fail. `gourd verify --land` also fails while the branch's plan is still `created`. CI and `gourd-land` run it; the pre-push hook runs plain `verify`, so work in progress still pushes.

A resolved plan is locked. The agent guard refuses edits to a plan whose status on disk is resolved, and `verify` fails a branch that changes or deletes a plan resolved on its base. New work gets a new plan.

Ticked boxes are the measure of "met". gourd doesn't link each criterion to a named test: the tests gate and the full test run in `verify` stay as they are.

## Consequences

- Every plan in `docs/plans/` says whether its work is live, done, replaced or dropped. After an upgrade, `verify` lists every plan that doesn't, and the project gives each one a status before its next push.
- A pull request goes green only when its plan is resolved, and a plan resolved under these rules can't have an open criterion.
- A plan resolved before these rules isn't rechecked against them. It keeps its old shape (an `implemented` plan with no criteria boxes, say) and stays locked.
- Ticking a box is still the agent's claim. The passing tests and the review back it up; gourd doesn't prove it.
- The agent guard only runs in agents that load it. The `verify` lock covers people and other tools, but only once the plan is resolved on the base.
