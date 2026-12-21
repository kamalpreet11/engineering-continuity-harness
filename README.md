<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg">
    <img alt="Bittergourd" src="assets/logo.svg" width="440">
  </picture>
</p>

<p align="center"><strong>Flatten the learning curve of building with coding agents.</strong></p>

<p align="center">
  A branch for every task, a plan, tests before code, docs that match the code, and a pull request to land it.<br>
  Set up in one command and enforced from the first commit.
</p>

<p align="center"><sub>Node 18+ · zero dependencies · Claude Code, Codex, Cursor and GitHub Copilot</sub></p>

---

## Why Bittergourd

Coding agents are fast and eager. Left to themselves they edit on `main`, write the code before the test, and leave the docs describing a system that no longer exists. Each fix is easy to state and easy to forget, so the same lessons get relearned project after project.

Bittergourd writes the working agreement into a new project before any code exists. Your agent follows it through `AGENTS.md`, and git hooks and a `gourd verify` check hold the line when it doesn't. You get the same process in every repo and with every agent.

Bitter gourd flattens the blood-sugar curve. Bittergourd flattens the learning curve: branches, plans, tests first and current docs are the bitter part, and the harness makes them the default.

## Quick start

Bittergourd isn't on npm yet, so run it from a clone:

```sh
git clone https://github.com/kamalpreet11/engineering-continuity-harness.git bittergourd
mkdir acme-notes && cd acme-notes
node ../bittergourd/bin/create-bittergourd.mjs
```

Once it's published, that becomes `npx create-bittergourd`.

The wizard asks four things: the project name, the git remote, whether to run the checks on GitHub CI, and which coding agents you use. It shows a summary, writes nothing until you confirm, and checks the result with `gourd verify` before offering the first commit.

It installs no packages and writes no app code. Open your agent, describe the first task, and it takes it from there: it picks the stack, writes the plan and the tests, and records its choices in an ADR.

## Already have a project?

Run the same wizard in the project's folder:

```sh
cd your-project
node ../bittergourd/bin/create-bittergourd.mjs
```

It sees that the project already exists (a git repository with commits) and adopts it instead of creating a new one. Adoption moves the project over completely: afterwards it works exactly like a project Bittergourd created. Your knowledge stays; your old process is replaced by Bittergourd's. Nothing changes for anyone until you merge.

### 1. The wizard installs Bittergourd on a branch

It needs a clean working tree. It asks no questions: it confirms, creates the branch `chore/adopt-bittergourd`, installs `.gourd/` there and stops. It commits nothing and moves nothing. Your git hooks keep running, and `main` works as before.

### 2. Your coding agent moves the project

Open your coding agent in the folder, still on the adoption branch, and run `/gourd-adopt` (or ask it to use the gourd-adopt skill).

The agent reads every instruction file, doc and git hook and writes a migration plan in `docs/plans/adopt-bittergourd.md`. Then it asks you everything at once: each conflict (the most common is committing straight to `main`), which coding agents your team uses, and whether pull requests should run the checks on GitHub. Then it moves the project:

- **Knowledge is kept word for word.** Architecture rules, domain knowledge, coding standards and gotchas move to `AGENTS.md`, `docs/architecture/` and `docs/wiki/`. `CLAUDE.md` keeps only a pointer to `AGENTS.md`.
- **Plans and decisions move** to `docs/plans/` and `docs/adr/` with `git mv`, so their history follows them. Links to them are fixed.
- **Your old process goes.** Branching, planning, commit and doc rules are replaced by gourd's. A rule gourd doesn't cover and doesn't contradict is kept as a project rule.
- **Hook checks move into `gourd verify`.** Lint, type checks and tests your hooks ran go into the build and test commands in `.gourd/manifest.yaml`. Then the old hooks are removed. A check gourd can't run becomes a written rule, and you're told it's no longer enforced.

`.gourd/bin/gourd adopt status` lists whatever still has the old layout. When nothing does, the agent runs `.gourd/bin/gourd adopt finish`, which turns on gourd's hooks and runs `gourd verify`. If you decide something flagged should stay (a folder of contracts, say), finish takes `--keep <path>`.

### 3. Merge: the switch happens here

Review the changes, commit them (`chore: adopt bittergourd`) and open a pull request. Once it's merged, everyone runs this once in their clone, to turn the hooks on:

```sh
.gourd/bin/gourd sync
```

From then on every task follows the loop: branch, plan, tests first, code, docs, and a pull request. Commits and pushes to `main` are blocked, and `gourd verify` runs before every push.

## Upgrading a Bittergourd project

