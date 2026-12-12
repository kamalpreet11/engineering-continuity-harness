---
status: implemented
branch: docs/upgrade-guide
docs: affected
tests: affected
---

# Document upgrading, and bring the day-one ADR up to date

## Goal

Someone with a Bittergourd project can upgrade it from the README alone: where the new version comes from while Bittergourd isn't on npm, and what to do about plans without a status. New projects start with an engineering-process ADR that describes plan statuses and the land check.

## Acceptance criteria

- [x] The README has an upgrade section: `gourd upgrade` runs from the clone named in `.gourd/local/bittergourd-home` (or `BITTERGOURD_HOME`), so that clone stays on an up-to-date `main`; upgrade on a branch; give every plan a status before pushing.
- [x] The day-one ADR (`adr0002` in `src/skeleton.mjs`) says plans carry a status and are resolved before landing, and that CI runs `gourd verify --land`, or that `gourd-land` does when there's no CI.
- [x] `docs/architecture/overview.md` no longer says the wizard runs from the npm package.

## Test list

- The `fresh clone and CI` scenario checks that the generated `docs/adr/0002-engineering-process.md` names `gourd verify --land` and plan statuses.

## Docs affected

- `README.md`: the upgrade section.
- `docs/architecture/overview.md`: how the wizard is run.

## Out of scope

- Publishing to npm.
