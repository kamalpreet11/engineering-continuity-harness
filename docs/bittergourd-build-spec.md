# Bittergourd: Build Spec

As of Dec 7, 2026. Code: v0.2.0 on branch `feat/bittergourd` of `kamalpreet11/engineering-continuity-harness`. `npm test` runs the end-to-end simulation (17 scenarios, 197 checks). The live doc at https://claude.ai/artifact/DV4xBmBBmiaYSS9E4GiPEr is out of date; this copy wins.

## What it is

Bittergourd sets up a new project for the AI software development lifecycle: the way a person and their coding agents work together from the first commit. Every task gets a branch, a plan, tests before code, docs kept current, and a pull request to land it. Bittergourd writes the instructions and the gates that enforce them. It installs no packages, writes no app code, and has no opinion on the stack.

You run `npx create-bittergourd` in an empty folder and answer four questions, or `create-bittergourd adopt` in an existing project.

**Principles**

- **Agent-agnostic.** All guidance lives in `.gourd/`. AGENTS.md and CLAUDE.md only point to it.
- **Gates enforce, skills guide.** Rules that matter are checked by git hooks, CI and the `gourd` CLI, never by prose alone.
- **Language-agnostic.** The gates look at which files changed, so they work the same for any stack.
- **Green from day 1.** The new project passes every gate before the first commit.

## The wizard

1. **Project name.** The slug is derived and editable.
2. **Git remote.** Optional. Checked with `git ls-remote` right away: unreachable asks again, non-empty stops (the wizard never force-pushes), empty is added as `origin`.
3. **CI.** Run the checks on GitHub Actions too? Yes writes `.github/workflows/gourd.yml`. No keeps them in the local git hooks. Yes is the default only when the remote is on GitHub.
4. **Coding agents.** Claude Code, Codex, Cursor, GitHub Copilot. This decides which adapters are installed.

Then a summary, and nothing is written until you confirm. The wizard requires git and npx, starts only in an empty folder (or an empty repo), runs `gourd verify` on the result, and offers the scaffold commit and push. If `gh` is available after the push, it offers branch protection on `main`.

The answers are saved in `.gourd/manifest.yaml`. `create-bittergourd --config answers.yaml` replays them without prompts. `gourd upgrade` asks the questions again with the current answers selected and refreshes the harness.

## What a project gets

```
AGENTS.md, CLAUDE.md          thin pointers into .gourd/
.gourd/
  manifest.yaml               settings, plus the build and test commands gourd verify runs
  skills/                     gourd-task, gourd-plan, gourd-tdd, gourd-docs, gourd-adr, gourd-land
  external-skills.yaml        skills from other repos those need (humanizer)
  guides/                     writing, testing, git, docs
  templates/                  plan, ADR, wiki page, architecture
  bin/gourd                   the harness CLI
  hooks/                      pre-commit, commit-msg, pre-push
.agents/skills/humanizer/     installed with npx skills, pinned in skills-lock.json
.github/workflows/gourd.yml   only with CI
docs/
  plans/                      one plan per task
  adr/                        decision records
  architecture/               the system as it is now
  wiki/                       guides for people
```

## Existing projects

`create-bittergourd adopt` brings Bittergourd into a repository that already has code, history and, often, its own instructions for agents (ADR 0009). The design comes from three real projects. Each had a different layout for plans and docs and its own commit rules; one also had git hooks of its own, and all three committed mostly straight to `main`.

1. **Preconditions.** A git repo with history and no uncommitted changes. Everything happens on a new branch, `chore/adopt-bittergourd`, and nothing is committed.
2. **Scan** (`src/scan.mjs`, read-only). Lists every agent instruction and process file: `CLAUDE.md`, `AGENTS.md`, `GEMINI.md`, `.claude/` settings, commands, agents, hook texts and skills, Cursor and Copilot rules, commitlint, CI workflows and PR templates. It also finds the project's conventions and candidate build and test commands.
3. **Conventions.** Recorded in the manifest when they differ from gourd's defaults, and followed by the gates, the `AGENTS.md` block and the paths in the skills:

| Setting | Default | Found from |
| --- | --- | --- |
| `plans_dir`, `plan_prefix` | `docs/plans`, none | `plansDirectory` in Claude settings, then common folders; `PLAN-` when most plans use it |
| `adr_dir` | `docs/adr` | `docs/decisions`, `docs/adr` and similar |
| `docs_root` | `docs` | `docs`, `documents`, `documentation` |
| `current_state` | `docs/wiki`, `docs/architecture` | `docs/concepts`, `docs/architecture`, `docs/wiki`, `ARCHITECTURE.md` |
| `commits` | `conventional` | `any` when under 60% of the last 50 commits are Conventional |
| `hooks_chain` | none | `core.hooksPath` (matched by folder name if it was recorded on another machine), or custom hooks in `.git/hooks` |

