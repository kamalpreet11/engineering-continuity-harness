---
status: accepted
date: 2026-11-28
---

# 0001. Ship instructions, not code

## Context

The build spec assumed the wizard would generate a working skeleton per module (sample app, sample unit test, sample E2E flow) and call it "day-1 green". That means Bittergourd fetches dependencies and owns app templates for every stack, which go stale fast and make the tool large.

## Decision

Bittergourd generates folders, docs and the `.gourd/` harness only. The wizard's answers choose which skills and guides are installed. Each module skill tells the coding agent how to create that module's code when the first task needs it. Bittergourd itself fetches nothing.

"Day-1 green" now means every gate passes on the empty skeleton: `gourd verify` skips a module until the file named by its `detect` key exists, then runs its build and test commands.

## Consequences

- The package is small and has no dependencies to keep current.
- Stack knowledge lives in guides and skills, which are cheap to update and have a `last_verified` date.
- The first task in each module is "create the module", done by the agent with the user watching, rather than by the tool.
- Sample tests and E2E flows no longer prove the toolchain on day 1; `gourd doctor` reports missing tools instead.