`gourd upgrade` gets the new version from the Bittergourd clone that set the project up. Setup writes that clone's path to `.gourd/local/bittergourd-home`, and upgrade runs the wizard from there, so whatever that clone has checked out is what the project gets. Keep it on an up-to-date `main`:

```sh
cd ../bittergourd && git switch main && git pull
```

To use a different clone, set `BITTERGOURD_HOME=/path/to/bittergourd`. npm is the fallback once Bittergourd is published there.

Then, in the project, upgrade on a branch, since commits on `main` are blocked:

```sh
git switch -c chore/upgrade-bittergourd
.gourd/bin/gourd upgrade --yes
.gourd/bin/gourd verify
```

Without `--yes`, upgrade asks the setup questions again with your answers selected, so you can turn on CI or change agents. It refreshes `.gourd/`, the gourd blocks in `AGENTS.md` and `CLAUDE.md`, and the CI workflow. Your code, docs and plans are never touched.

From v0.3.1, every plan in `docs/plans/` needs a status, and `verify` names each plan that has none. Give each one the status its work has reached:

- `created`: the work is still to do.
- `implemented`: the work landed. Check each acceptance criterion against the code and tick it; every box must be ticked.
- `rejected`, with a `rejected_reason:` line: the work was dropped.
- `superseded`, with `superseded_by:` naming the plan that replaced it.

`.gourd/bin/gourd plan-check` shows what is still missing. Plans that already have a resolved status are left as they are, even if they predate the acceptance-criteria boxes. When `verify` passes, commit (`chore: upgrade bittergourd`), push and merge.

From v0.4.0, a plan for live work needs a `## Wiki` section in place of "Docs affected", and the `docs:` frontmatter key is ignored. Wiki pages can list the code they explain under `covers:`, and `docs/wiki/README.md` is the wiki's front page; create it if the project has none. Run `.gourd/bin/gourd docs-audit` to see where the wiki stands, and ask the agent for a wiki audit (gourd-docs) to repair it.

## How a task runs

```mermaid
flowchart LR
    A[Task] --> B[Branch]
    B --> C[Plan]
    C --> D[Tests first]
    D --> E[Green]
    E --> F[Docs]
    F --> G[You commit]
    G --> H[PR, rebase-merge]
```

1. **Branch.** Nothing happens on `main`. The hooks block commits and pushes there, and in Claude Code even edits.
2. **Plan.** `docs/plans/<slug>.md`, named after the branch, with acceptance criteria, a test list and a `## Wiki` section naming the pages the change touches. It starts as `status: created` and ends as `implemented`, `superseded` or `rejected`.
3. **Tests first.** For every code change, UI or not. The agent runs them and watches them fail for the right reason.
4. **Green.** `gourd verify` runs your build and tests, then every gate.
5. **Docs.** The wiki explains the whole project as it is now, starting at `docs/wiki/README.md`, and the architecture pages state each design. The pages in the plan's `## Wiki` section are brought up to date, and go through the [humanizer](https://github.com/blader/humanizer) skill so people can read them. Significant decisions get an ADR.
6. **You commit.** The agent ticks off each acceptance criterion, marks the plan `implemented`, suggests a Conventional Commit message and stops there.
7. **Land.** Rebase onto `main`, open a PR, wait for the checks, merge with Rebase and merge.

## What gets enforced

| Rule | Checked by |
| --- | --- |
| No commits or pushes on `main` | pre-commit and pre-push hooks; a Claude Code hook blocks edits there too |
| Conventional Commit messages | commit-msg hook |
| A branch that changes code has a plan | `gourd verify` |
| Every plan has a status: `created`, `implemented`, `superseded` or `rejected` | `gourd verify` |
| A plan is `implemented` only when every acceptance criterion is ticked | `gourd verify` |
| A pull request lands only when its plan is resolved | `gourd verify --land`, which CI runs |
| A resolved plan is never edited again | `gourd verify` (against `main`); the agent hook blocks the edit |
| Code changes come with test changes | `gourd verify`, unless the plan explains why no test can show it |
| Code changes update the wiki pages the plan names, and every page it changes is named | `gourd verify`, against the plan's `## Wiki` section |
| A page whose `covers` match changed code is updated, or the plan says why it is still true | `gourd verify` |
| Every `covers` pattern matches a file; changed pages have working links and are reachable from the wiki's front page | `gourd verify`; `gourd docs-audit` checks every page |
| Wiki and architecture stay in the present tense; Mermaid is valid | `gourd verify` |
| Your build and tests pass | `gourd verify`, using the commands in `.gourd/manifest.yaml` |
| Every agent is wired up | `gourd verify` |

