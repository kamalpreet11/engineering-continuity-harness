---
title: Testing
last_verified: 2026-11-28
status: draft
---

# Testing

## The layers

| Layer | Lives in | Proves | Speed |
| --- | --- | --- | --- |
| Unit | Next to the code, by the stack's convention (`*.test.ts`, `src/test/`, `Tests/`) | One unit's behaviour, no I/O | Milliseconds |
| Integration | Next to the code | The code with its real database, queue or filesystem | Seconds |
| End-to-end | A folder the project chooses and records in an ADR | A user's journey through the running system | Minutes |

Most tests are unit tests. Every acceptance criterion has at least one test, and every user journey on the critical path has an end-to-end flow.

## Rules

- Tests are written first and seen to fail, for every code change: backend, data, domain, libraries, migrations, bug fixes and UI alike (gourd-tdd). UI work adds an end-to-end flow; it doesn't replace the unit and integration tests.
- `gourd verify` checks it: code that changes without any test changing fails the `tests` gate, unless the plan sets `tests: not-affected` with a `tests_reason`.
- A test name says the behaviour: `rejects_share_link_after_expiry`, not `test2`.
- One reason to fail per test. Arrange, act, assert.
- No sleeps. Wait for a condition.
- No order dependence and no shared mutable state between tests.
- Control time, randomness and IDs through injected clocks and generators.
- Integration tests use the real thing in a container (Postgres in Docker, not an in-memory imitation).
- Flaky tests are bugs. Fix or delete them the same day; don't add retries to hide them.
- Coverage is a signal, not a goal. Don't write tests for coverage numbers.

## Running them

`gourd verify` runs `commands.test` from `.gourd/manifest.yaml`. Point it at everything that must pass before work is done. Where the tests run against a deployed system, pass the target in through environment variables, never hard-coded.