4. **Install without overwriting.** gourd adds a marked block to `AGENTS.md` and `CLAUDE.md` and the guard hook to Claude settings, keeping the file's indentation and skipping rules it already has. It adds `.gourd/local/` and, if needed, `!skills-lock.json` to `.gitignore`. The starting docs for new projects aren't written. The adoption plan goes in the project's plans folder, named its way.
5. **Hooks.** The project's own hooks run first, then gourd's. In an adopted project, `core.hooksPath` points to dispatchers in `.git/gourd-hooks/`. They run `.gourd/hooks` where the checkout has it, and the project's hooks alone where it doesn't, such as `main` while the adoption is in review.
6. **Reconcile.** The agent follows the `gourd-adopt` skill and sorts every process rule it reads:
   - **same:** the project's wording stays the source
   - **extends:** the project's rule is stricter, and is kept
   - **project's convention:** gourd follows it
   - **conflict:** goes to the owner
   - **gourd only:** gourd's rule applies

   Project rules, knowledge and org-wide pointers are kept word for word. The agent also sets `commands.build` and `commands.test` to commands that pass today.
7. **Land.** The owner commits in the project's style and opens the PR. After the merge, everyone runs `gourd sync` once.

Nothing changes for the project until step 7. Before the merge, `main` and every other branch work as before, with the project's own hooks. After it, every task follows the loop: agents are pointed to `gourd-task`, commits and pushes to `main` are blocked, and `gourd verify` runs before every push, checking the plan, tests and current-state docs in the project's own folders and running its build and tests. The project's rules, folders, file names, commit style and hooks stay as they were.

## The loop

```mermaid
flowchart LR
    A[Start task<br/>gourd-task] --> B[Branch<br/>never main]
    B --> C[Plan<br/>gourd-plan]
    C --> D[Tests first<br/>gourd-tdd]
    D --> E[Green<br/>gourd verify]
    E --> F[Docs<br/>gourd-docs, gourd-adr]
    F --> G[User commits]
    G --> H[Land<br/>gourd-land]
```

1. **Branch.** The agent checks first. No commits or pushes on `main`.
2. **Plan.** `docs/plans/<slug>.md`, named after the branch, with acceptance criteria and a test list.
3. **Tests first.** For every code change, UI or not. Run them and see them fail for the right reason.
4. **Green.** `gourd verify` passes: the build and tests in the manifest, and every gate.
5. **Docs.** Wiki and architecture describe the system as it is now, then go through humanizer. A significant decision gets an ADR.
6. **Hand over.** The agent says the work is ready and suggests a Conventional Commit message. The person commits.
7. **Land.** Rebase onto `main`, open a PR, wait for the checks, merge with Rebase and merge.

The first task that adds code also sets `commands.build` and `commands.test` in the manifest, and records the stack it chose in an ADR.

## The gates