The gates look at which files changed, so they work the same in any language. With CI turned on, GitHub Actions runs `gourd verify --land` on every pull request.

## What a project gets

```
AGENTS.md, CLAUDE.md          thin pointers into .gourd/
.gourd/
  manifest.yaml               your answers, plus the build and test commands gourd verify runs
  skills/                     gourd-task, gourd-plan, gourd-tdd, gourd-docs, gourd-adr, gourd-land
  guides/                     writing, testing, git, docs
  templates/                  plan, ADR, wiki page, architecture
  bin/gourd                   the harness CLI
  hooks/                      pre-commit, commit-msg, pre-push
.agents/skills/humanizer/     installed from its own repo, pinned in skills-lock.json
docs/{plans,adr,architecture,wiki}
.github/workflows/gourd.yml   only if you chose CI
```

## Works with your agents

| Agent | Setup |
| --- | --- |
| Claude Code | Skills in `.claude/skills/`, `CLAUDE.md` pointing to `AGENTS.md`, a hook that blocks edits on `main`, and approval prompts for `git commit` and `git push` |
| Codex | Skills in `.agents/skills/` |
| Cursor | Skills in `.cursor/skills/` and a rule pointing to `AGENTS.md` |
| GitHub Copilot | Skills in `.github/skills/` and instructions pointing to `AGENTS.md` |

Every agent reads the same skills from `.gourd/skills/`. Skills you install yourself stay yours; gourd never touches them.

## Humanizer

Wiki and architecture pages are for people, so `gourd-docs` runs every page it touches through [humanizer](https://github.com/blader/humanizer) before calling it done. Bittergourd doesn't copy humanizer. Setup installs it from its repo with the [skills CLI](https://github.com/vercel-labs/skills) and pins the commit in `skills-lock.json`. When the author ships a new version, `gourd doctor` tells you, and `npx skills update humanizer` brings it in as a diff to review.

## Commands

| Command | What it does |
| --- | --- |
| `.gourd/bin/gourd verify` | Your build and tests, then every gate. `--land` also needs the branch's plan resolved |
| `.gourd/bin/gourd docs-audit` | The whole wiki and architecture: links, pages the front page can't reach, dead `covers`, history phrasing; lists code no page covers |
| `.gourd/bin/gourd doctor` | Tools on this machine, wiring in this repo, humanizer updates |
| `.gourd/bin/gourd sync` | Re-apply the agent wiring and hooks (once per fresh clone) |
| `.gourd/bin/gourd upgrade` | The setup questions again with your answers selected, then refresh the harness |
| `.gourd/bin/gourd remote <url>` | Add an empty remote as `origin` |
| `.gourd/bin/gourd adopt status` | While a project is being adopted: what still has the old layout |
| `.gourd/bin/gourd adopt finish` | End the adoption: check, turn on the hooks, verify |
| `create-bittergourd --config answers.yaml` | Set up a project from a file instead of the questions |

An answers file:

```yaml
project:
  name: Acme Notes
remote: git@github.com:acme/notes.git
ci: github          # or none: the checks stay in the local git hooks
agents: [claude, codex]
commit: true        # create the scaffold commit
push: true          # and push it to origin/main
```

## Developing Bittergourd

```sh
npm test                                  # the end-to-end simulation
node test/simulate.mjs "agent loop"       # one scenario
```

The simulation runs every scenario in throwaway folders, with local bare repos as remotes: the wizard (scripted, piped and keyboard), every refusal, the hooks, a full agent task from red to green, upgrades, drift repair, a fresh clone run the way CI runs it, humanizer installs and updates, and adopting existing projects from install to finish. The first run downloads the skills CLI from npm, and a full run takes a few minutes.

| Path | What it is |
| --- | --- |
| `bin/create-bittergourd.mjs` | The wizard |
| `src/` | Prompts, questions, the generator, and the starting files |
| `catalog/core/` | What every project gets: the `gourd` CLI, hooks, skills, guides, templates |
| `catalog/external-skills.yaml` | Skills from other repos that gourd's skills need |
| `test/` | The simulation |
| `docs/` | The [build spec](docs/bittergourd-build-spec.md), decisions and architecture |

Bittergourd has no npm dependencies and needs Node 18+ with npx, and git. Setup calls one pinned tool, `npx skills@1.10.1`, to install humanizer.

## Status

v0.4.0. The loop, the gates, plan statuses, the wiki gate and audit, the four agent adapters and adopting existing projects are built and covered by the simulation. Next up is a real agent running a task end to end in a fresh project; the plan is in the [build spec](docs/bittergourd-build-spec.md), and the reasoning is in [docs/adr](docs/adr/).
