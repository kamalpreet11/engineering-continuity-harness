---
status: implemented
branch: fix/every-plan-status
docs: affected
tests: affected
---

# Every plan has a status, not only the ones a branch touches

## Goal

`gourd verify` and `gourd plan-check` fail while any plan in `docs/plans/` has no status or an unknown one, whether or not the branch changed it. In v0.3.0 they checked only the plans a branch touched, so in lofi-weather `plan-check` passed although none of its six plans had a status.

## Acceptance criteria

- [x] On a branch that changes no plan, `plan-check` fails for every plan in the folder with no status, naming each one.
- [x] An unknown status on an untouched plan fails too.
- [x] An untouched plan that is already resolved isn't rechecked for criteria, `superseded_by` or `rejected_reason`, so CoCart's old plans pass as they are.
- [x] Giving the plan a status clears the failure.
- [x] `gourd-plan`, the plans README, the build spec and the ADRs say every plan needs a status.
- [x] Version 0.3.1.

## Test list

- In `test/simulate.mjs`, the `plan status` scenario lands a plan with no status and an old-format `implemented` plan on main, then checks a branch that touches neither: `plan-check` and `verify` fail on the first and say nothing about the second, and pass once the first has a status.

## Docs affected

- `docs/adr/0012-every-plan-has-a-status.md` supersedes ADR 0011.
- `docs/architecture/overview.md`, `docs/bittergourd-build-spec.md`: the plan gate.

## Out of scope

- Fixing old resolved plans that predate the rules. They stay locked as they are.
