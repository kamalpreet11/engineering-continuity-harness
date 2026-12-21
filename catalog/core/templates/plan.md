---
# status: created while the work is live; implemented once every acceptance criterion is ticked;
# superseded (with superseded_by: <plan>) or rejected (with rejected_reason: <one sentence>) if it is dropped.
status: created
branch: feat/<slug>
tests: affected
# tests_reason: only with "tests: not-affected": one sentence on why no test can show this change
---

# <Plan title>

## Goal

One or two sentences, in the user's terms.

## Acceptance criteria

Tick each box once it is met. The plan can only be marked implemented when every box is ticked.

- [ ] Observable, testable statement.

## Test list

Every criterion, UI or not, has at least one test, written before the code.

- Unit: `<test name>` proves <criterion>.
- Integration: `<test name>` (endpoint, database, HTTP) proves <criterion>.
- End-to-end (user journeys only): `<flow name>` proves <criterion>.

## Wiki

The wiki and architecture pages this change touches, one per line: create, update, remove, or keep (a page whose code changes but whose text is still true). A change no page describes says `- none: <why>` instead.

- create `docs/wiki/<feature>.md`: what the page explains.
- update `docs/architecture/<part>.md`: what changes in the design.
- keep `docs/wiki/<page>.md`: why the page is still true.

## Out of scope

- What this task deliberately doesn't do.
