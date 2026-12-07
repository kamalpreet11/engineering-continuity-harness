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

Bring Bittergourd into an existing repository with `adopt`:

```sh
cd your-project
node ../bittergourd/bin/create-bittergourd.mjs adopt
```

Your project doesn't switch over the moment you run it. Adoption is a change like any other: it's prepared on a branch, reviewed, and takes effect when you merge it.

### 1. Run `adopt`: nothing changes yet

`adopt` needs a git repository with no uncommitted changes. It creates a branch, `chore/adopt-bittergourd`, and works only there. It commits nothing.

- **It scans the project.** It reads the agent instructions you already have: `CLAUDE.md`, `AGENTS.md`, `.claude/` settings, commands, skills and agents, Cursor and Copilot rules, and your git hooks. It also finds the conventions you already keep: where plans live and how they're named, where decisions and current-state docs live, and how commit messages are written.
- **It installs gourd to follow those conventions.** The checks and skills use your paths and your commit style. They're recorded under `conventions` in `.gourd/manifest.yaml`, where you can correct anything the scan got wrong.
- **It leaves your files alone.** Instruction files keep every line. gourd adds a short marked block to `AGENTS.md` and `CLAUDE.md` and its guard hook to your Claude settings, and writes an adoption plan in your plans folder.
- **It keeps your hooks.** Your git hooks keep running on every branch. Where Bittergourd is present, they run first, then gourd's.

`main` and your other branches work exactly as before.

### 2. Reconcile: your agent does the work, you decide the conflicts

Open your coding agent in the repo, still on the adoption branch, and say:

> Adopt Bittergourd: follow the gourd-adopt skill and the adoption plan.

The agent reads every instruction file and sorts each process rule against gourd's. A rule can be the same as gourd's, stricter than gourd's, your own convention, a conflict, or a gap only gourd fills. Your project rules and knowledge stay word for word. Every conflict comes to you as a question. The most common one is commits straight to `main`, which gourd will block. The agent makes only the edits you agree to, sets the build and test commands `gourd verify` runs, and checks that `gourd verify` passes.

### 3. Merge: the switch happens here

Review the changes, commit them in your usual style and open a pull request. Once it's merged, everyone runs this once in their clone, to turn the hooks on:

```sh
.gourd/bin/gourd sync
```

### After the merge

Every task works the Bittergourd way:

- An agent that starts a task is pointed to `gourd-task` and follows the loop: branch, plan, tests first, code, docs. Then it suggests a commit message and you commit.
- Commits and pushes to `main` are blocked; work lands through pull requests.
- `gourd verify` runs before every push. It runs your build and tests, and fails a branch that changes code without a plan, a test change or an update to your current-state docs, unless the plan says why one doesn't apply.

What stays the same: your rules, folders, file names, commit style and hooks. gourd's rules are added on top of them.

Conventions found in a project that keeps its plans as `documents/plans/PLAN-<name>.md`, decisions in `docs/decisions/`, and its own commit style and hooks:

```yaml
conventions:
  plans_dir: documents/plans
  plan_prefix: PLAN-
  adr_dir: docs/decisions
  docs_root: documents
  current_state: [docs/concepts, ARCHITECTURE.md]
  commits: any            # your own style; "conventional" turns on gourd's check
  hooks_chain: .githooks  # your hooks, run before gourd's
```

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
2. **Plan.** `docs/plans/<slug>.md`, named after the branch, with acceptance criteria and a test list.
3. **Tests first.** For every code change, UI or not. The agent runs them and watches them fail for the right reason.
4. **Green.** `gourd verify` runs your build and tests, then every gate.
5. **Docs.** The wiki and architecture pages describe the system as it is now, and go through the [humanizer](https://github.com/blader/humanizer) skill so people can read them. Significant decisions get an ADR.
6. **You commit.** The agent suggests a Conventional Commit message and stops there.
7. **Land.** Rebase onto `main`, open a PR, wait for the checks, merge with Rebase and merge.

## What gets enforced

| Rule | Checked by |
| --- | --- |
| No commits or pushes on `main` | pre-commit and pre-push hooks; a Claude Code hook blocks edits there too |
| Conventional Commit messages | commit-msg hook |
| A branch that changes code has a plan | `gourd verify` |
| Code changes come with test changes | `gourd verify`, unless the plan explains why no test can show it |
| Code changes come with doc changes | `gourd verify`, unless the plan says the docs aren't affected |
| Wiki and architecture stay in the present tense; Mermaid is valid | `gourd verify` |
| Your build and tests pass | `gourd verify`, using the commands in `.gourd/manifest.yaml` |
| Every agent is wired up | `gourd verify` |

The gates look at which files changed, so they work the same in any language. With CI turned on, GitHub Actions runs the same `gourd verify` on every pull request.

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
| `.gourd/bin/gourd verify` | Your build and tests, then every gate |
| `.gourd/bin/gourd doctor` | Tools on this machine, wiring in this repo, humanizer updates |
| `.gourd/bin/gourd sync` | Re-apply the agent wiring and hooks (once per fresh clone) |
| `.gourd/bin/gourd upgrade` | The setup questions again with your answers selected, then refresh the harness |
| `.gourd/bin/gourd remote <url>` | Add an empty remote as `origin` |
| `create-bittergourd adopt [dir]` | Bring Bittergourd into an existing project, on a branch |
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

The simulation runs every scenario in throwaway folders, with local bare repos as remotes: the wizard (scripted, piped and keyboard), every refusal, the hooks, a full agent task from red to green, upgrades, drift repair, a fresh clone run the way CI runs it, humanizer installs and updates, and adopting existing projects with their own instructions, conventions and hooks. The first run downloads the skills CLI from npm, and a full run takes a few minutes.

| Path | What it is |
| --- | --- |
| `bin/create-bittergourd.mjs` | The wizard |
| `src/` | Prompts, questions, the generator, the starting files, and the scan of existing projects |
| `catalog/core/` | What every project gets: the `gourd` CLI, hooks, skills, guides, templates |
| `catalog/external-skills.yaml` | Skills from other repos that gourd's skills need |
| `test/` | The simulation |
| `docs/` | The [build spec](docs/bittergourd-build-spec.md), decisions and architecture |

Bittergourd has no npm dependencies and needs Node 18+ with npx, and git. Setup calls one pinned tool, `npx skills@1.10.1`, to install humanizer.

## Status

v0.2.0. The loop, the gates, the four agent adapters and adopting existing projects are built and covered by the simulation. Next up is a real agent running a task end to end in a fresh project; the plan is in the [build spec](docs/bittergourd-build-spec.md), and the reasoning is in [docs/adr](docs/adr/).
