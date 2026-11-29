---
status: accepted
date: 2026-11-29
---

# 0006. Tests first for all code, checked by a gate

## Context

The task loop said "tests first", but its only concrete instruction was for UI work (write the Maestro or Playwright flow first). Backend endpoints, use cases, repositories, migrations and bug fixes had no explicit rule, and nothing checked that a code change came with tests.

## Decision

Test-first applies to every code change. `gourd-tdd` names the first test for each kind of change (unit, integration, migration, reproducing test for a bug, characterization tests before a refactor, end-to-end flow plus unit tests for UI), and `gourd-task`, `gourd-plan`, the plan template and the testing guide say the same.

`gourd verify` gains a `tests` gate (`gourd tests-check` alone): if module code changes and no test file does (test sources in any supported stack, or `engineering/e2e/`), it fails, unless the plan sets `tests: not-affected` with a one-sentence `tests_reason`. An exemption without a reason fails.

In CI the checkout is detached, so plan-based exemptions (docs and tests) read the branch from `GOURD_BRANCH` or `GITHUB_HEAD_REF`; the generated workflow sets `GOURD_BRANCH`.

## Consequences

- Non-UI work can't silently skip tests, and every exemption is written down with its reason.
- The gate checks that tests changed, not that they test the right thing or failed first; the skills and review carry that part.
- Test-only changes no longer count as code changes for the docs gate.
