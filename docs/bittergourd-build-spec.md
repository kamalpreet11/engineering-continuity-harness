# Bittergourd: Build Spec

As of Dec 21, 2026. Code: v0.4.0 on `main` of `kamalpreet11/engineering-continuity-harness`. `npm test` runs the end-to-end simulation (20 scenarios, 285 checks). The live doc at https://claude.ai/artifact/DV4xBmBBmiaYSS9E4GiPEr is out of date; this copy wins.

## What it is

Bittergourd sets up a new project for the AI software development lifecycle: the way a person and their coding agents work together from the first commit. Every task gets a branch, a plan, tests before code, docs kept current, and a pull request to land it. Bittergourd writes the instructions and the gates that enforce them. It installs no packages, writes no app code, and has no opinion on the stack.

You run `npx create-bittergourd` in an empty folder and answer four questions. Run in an existing project, the same wizard adopts it.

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

Then a summary, and nothing is written until you confirm. The wizard requires git and npx. For a new project it needs an empty folder (or an empty repo), runs `gourd verify` on the result, and offers the scaffold commit and push. If `gh` is available after the push, it offers branch protection on `main`.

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

Run in a git repository with commits, the wizard adopts the project instead of creating one (ADR 0010). Adoption moves the project over completely: afterwards it has the same folders, process and gates as a project Bittergourd created. Its knowledge is kept; its old process is replaced. The design was checked against three real projects, each with its own layout for plans and docs, its own commit rules and, in one, its own git hooks.

1. **Install.** The wizard needs a clean working tree. It says the project needs adopting and how (finish the wizard, then run `/gourd-adopt` in a coding agent), asks only for confirmation, creates `chore/adopt-bittergourd`, installs `.gourd/` with `adoption: pending` in the manifest for the agents it finds files for, and stops. It commits nothing. It writes only the managed blocks, the Claude guard hook, `.gitignore` lines and the harness; no starting docs.
2. **Pending.** The `AGENTS.md` block sends every agent to `gourd-adopt`, and `gourd-task` does too. gourd's git hooks stay off, so the project's own keep running. `gourd verify` fails with an `adoption` check.
3. **Move.** The agent follows `gourd-adopt`. It reads every instruction file, doc and hook, writes `docs/plans/adopt-bittergourd.md`, and asks the owner everything at once, in plain words: each conflict, which coding agents the team uses, and whether pull requests run the checks on GitHub (`gourd upgrade --yes` applies the last two). Then:
   - Knowledge (architecture rules, domain terms, coding standards, setup, gotchas) is kept word for word and moved to `AGENTS.md`, nested `AGENTS.md` files, `docs/architecture/` and `docs/wiki/`. `CLAUDE.md` keeps only the gourd block.
   - Process rules are dropped. One gourd doesn't cover and doesn't contradict becomes a project rule in `AGENTS.md`.
   - Plans and decisions move to `docs/plans/` and `docs/adr/` with `git mv`, and links are fixed.
   - Checks the project's hooks ran move into `commands.build` and `commands.test`, and the hooks are removed. A check gourd can't run becomes a written rule, and the owner is told it's no longer enforced.
4. **Leftovers.** `gourd adopt status` lists what still has the old layout:

| Kind | Found by |
| --- | --- |
| Git hooks | `core.hooksPath` pointing to a folder in the repo, `.githooks/`, `.husky/`, pre-commit and lefthook config, hooks in `.git/hooks/` |
| Plans | `PLAN-*.md` or a `plans/` folder outside `docs/plans`; `plansDirectory` in Claude settings pointing elsewhere |
| Decisions | a `decisions/` or `adr/` folder outside `docs/adr` |
| Docs | `documents/`, `documentation/` or `doc/`; folders and pages in `docs/` other than gourd's; a root `ARCHITECTURE.md` |
| Instructions | text in `CLAUDE.md` or Copilot instructions outside the gourd block; `.cursorrules`, `GEMINI.md` and other tools' rule files; nested `CLAUDE.md` files that aren't `@AGENTS.md` |
| Commands | code in the repo and no `commands.build` or `commands.test` |

5. **Finish.** `gourd adopt finish` refuses while anything is listed, except what the owner keeps with `--keep <path>`. It then clears `adoption: pending`, removes `gourd-adopt`, turns on gourd's hooks and runs `gourd verify`.
6. **Land.** The owner commits (`chore: adopt bittergourd`), opens the PR and merges it. After the merge, everyone runs `gourd sync` once.

Nothing changes for anyone until the merge. After it, every task follows the loop: commits and pushes to `main` are blocked, and `gourd verify` runs before every push.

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
2. **Plan.** `docs/plans/<slug>.md`, named after the branch, with acceptance criteria, a test list and `status: created`.
3. **Tests first.** For every code change, UI or not. Run them and see them fail for the right reason.
4. **Green.** `gourd verify` passes: the build and tests in the manifest, and every gate.
5. **Docs.** Wiki and architecture describe the system as it is now, then go through humanizer. A significant decision gets an ADR.
6. **Hand over.** The agent ticks each acceptance criterion that is met and, when all are, sets the plan to `status: implemented`. It says the work is ready and suggests a Conventional Commit message. The person commits.
7. **Land.** Rebase onto `main`, open a PR, wait for the checks, merge with Rebase and merge.

