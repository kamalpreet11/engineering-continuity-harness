---
status: implemented
branch: feat/bittergourd
docs: affected
---

# Require humanizer, linked from its repo

## Goal

Every generated project uses the humanizer skill from github.com/blader/humanizer for wiki and architecture pages, and picks up humanizer's updates without Bittergourd shipping a copy.

## Acceptance criteria

- [x] The package contains no copy of humanizer; `catalog/external-skills.yaml` links to its repo.
- [x] The wizard fetches humanizer at setup, pins the commit in the manifest, and stops before writing anything if the repo can't be reached.
- [x] Humanizer is required: it can't be removed through the answers, and `gourd verify` fails when it's missing.
- [x] `gourd-docs`, `docs/AGENTS.md`, the writing guide, marketing and release skills tell agents to run it.
- [x] `gourd skills` and `gourd doctor` report upstream updates; `gourd skills update` pulls them; `restore` undoes local edits.

## Test list

- `test/simulate.mjs`: "humanizer: linked to its repo, required, updated from upstream" and "humanizer: real fetch from github.com/blader/humanizer", plus checks in the web-only, full-stack and CI scenarios.

## Analytics events

None.

## Docs affected

- README, architecture overview, ADR 0003, build spec.

## Out of scope

- A scheduled CI job that opens a PR when humanizer changes upstream.
