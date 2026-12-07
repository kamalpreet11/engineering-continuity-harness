---
status: implemented
created: 2026-12-07
updated: 2026-12-07
branch: feat/bittergourd
---

# Adoption led by the agent

## Goal

An existing project ends up working exactly like one Bittergourd created: the same folders, the same process, the same gates. The wizard only installs the harness on a branch. The coding agent does the move with the `gourd-adopt` skill. The project's knowledge survives; its old process doesn't.

## Approach

- **Wizard.** `create-bittergourd` detects an existing project (a git repo with commits) and switches to adoption on its own. There's no separate `adopt` command. It asks about CI and agents, creates `chore/adopt-bittergourd`, installs `.gourd/` with `adoption: pending` in the manifest, and exits with one instruction: run the `gourd-adopt` skill.
- **While pending.** The `AGENTS.md` block sends every agent to `gourd-adopt`. gourd's git hooks stay off, so the project's own hooks keep working. `gourd verify` fails with an `adoption` check.
- **The skill.** It reads every instruction file and hook, writes a migration plan, asks the owner about real conflicts, and then moves the project. Knowledge goes to `AGENTS.md`, `docs/architecture/` and `docs/wiki/`. Plans and decisions move to `docs/plans/` and `docs/adr/` with `git mv`. Hook checks move into `commands.build` and `commands.test`.
- **Leftovers.** `gourd adopt status` lists what still has the old shape: hook folders and hook tools, plans and decisions outside gourd's folders, a `plansDirectory` that points elsewhere, other docs roots, a root `ARCHITECTURE.md`, text in `CLAUDE.md` outside the gourd block, other agents' rule files, and missing build or test commands.
- **Finish.** `gourd adopt finish` refuses while leftovers remain (`--keep <path>` for anything the owner decides stays). It then clears `adoption: pending`, removes `gourd-adopt`, turns on gourd's hooks and runs `gourd verify`.
- **Cut.** Everything that let gourd follow a project's own layout goes: `conventions` in the manifest, path rewriting in skills, hook chaining and dispatchers, the commit-style switch, and the adoption plan the wizard wrote. A manifest that still has `conventions` loses them on upgrade, like other retired settings.

## Acceptance criteria

- [x] `create-bittergourd` in a repo with commits installs on `chore/adopt-bittergourd`, commits nothing, and prints the next step.
- [x] A folder with files but no git history is refused with how to fix it; `create-bittergourd adopt` explains that the wizard detects existing projects.
- [x] Uncommitted changes, an existing adoption branch and an existing harness are refused.
- [x] While pending: no gourd hooks, the project's hooks still run, `AGENTS.md` points to `gourd-adopt`, and `gourd verify` fails on `adoption`.
- [x] `gourd adopt status` lists every kind of leftover in the samples shaped like the three real projects.
- [x] `gourd adopt finish` refuses with leftovers, accepts `--keep`, and after a full move leaves a project whose `gourd verify` passes, with hooks on and no `gourd-adopt`.
- [x] A new project is unchanged: the greenfield scenarios still pass.

## Test list

- Brownfield sample shaped like CoCart: detection, branch, pending state, hooks untouched, leftovers listed, a scripted move, finish, verify, commits on `main` blocked after merge.
- Brownfield sample shaped like KinVault: `documents/` and `ARCHITECTURE.md` flagged; `.gitignore` that ignores `*.json` gets `!skills-lock.json`.
- Refusals: no history, dirty tree, branch exists, already adopted, the old `adopt` command.
- `--keep` lets finish pass with a flagged folder left in place.

## Rejected alternatives

- **Follow the project's conventions** (ADR 0009). It kept every project different, needed a conventions layer through the gates, skills and hooks, and left the old process half in place.
- **The wizard does the move.** Moving knowledge between files needs judgment a script doesn't have; the agent reads the text and asks the owner.

## Out of scope

- Enforcing project rules gourd's hooks can't express (a commit-trailer rule, say). They become written rules in `AGENTS.md`, and the owner is told they're no longer enforced.
