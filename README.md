# Bittergourd

Bittergourd is a terminal wizard that turns an empty folder into a project that is production-ready on day 1 and set up for AI-assisted coding.

```
mkdir acme-notes && cd acme-notes
npx create-bittergourd
```

You answer a few questions (name, git remote, web / backend / mobile and their stacks, hosting, analytics, which coding agents you use). Bittergourd then writes the folder structure and a `.gourd/` folder full of instructions: the process as skills, the best practices for each stack you picked as guides, and gates that enforce the rules that matter. It installs no dependencies and generates no app code. Your coding agent creates the code later, following the instructions.

## Humanizer

Wiki and architecture pages are for people, so every project gets the [humanizer](https://github.com/blader/humanizer) skill, and the docs skills run it before any page is called done. Bittergourd doesn't copy humanizer: the wizard fetches it from its repo at setup, commits it into the project at `.gourd/skills/humanizer/`, and pins the commit in `.gourd/manifest.yaml`. When humanizer changes upstream, `gourd skills` and `gourd doctor` say so, and `gourd skills update` pulls the new version as a diff for you to review and commit.

Bitter gourd flattens the blood-sugar curve; Bittergourd flattens the learning curve. Branches, plans, tests first and current docs are the bitter part, and the harness makes them the default.

## What a project gets

```
AGENTS.md, CLAUDE.md          thin pointers into .gourd/
.gourd/
  manifest.yaml               your answers: the single source of truth
  skills/                     gourd-task, gourd-plan, gourd-tdd, gourd-docs, ... and one per stack
  guides/                     writing, testing, git, docs, analytics, and one per stack
  templates/                  plan, ADR, wiki page, architecture, campaign brief
  modules/  e2e/  providers/  how each module builds and tests; hosting and analytics contracts
  bin/gourd                   the harness CLI (verify, docs-check, doctor, sync, add, ...)
  hooks/                      git hooks: no commits on main, conventional commits, gates before push
.github/workflows/gourd.yml   CI runs the same gates
docs/{plans,adr,architecture,wiki,analytics}
engineering/src/<module>/     one empty folder per module, with a README
engineering/e2e/{playwright,maestro}/
engineering/infra/{local,staging,production}/
marketing/{brand,social,campaigns,store-listing}/
```

Only the stacks you pick are installed: a web-only project gets no mobile skills, guides or folders. Skills are linked into each selected agent's own folder (`.claude/skills/`, `.agents/skills/`, `.cursor/skills/`, `.github/skills/`).

## Kotlin mobile skills

Projects with a native Android or Kotlin Multiplatform module get a layered skill set for the architecture they're built on:

| Level | Skills |
| --- | --- |
| 1. Entry | `gourd-mobile-android`, `gourd-mobile-kmp`: the architecture on one page and which skill to use |
| 2. Topics | `gourd-mobile-modules`, `-build-logic`, `-orbit-mvi`, `-domain`, `-testing`, `-coroutines`, `-compose-ui`, `-design-system`, `-navigation`, `-di`, `-data`, `-quality` (each with Android and KMP references) |
| 3. Workflows | `gourd-mobile-new-module`, `-new-screen`, `-new-component` |

The architecture: `core` modules that depend on nothing internal, `middleware` and `feature` modules split into `<name>-api` and `<name>` (an impl never depends on another impl), Orbit MVI, Jetpack Compose / Compose Multiplatform with a design system of atoms, molecules and compounds, one Navigation 3 graph built from per-feature graph providers, Dagger/Hilt on Android and Koin on KMP, coroutines, Turbine. ViewModels depend only on use cases, never on repositories. `gourd verify` enforces the module rules with `assertModuleGraph` and the ViewModel rule with its own `architecture` check.

## How work happens afterwards

Every task follows the same loop, written down in the `gourd-task` skill and enforced where it matters:

1. On a branch, never on `main` (pre-commit hook; Claude Code also blocks edits on `main`).
2. A plan in `docs/plans/<slug>.md` (`gourd verify` fails without one once code changes).
3. Tests first for every code change, UI or not, confirmed red, then code until `gourd verify` is green (`gourd tests-check` fails code changes that come without test changes).
4. Wiki and architecture updated to the current state (`gourd docs-check`), an ADR for significant decisions, the tracking plan for new events (`gourd analytics-check`).
5. The agent suggests a commit message; the person commits.
6. Land through a PR with rebase-and-merge.

`gourd verify` skips a module until its code exists, so a fresh project is green on day 1.

## Commands

| Command | Does |
| --- | --- |
| `npx create-bittergourd [dir]` | Run the wizard in an empty folder |
| `npx create-bittergourd [dir] --config answers.yaml` | Replay answers without prompts |
| `.gourd/bin/gourd verify [--fast]` | Build and test every module, plus all gates |
| `.gourd/bin/gourd docs-check` | Docs changed with the code; present tense; valid Mermaid |
| `.gourd/bin/gourd tests-check` | Tests changed with the code, UI or not, unless the plan says why not |
| `.gourd/bin/gourd analytics-check` | Tracking plan valid; every tracked event listed; no PII |
| `.gourd/bin/gourd architecture-check` | Kotlin mobile: no ViewModel takes or imports a repository, data source or DAO |
| `.gourd/bin/gourd doctor` | Tools on this machine, wiring in this repo, stale guides |
| `.gourd/bin/gourd sync [--check]` | Re-apply AGENTS.md, adapters, skill links, hooks |
| `.gourd/bin/gourd add <web\|backend\|mobile> [name]` | Add a module, asking only its questions |
| `.gourd/bin/gourd remote <url>` | Add an empty remote as origin |
| `.gourd/bin/gourd upgrade` | The setup questions again with your current answers selected: change any, add parts, then everything is re-patched. `--yes` keeps every answer. Your docs, code and `skills/local/` stay |
| `.gourd/bin/gourd skills [update\|restore] [name]` | Skills from other repos: check upstream, pull the latest, or put back the pinned commit |

An answers file looks like this:

```yaml
project:
  name: Acme Notes
remote: git@github.com:acme/notes.git
components: [web, backend, mobile]
web:
  framework: react-vite        # or nextjs
backend:
  database: postgres           # or none
mobile:
  approach: kmp                # or native
  platforms: [android, ios]
  app_id: com.acme.notes
hosting: caddy                 # or none
ci: github                     # or none: checks stay in the local git hooks
analytics: true                # or false, or one tool per kind (crashes: sentry)
agents: [claude, codex]
commit: true                   # create the scaffold commit
push: true                     # push it to origin/main
```

## This repository

| Path | What it is |
| --- | --- |
| `bin/create-bittergourd.mjs` | The wizard: preflight, folder and git checks, questions, generate, day-1 verify, scaffold commit |
| `src/` | Prompts, questions, the generator and the text of the starting files |
| `catalog/core/` | What every project gets: the `gourd` CLI and its libraries, hooks, core skills, guides, templates |
| `catalog/modules/<kind>/` | One folder per module kind: `module.yaml`, `guide.md`, `skill/SKILL.md` |
| `catalog/mobile/skills/` | The Kotlin mobile topic and workflow skills |
| `catalog/e2e/`, `catalog/providers/`, `catalog/guides/` | End-to-end suites, the Caddy hosting provider, shared guides |
| `catalog/external-skills.yaml` | Skills fetched from their own repos at setup (humanizer) |
| `test/simulate.mjs` | End-to-end simulation of the whole tool |
| `test/skill-evals/mobile/` | Evals for the mobile skills: cases, starter apps, grader |
| `docs/` | Plans, decisions and architecture for Bittergourd itself |

Requirements: Node 18+ and git, and network access to GitHub during setup (for humanizer). There are no npm dependencies, at build time or run time.

## Simulation

```
npm test
```

Runs every scenario in throwaway folders with local bare repos as remotes: scripted and piped wizard runs, every refusal (non-empty folder, repo with history, non-empty or unreachable remote, bad answers), the git hooks, the Claude guard, a full agent task loop from red to green, upgrade and `add` on an existing project, drift repair, a fresh clone run the way CI runs it, humanizer updates from a stand-in upstream repo, and one real fetch from github.com/blader/humanizer (skipped when offline).

## Status

v0.1.0 covers phases 0 to 2 of the build spec, plus the skills, guides and adapters of phase 4, reshaped so that Bittergourd ships instructions rather than generated code. Not built yet: `gourd up`, `gourd e2e mobile` (emulator boot and teardown), CI path filters per module, Mermaid CLI validation in CI, deploy automation, branch protection beyond the one `gh` call, and the per-stack research pass (stack guides are marked `status: draft` until then).
