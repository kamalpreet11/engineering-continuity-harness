---
status: implemented
branch: feat/bittergourd
docs: affected
---

# Replace continuity-harness with Bittergourd v0.1

## Goal

Replace the continuity-harness engine in this repo with Bittergourd: a zero-dependency wizard that scaffolds folders and a `.gourd/` harness of skills, guides and gates, and prove it works with an end-to-end simulation.

## Acceptance criteria

- [x] `create-bittergourd` runs the wizard interactively and from `--config`, in an empty folder only, with git and empty-remote checks.
- [x] The answers decide which module kinds, skills, guides, E2E suites and agent adapters are installed; nothing is fetched and no app code is generated.
- [x] Generated projects pass `gourd verify` on day 1.
- [x] Git hooks block commits and pushes to main and enforce Conventional Commits; the Claude adapter blocks edits on main.
- [x] `gourd verify` runs module build and test commands once code exists, plus the plan, docs, analytics and wiring gates.
- [x] `gourd add`, `upgrade` and `sync` keep user content outside managed blocks and in `skills/local/`.

## Test list

- `test/simulate.mjs`: nine scenarios, 121 checks, covering every criterion above.

## Analytics events

None. Bittergourd collects no telemetry.

## Docs affected

- `README.md`, `docs/architecture/overview.md`, ADRs 0001 and 0002.

## Out of scope

- `gourd up`, `gourd e2e mobile`, deploy automation, per-module CI path filters, the per-stack research pass.
- The continuity-harness features not in the Bittergourd spec: plan locking, the knowledge-accounting gate, tiered shell permissions, HTML doc indexes.
