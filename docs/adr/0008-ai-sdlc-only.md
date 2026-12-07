---
status: accepted
date: 2026-12-07
supersedes: 0004, 0005
---

# 0008. Bittergourd covers the AI SDLC only

## Context

Bittergourd had grown to cover the whole product: web, backend and mobile stacks with their own guides and skills, a Kotlin mobile architecture with its own check, end-to-end suites, hosting, analytics, marketing and releases. Most of that was drafted without research, and keeping it right was more work than the process it was meant to support. The part that matters is the way a person and a coding agent work together: a branch per task, a plan, tests first, docs kept current, and a pull request to land.

## Decision

Bittergourd sets up that loop and nothing else.

- The wizard asks four things: the project name, the git remote, whether CI runs on GitHub, and which coding agents to support.
- `.gourd/skills/` holds the six process skills: gourd-task, gourd-plan, gourd-tdd, gourd-docs, gourd-adr and gourd-land. Humanizer is installed beside them because gourd-docs needs it (ADR 0007).
- The gates are: no commits or pushes on `main`, Conventional Commits, a plan for every branch that changes code, tests changed with code, docs changed with code, and agent wiring in place.
- Code is any changed file outside `docs/`, `.gourd/`, the agents' folders, CI config and prose. `gourd verify` runs the build and test commands in `.gourd/manifest.yaml`, which the first task that adds code sets.
- The stack questions, module kinds, stack guides and skills, the Kotlin mobile skills and their architecture check, the end-to-end suites, hosting, analytics, marketing and release are removed. They stay in git history.

This supersedes ADRs 0004 and 0005, and the part of ADR 0007 that kept the Kotlin mobile skills.

## Consequences

- A project gets far less from setup: no folders per stack and no stack guidance. The agent picks the stack in the first task and records it in an ADR.
- The gates work the same for any language, because they look at which files changed rather than at modules.
- `gourd upgrade` moves an older project over. It drops the stack settings from the manifest and the stack files from `.gourd/`, and it leaves the person's code and docs alone.
- Stack guidance can come back later as a separate layer, if it's ever researched well enough to be worth enforcing.
