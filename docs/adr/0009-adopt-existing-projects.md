---
status: superseded by 0010
date: 2026-12-07
---

# 0009. Adopt existing projects by following their conventions

## Context

Most projects that want Bittergourd already exist, and many already guide their coding agents in detail. Three real projects showed the range. One has a large `CLAUDE.md` with a plan lifecycle, a three-part doc system (plans, concept docs, decisions), an index rebuilt by a hook, and git hooks that enforce doc promises and a plain commit style. One keeps its knowledge in `CLAUDE.md` and its plans at the repo root. One runs on tickets, a sprint tracker, a memory server and pre-work hooks, with Conventional Commits. None has `AGENTS.md`, all keep plans as `PLAN-<name>.md` in different places, and all commit mostly straight to `main`.

The new-project wizard refused any folder that wasn't empty. Its gates assumed gourd's paths (`docs/plans/<branch>.md`, `docs/adr`, `docs/wiki`, `docs/architecture`), enforced Conventional Commits, linted every doc in `docs/`, and took over `core.hooksPath`, which would switch a project's own hooks off.

## Options

1. **Move the project to gourd's layout.** Simple for gourd, but it rewrites the project's history of plans and docs and breaks its own tools.
2. **Match instructions by text.** Finds exact duplicates only; it can't tell a stricter rule from a conflicting one.
3. **Follow the project's conventions, and let the agent reconcile the instructions.** Code finds the conventions and wires gourd to them; the agent reads the instructions with a skill and the owner settles conflicts.

## Decision

Option 3.

- `create-bittergourd adopt` works in an existing repo with history and no uncommitted changes, on a new branch, `chore/adopt-bittergourd`. It commits nothing.
- A scan (`src/scan.mjs`) lists every agent instruction and process file and finds the project's conventions: the plans folder (from `plansDirectory` in Claude settings first) and plan naming, the decisions folder, current-state docs, the docs root, the commit style (from the last 50 commits) and the project's own git hooks. Nothing is written by the scan.
- `conventions` in the manifest records them, and only what differs from gourd's defaults. The gates, the `AGENTS.md` block, and the paths in the skills, guides and templates all follow them.
- The plan gate accepts a plan named after the branch, or one whose frontmatter names the branch. In a project that names plans by topic it also accepts a plan added or changed on the branch.
- The docs gate lints only the docs a branch changed, so old pages aren't failed for how they were written.
- The project's own git hooks keep running, before gourd's. In an adopted project the hooks are small dispatchers in `.git/gourd-hooks/`, so a branch without `.gourd/` (main, while the adoption is in review) runs the project's hooks alone.
- gourd edits only inside its marked blocks, keeps each JSON settings file's indentation and adds nothing it already contains, and makes sure `skills-lock.json` isn't ignored.
- The `gourd-adopt` skill does the reconciliation. The agent sorts each process rule against gourd's as same, extends, project's convention, conflict or gourd only. It keeps project rules and knowledge word for word and lists every conflict for the owner. The result lands in a pull request.

## Consequences

- An existing project gets gourd's loop without losing its own process, and the owner sees every change in one review.
- The most common conflict, commits straight to `main`, is always put to the owner, because gourd blocks it once the adoption is merged.
- Nothing checks the reconciliation itself. It depends on the skill and on the review.
- Conventions add settings that new projects never see, since only differences from the defaults are stored.
