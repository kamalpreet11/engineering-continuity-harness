---
status: implemented
branch: feat/plan-status
docs: affected
tests: affected
---

# Plans have a status, and implemented means every criterion is met

## Goal

Every plan says where it stands: `created`, `implemented`, `superseded` or `rejected`. gourd enforces it. A plan can't be marked implemented while any acceptance criterion is unticked, a branch can't land while its plan is still `created`, and a resolved plan can't be edited again.

The old continuity-harness had this lifecycle (`state:`, locked once resolved). The v0.2 rewrite dropped it, so today a plan only has to exist.

## Acceptance criteria

- [x] The plan template starts with `status: created`.
- [x] `gourd verify` fails when a plan changed on the branch, or the branch's own plan, has no `status` or one outside the four.
- [x] `status: implemented` fails while any box under `## Acceptance criteria` is unticked, or when the section has no boxes.
- [x] `status: superseded` fails without `superseded_by` naming another plan that exists in the plans folder.
- [x] `status: rejected` fails without a `rejected_reason`.
- [x] A branch that changes code fails when its own plan is `superseded` or `rejected`.
- [x] `gourd verify --land` (and `gourd plan-check --land`) also fails while the branch's plan is `created`; plain `verify`, which the pre-push hook runs, doesn't, so work in progress still pushes.
- [x] The generated CI workflow runs `gourd verify --land`, so a pull request can't go green until its plan is resolved.
- [x] A plan that is resolved on the base branch and changed on this branch fails `verify` (locked).
- [x] The agent guard denies edits to a plan whose status on disk is `implemented`, `superseded` or `rejected`, on any branch.
- [x] `gourd-plan`, `gourd-task`, `gourd-land`, `gourd-adopt`, the docs guide and the plans README describe the statuses and when to set them.
- [x] This repo's own plans each have a status.

## Test list

All in `test/simulate.mjs`, written before the code:

- Scenario `plan status: lifecycle, criteria, land and lock` covers the template, missing and unknown status, implemented with unticked and missing boxes, superseded and rejected requirements, code on a rejected plan, `--land` with `created` and `implemented`, the lock against the base, and the guard on a resolved plan.
- The `fresh clone and CI` scenario checks that the workflow runs `verify --land`, and its plan becomes `implemented` so CI passes.
- The existing `agent loop` and `adopt` scenarios get statuses in their plans and keep passing.

## Docs affected

- `docs/architecture/overview.md`: the Gates row covers plan status and the guard's lock.
- `docs/adr/0011-plans-have-a-status.md`: the decision and why implemented hangs on ticked criteria.
- `docs/bittergourd-build-spec.md` and `README.md`: the plan gate and the land check.

## Out of scope

- Linking each criterion to a named test. The tests gate and the full test run in `verify` stay as they are.
- Dates on status changes.
- Checking plans that no branch touches: an upgraded project isn't failed for its old plans.
