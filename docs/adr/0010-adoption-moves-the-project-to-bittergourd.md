---
status: accepted
date: 2026-12-07
supersedes: 0009
---

# 0010. Adoption moves the project fully to Bittergourd, led by the agent

## Context

ADR 0009 adopted existing projects by following their conventions. A scan recorded where each project kept its plans, decisions and docs, its commit style and its hooks. The gates, skills and hooks then worked around those choices. It worked on samples shaped like three real projects, but every adopted project stayed different, the old process stayed half in place next to gourd's, and the harness carried a conventions layer through its gates, skills, hooks and manifest.

The point of Bittergourd is one way of working for a person and their agents. An existing project gets the most from it by switching completely. Moving instructions, plans and docs to new places takes reading and judgment, which a coding agent can do and a script can't.

## Decision

- The wizard detects an existing project (a git repository with commits). It creates `chore/adopt-bittergourd`, installs `.gourd/` with `adoption: pending` in the manifest, and stops. It doesn't scan conventions, write a plan or change the project's files beyond the managed blocks, the guard hook and `.gitignore`.
- The `gourd-adopt` skill moves the project. Process rules are replaced by gourd's. Project knowledge is kept word for word and moved to `AGENTS.md`, `docs/architecture/` and `docs/wiki/`. Plans and decisions move to `docs/plans/` and `docs/adr/`. Checks the project's hooks ran move into `commands.build` and `commands.test`. Conflicts go to the owner.
- While adoption is pending, gourd's git hooks stay off and `gourd verify` fails. `gourd adopt status` lists what still has the old shape. `gourd adopt finish` refuses until nothing does (or the owner keeps an item with `--keep`), then turns on the hooks, removes `gourd-adopt` and runs `gourd verify`.
- The conventions layer is removed. Every project uses `docs/plans`, `docs/adr`, `docs/architecture`, `docs/wiki`, Conventional Commits and gourd's hooks.

## Consequences

- Every Bittergourd project has the same shape, so the skills, gates and docs describe all of them without exceptions.
- The harness is smaller: no conventions, path rewriting, hook chaining or commit-style switch.
- Adoption is a bigger change to review. It lands as one pull request, and the old layout stays in git history.
- A project rule gourd's hooks can't express (a commit-trailer rule, say) becomes a written rule in `AGENTS.md` and is no longer enforced by a hook. The skill tells the owner.
- Links from outside the repository to moved files break. The skill fixes links inside it.