| Gate | Where | Fails when |
| --- | --- | --- |
| No work on main | pre-commit, pre-push, Claude Code hook | a commit or push targets `main`, or Claude edits a file while on `main` |
| Conventional Commits | commit-msg | the message doesn't follow the format (off when the project keeps its own style) |
| Plan | `gourd verify` | a branch changes code and has no plan: none named after the branch, none naming it in its frontmatter, and, where plans are named by topic, none added on the branch |
| Tests | `gourd verify` | code changes and no test does, unless the plan sets `tests: not-affected` with a `tests_reason` |
| Docs | `gourd verify` | code changes and no current-state doc or decision does, unless the plan sets `docs: not-affected`; history phrasing or malformed Mermaid in a doc the branch changed |
| Build and tests | `gourd verify` | `commands.build` or `commands.test` fails (skipped until they're set) |
| Wiring | `gourd verify` | an agent's links, the managed blocks, the hooks or humanizer are missing |

Code is any changed file outside `docs/`, `.gourd/`, the agents' folders, `.github/` and prose files. In CI the branch name comes from `GOURD_BRANCH` or `GITHUB_HEAD_REF`. The pre-push hook runs `gourd verify`; with CI, so does every pull request.

## Skills

| Skill | Fires when |
| --- | --- |
| `gourd-task` | Any task starts. Checks the branch and plan, routes to the next skill. |
| `gourd-plan` | There's no plan yet. Writes one with acceptance criteria and a test list. |
| `gourd-tdd` | Implementing any code. Red, green, refactor, with a table of the first test for each kind of change. |
| `gourd-docs` | Code has changed. Brings the wiki and architecture to the current state, then runs humanizer. |
| `gourd-adr` | A decision is significant. A new ADR that supersedes rather than edits. |
| `gourd-land` | The user has committed. Rebase, PR, checks, rebase-merge. |
| `gourd-adopt` | Adopted projects only. Reconciles the project's own instructions with gourd's rules, rule by rule, and lists every conflict for the owner. |

Each skill ends at a gate, and every description starts with "Use when", so agents pick them up in long sessions.

**Humanizer.** `gourd-docs` needs the [humanizer](https://github.com/blader/humanizer) skill, so setup installs it from its own repo with the skills CLI (`npx skills@1.10.1`). It lives in `.agents/skills/humanizer/`, which Codex, Cursor and Copilot read directly; Claude Code gets a link. `skills-lock.json` pins the commit, and both are committed. `gourd doctor` reports when upstream has a new version; `npx skills update humanizer` brings it in as a diff to review. Setup, upgrade and `gourd sync` never move the pin.

**Other skills** a person installs are theirs. gourd doesn't list, link or check them.

## Agents

| Agent | Gets |
| --- | --- |
| Claude Code | Skill links in `.claude/skills/`, CLAUDE.md pointing to AGENTS.md, a PreToolUse hook that blocks edits on `main`, and "ask" permissions for `git commit` and `git push` |
| Codex | Skill links in `.agents/skills/` |
| Cursor | Skill links in `.cursor/skills/` and a rule pointing to AGENTS.md |
| GitHub Copilot | Skill links in `.github/skills/` and instructions pointing to AGENTS.md |

Only the Claude Code hook has been exercised, with simulated payloads. The other agents' folders follow their documented locations and haven't been tested against the real tools.

## Documentation rules

| Doc | Lives in | Rule |
| --- | --- | --- |
| Plan | `docs/plans/<slug>.md` | One per task: acceptance criteria and a test list |
| Wiki | `docs/wiki/` | For people. Present tense only |
| Architecture | `docs/architecture/` | The current design, with Mermaid. Present tense only |
| ADR | `docs/adr/` | The only place for "why". Never edited; a new ADR supersedes an old one |

## Not in scope

Stacks, module kinds, stack guides and skills, mobile architecture, end-to-end suites, environments, hosting, analytics, marketing and release are out (ADR 0008). Earlier versions had them; they're in the branch's git history. `gourd upgrade` moves an older project over and leaves its code and docs alone.

## Open questions

- [ ] **Wizard language.** Zero-dependency Node ES modules with built-in keyboard prompts, calling one pinned tool (`npx skills`). Confirm, or pick a Go binary.
- [ ] **Short command and folder.** Confirm `gourd` and `.gourd/`.
- [ ] **Landing.** Confirm PR with Rebase and merge.
- [ ] **ADR split.** Confirm that ADRs are the only place for reasoning.
- [ ] **Automatic humanizer updates.** A scheduled CI job could open a PR when humanizer changes upstream.
- [ ] **Continuity-harness features.** Port any of the old harness's extras: plan locking once resolved, the knowledge-accounting gate, tiered shell permissions?

## Build plan

### Done in v0.2

- [x] Wizard: preflight, empty folder, git, remote check, four questions, summary, `--config`, upgrade
- [x] Harness: `.gourd/`, managed blocks in AGENTS.md and CLAUDE.md, adapters for four agents, `gourd sync`
- [x] Gates: hooks, plan, tests, docs, wiring, build and tests from the manifest
- [x] Skills: the six process skills, templates and guides
- [x] Humanizer from its repo through the skills CLI, pinned, checked and updatable
- [x] Upgrade from older versions
- [x] Adopting existing projects: scan, conventions, hook chaining, the `gourd-adopt` skill, tested on samples shaped like three real projects

### Next

- [ ] **Adopt a real project.** Run `adopt` on one of the three projects, let the agent reconcile with `gourd-adopt`, and review the PR. Fix what the skill misses.
- [ ] **A real agent runs the loop.** Claude Code takes a sample task in a fresh project, from branch to landed PR, following only the skills. Fix whatever it trips on.
- [ ] **The other agents.** Run the same task in Codex, Cursor and Copilot, and confirm their skill folders and rules work as documented.
- [ ] **Branch protection.** Test the `gh` step against a real GitHub repo.
- [ ] **Publish.** Release `create-bittergourd` to npm.
