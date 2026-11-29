---
branch: feat/<slug>
docs: affected
tests: affected
# tests_reason: only with "tests: not-affected": one sentence on why no test can show this change
---

# <Plan title>

## Goal

One or two sentences, in the user's terms.

## Acceptance criteria

- [ ] Observable, testable statement.

## Test list

Every criterion, UI or not, has at least one test, written before the code.

- Unit: `<test name>` proves <criterion>.
- Integration: `<test name>` (endpoint, database, HTTP) proves <criterion>.
- E2E (UI only): `<flow name>` (smoke | regression) proves <criterion>.

## Analytics events

- `object_action`: when it fires, which properties. Or "none".

## Docs affected

- `docs/architecture/<page>.md`: what changes.
- `docs/wiki/<page>.md`: what changes.

## Out of scope

- What this task deliberately doesn't do.