The first task that adds code also sets `commands.build` and `commands.test` in the manifest, and records the stack it chose in an ADR.

## The gates

| Gate | Where | Fails when |
| --- | --- | --- |
| No work on main | pre-commit, pre-push, Claude Code hook | a commit or push targets `main`, or Claude edits a file while on `main` |
| Resolved plans are locked | agent hook, `gourd verify` | an agent edits a plan whose status is `implemented`, `superseded` or `rejected`; a branch changes or deletes a plan resolved on its base |
| Conventional Commits | commit-msg | the message doesn't follow the format |
| Plan | `gourd verify` | a branch changes code and has no plan: none named after the branch, and none changed on the branch that names it in its frontmatter; any plan in the folder has no status or one other than `created`, `implemented`, `superseded`, `rejected`; among the plans the branch touches and its own, an `implemented` plan has an unticked or no acceptance criterion; `superseded` lacks a `superseded_by` that exists; `rejected` lacks a `rejected_reason`; the branch changes code while its plan is `superseded` or `rejected` |
| Land | `gourd verify --land` (CI, gourd-land) | the branch's plan is still `created` |
| Tests | `gourd verify` | code changes and no test does, unless the plan sets `tests: not-affected` with a `tests_reason` |
| Docs | `gourd verify` | code changes and the plan has no `## Wiki` section, an entry didn't happen, a changed page isn't listed, or a page whose `covers` match the changed code is neither changed nor kept with a reason; any `covers` pattern matches no file; history phrasing, malformed Mermaid, broken links, or a new wiki page unreachable from `docs/wiki/README.md` in a doc the branch changed (ADR 0013) |
| Build and tests | `gourd verify` | `commands.build` or `commands.test` fails (skipped until they're set) |
| Wiring | `gourd verify` | an agent's links, the managed blocks, the hooks or humanizer are missing |

Code is any changed file outside `docs/`, `.gourd/`, the agents' folders, `.github/` and prose files. In CI the branch name comes from `GOURD_BRANCH` or `GITHUB_HEAD_REF`. The pre-push hook runs `gourd verify`, so work in progress still pushes; with CI, every pull request runs `gourd verify --land`.

## Skills

| Skill | Fires when |
| --- | --- |
| `gourd-task` | Any task starts. Checks the branch and plan, routes to the next skill. |
| `gourd-plan` | There's no plan yet. Writes one with acceptance criteria and a test list. |
| `gourd-tdd` | Implementing any code. Red, green, refactor, with a table of the first test for each kind of change. |
| `gourd-docs` | Code has changed. Brings the wiki and architecture to the current state, then runs humanizer. |
| `gourd-adr` | A decision is significant. A new ADR that supersedes rather than edits. |
| `gourd-land` | The user has committed. Rebase, PR, checks, rebase-merge. |
| `gourd-adopt` | An existing project is being adopted. Moves it to Bittergourd's layout and process, keeps its knowledge, asks the owner about conflicts, and ends at `gourd adopt finish`. Removed when it's done. |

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
- [ ] **Continuity-harness features.** Port any of the old harness's other extras: the knowledge-accounting gate, tiered shell permissions?

## Build plan

### Done in v0.2

- [x] Wizard: preflight, empty folder, git, remote check, four questions, summary, `--config`, upgrade
- [x] Harness: `.gourd/`, managed blocks in AGENTS.md and CLAUDE.md, adapters for four agents, `gourd sync`
- [x] Gates: hooks, plan, tests, docs, wiring, build and tests from the manifest
- [x] Skills: the six process skills, templates and guides
- [x] Humanizer from its repo through the skills CLI, pinned, checked and updatable
- [x] Upgrade from older versions
- [x] Adopting existing projects: detection in the wizard, the pending state, `gourd adopt status` and `finish`, the `gourd-adopt` skill; tested on samples shaped like three real projects, and the install checked on clones of them

### Done in v0.3

- [x] Plan statuses: `created`, `implemented`, `superseded`, `rejected`, checked by `gourd verify`; `implemented` needs every acceptance criterion ticked; `gourd verify --land` (CI and gourd-land) needs the branch's plan resolved; resolved plans are locked (ADR 0012)

### Done in v0.3.1

- [x] Every plan in the folder needs a status, not only the ones a branch touches (ADR 0012)

### Done in v0.4.0

- [x] The wiki is the project's atlas: a `## Wiki` section in every plan, checked both ways; `covers` on pages, with the tripwire; `docs/wiki/README.md` as the front page; `gourd docs-audit` and the audit in `gourd-docs` (ADR 0013)

### Next

- [ ] **Adopt a real project.** Run the wizard in one of the three projects, let the agent move it with `gourd-adopt`, and review the PR. Fix what the skill misses.
- [ ] **A real agent runs the loop.** Claude Code takes a sample task in a fresh project, from branch to landed PR, following only the skills. Fix whatever it trips on.
- [ ] **The other agents.** Run the same task in Codex, Cursor and Copilot, and confirm their skill folders and rules work as documented.
- [ ] **Branch protection.** Test the `gh` step against a real GitHub repo.
- [ ] **Publish.** Release `create-bittergourd` to npm.
