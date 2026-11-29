# Bittergourd — Build Spec

As of Nov 28, 2026. Live, editable version: https://claude.ai/artifact/DV4xBmBBmiaYSS9E4GiPEr (if the two differ, the live doc wins). The Nov 28 changes below are in this copy only until the live doc is updated.

Code: v0.1.0 is on branch `feat/bittergourd` of `kamalpreet11/engineering-continuity-harness`, replacing the old continuity-harness. `npm test` runs the end-to-end simulation (12 scenarios, 183 checks).

## Overview

Bittergourd is a terminal wizard that turns an empty folder into a project that is production-ready on day 1 and set up for AI-assisted coding. You run `npx create-bittergourd`, answer a few questions, and get a repo with environments, docs, CI gates and agent guidance already wired together.

Bittergourd generates no app code and installs no dependencies. The answers decide the folder layout and which best-practice guides and skills go into `.gourd/`. The coding agent creates each module's code later, following those instructions. The one thing the wizard fetches is skills that live in their own repos, starting with humanizer.

It is for two groups: people who are not deeply technical and want a solid foundation without knowing every best practice, and professionals who want their projects ready for coding agents from the first commit.

The name is deliberate. Bitter gourd flattens the blood-sugar curve; Bittergourd flattens the learning curve. Branches, plans, TDD and current docs are the bitter part nobody enjoys, and the harness makes them the default.

**Principles**

- **Agent-agnostic.** All guidance lives in the harness folder. Agent files like AGENTS.md and CLAUDE.md only point to it.
- **Instructions, not code.** The harness ships folders, skills, guides and gates. It installs no dependencies and writes no application code.
- **Gates enforce, skills guide.** Rules that matter are checked by git hooks, CI and the `gourd` CLI, never by prose alone.
- **Extensible.** Surfaces (modules) and services such as hosting and analytics (providers) are plugins, so new stacks and targets can be added without changing the core.
- **User's choice of vendors.** The harness defines contracts and criteria. The user decides where things run and where data goes.
- **Green from day 1.** The generated skeleton passes every gate before the first commit. A module's build and tests join `gourd verify` once its code exists.

## Status at a glance

Most of the shape is decided. Release and landing are still proposals. Each section marks items as **Decided**, **Proposed** (recommended, not yet confirmed) or **Open**.

| Area | Status | Summary |
| --- | --- | --- |
| Name | Decided | Bittergourd, installed with `npx create-bittergourd` |
| What gets generated | Decided | Folders, starting docs and `.gourd/` instructions only; no dependencies, no app code |
| Short command and folder | Proposed | `gourd` CLI and a `.gourd/` folder (used in v0.1) |
| Bootstrap | Decided | Empty folder, `git init`, empty remote checked up front |
| Wizard questions | Decided | Project name, then components; follow-ups only for what's picked |
| Repo layout | Decided | `engineering/`, `marketing/`, `docs/` at the root; tests under `e2e/` |
| Agent integration | Decided | Guidance in `.gourd/`, thin AGENTS.md and CLAUDE.md pointers |
| Skills | Decided | Shipped in the open SKILL.md format |
| Modules and providers | Decided | Plugin model for surfaces, hosting and analytics |
| Web stack | Decided | Both offered: React + Vite or Next.js, chosen in the wizard |
| Backend stack | Decided | TypeScript first; Go, Rust and Spring later |
| Mobile stack | Decided | Native, or KMP + Compose Multiplatform; React Native later |
| E2E testing | Decided | Playwright for web, Maestro for mobile, both headless |
| Hosting | Decided | Self-hosted with Caddy in v1, or none; AWS later |
| Analytics | Decided | Contract and criteria; user picks the destination |
| Task loop | Decided | Branch, plan, TDD, all green, suggest commit, rebase to land |
| Landing mechanics | Proposed | PR with "Rebase and merge" so CI gates main |
| Release process | Proposed | Tags on main, release branch only for hotfixes |
| Wizard language | Proposed | Zero-dependency Node ES modules (built in v0.1; confirm) |
| Human-readable docs | Decided | The humanizer skill (github.com/blader/humanizer) is required in every project; wiki and architecture pages go through it |

## Bootstrap

The wizard starts in an empty folder and assumes the remote repo is empty too. **Decided**, except where marked.

1. **Preflight.** Git is required. Docker, a JDK, Node and Maestro are reported if missing but don't block.
2. **Directory check.** Continue only if the folder is empty (ignoring files like `.DS_Store`). If it already has a harness, point the user to `gourd add`.
3. **Git.** No `.git` → run `git init -b main`. An existing repo is accepted only if it has no commits.
4. **Remote.** Ask for the git URL (skippable; `gourd remote` adds it later) and check it with `git ls-remote`:
   - Unreachable → ask again, with a short hint about SSH keys or tokens.
   - Has refs → stop. The remote isn't empty, and the wizard never force-pushes.
   - Empty → `git remote add origin <url>`.
5. **Questions.** See the next section.
6. **Generate.** Folders, starting docs, `.gourd/`, skills, agent adapters and git hooks.
7. **Day-1 green** (built). `gourd verify` runs on the skeleton: modules without code are skipped, and the plan, docs, analytics and wiring gates pass.
8. **Initial commit** (built). Show `chore: scaffold project (bittergourd vX.Y)` and ask before committing and pushing to `origin/main`. The user is running a tool here, so this doesn't break the "agent never commits" rule.
9. **Lock down** (built). The hooks are installed with the rest of the harness; the scaffold commit and its push skip them (`--no-verify`), since this is the one commit allowed on `main`. If `gh` is available, offer branch protection on `main`: PRs required, linear history, required checks. GitHub can only protect a branch that already exists, so this comes after the push.

## Wizard questions and manifest

The wizard asks only what it needs, and each answer decides which questions come next. **Decided.**

1. **Project name** ("Acme Notes"). The slug `acme-notes` is derived and editable.
2. **Git remote URL.** Checked right away, so a bad URL fails before the rest of the questions.
3. **Components** (multi-select, at least one): Web app, Backend API, Mobile app. Web-only projects are a normal case.
4. **Follow-ups for each component picked:**
   - Web: framework, React + Vite or Next.js.
   - Backend: TypeScript in v1. Go, Rust and Spring are later module kinds. Database: Postgres or none.
   - Mobile: one multi-select of Android (native), iOS (native), or Android + iOS with Kotlin Multiplatform (KMP can't be combined with a native app). App ID (`com.acme.notes`).
5. **Hosting target.** Self-hosted with Caddy, or none. None is the default when the project has no web app or backend, as with a mobile-only project; it installs no hosting skill, guide or provider. A target can be added or removed later with `gourd upgrade`.
6. **CI.** Run the checks on GitHub Actions too? Yes (for CI/CD) writes `.github/workflows/gourd.yml`, which runs `gourd verify` on every pull request; No keeps the checks in the local git hooks only, and the land skill runs the full `gourd verify` before merging instead of waiting for CI. Yes is the default only when the remote is on GitHub. Recorded as `ci: github | none`; `gourd upgrade` adds or removes the workflow when the answer changes.
7. **Analytics.** One yes/no question, with a short note on why it matters. Yes turns on every kind below with the tool decided later, so nobody has to name a vendor on day one; the user and their agent pick tools when the first feature needs them. No leaves analytics off, and the agent adds no tracking until the user turns it on.
8. **Coding agents to support** (multi-select): Claude Code, Codex, Cursor, Copilot. This decides which adapters get installed.
9. **Summary screen.** Every choice and the modules it creates. Confirm, then generate.

The release model is a default, not a question: tags on main.

**The manifest.** Every answer is saved to `.gourd/manifest.yaml`, which is committed and is the single source of truth. `gourd upgrade` runs the wizard again with the manifest's answers selected, so any decision can be changed and everything is re-patched; enter keeps an answer, `--yes` keeps them all (and is what runs without a terminal). Parts can be added there but not removed, and an existing part keeps its stack. Changes are listed before anything is written.

**New settings and breaking changes.** A manifest from an older version lacks the settings added since. Upgrade fills each one in from the project as it is, never from today's default, and says so: a project with a GitHub workflow gets `ci: github`. Each new setting or breaking change adds one rule to that step, so upgrading never quietly changes what a project does. `create-bittergourd --config answers.yaml` replays the answers without prompts, which also lets the wizard test itself. `gourd add mobile` on a web-only project asks only the mobile follow-ups.

## Repository layout

The root is grouped by function, and repo-wide config stays at the root where tools look for it. **Decided.**

```
/
├─ AGENTS.md, CLAUDE.md          thin pointers into .gourd/
├─ .gourd/                       harness: manifest, skills, gates, modules, adapters
├─ .github/workflows/            CI (GitHub only reads it from the root)
├─ docs/
│   ├─ plans/                    one plan per task
│   ├─ adr/                      decision records
│   ├─ architecture/             current system design
│   ├─ wiki/                     human-facing guides
│   └─ analytics/events.yaml     tracking plan
├─ engineering/
│   ├─ src/{web,backend,mobile}/ one folder per module, empty until its first task
│   ├─ e2e/{playwright,maestro}/ end-to-end tests
│   └─ infra/{local,staging,production}/
└─ marketing/
    ├─ brand/                    logo, colours, voice
    ├─ social/                   channels, calendar, post drafts
    ├─ campaigns/<name>/         brief, creatives, results
    └─ store-listing/            app store copy and screenshots
```

- **Social goes under marketing.** It's a channel, like ads.
- **Anything CI builds or deploys counts as code.** A landing page lives in `engineering/src/`, even if marketing owns the copy.
- **Unit and integration tests stay inside their module** (for example `src/test/` for Gradle, `*.test.ts` for TypeScript). `e2e/` holds only cross-surface tests.
- **Each area can have its own AGENTS.md pointer** (rules for engineering, brand voice for marketing), so an agent working in a folder picks up the rules for that folder.
- **CI uses path filters,** so a marketing change doesn't trigger a mobile build (not built in v0.1).
- **Large media** (raw video, design source files) goes in Git LFS or outside the repo.

## Agent-agnostic harness

Everything the agent follows lives in `.gourd/`. Agent-specific files only point to it. **Decided**, with the folder layout **proposed** (built as below in v0.1).

```
.gourd/
├─ manifest.yaml   modules, providers, envs, harness version
├─ skills/         gourd-* skills (SKILL.md format); local/ is user-owned; INDEX.md lists them
├─ guides/         standards: writing, testing, git, docs, per-stack guides
├─ templates/      plan, ADR, wiki page, architecture, campaign brief
├─ modules/        module kinds (web-react-vite, backend-ts, mobile-kmp, …)
├─ e2e/            end-to-end suites (playwright, maestro)
├─ providers/      hosting contract and analytics destinations
├─ bin/            gourd CLI and gate scripts
└─ hooks/          git hooks, installed via core.hooksPath
```

Adapters are code in `gourd sync` rather than a folder: each selected agent gets its skill links and its own config.

**Agent integration.** AGENTS.md holds one managed block:

```
<!-- gourd:begin -->
Before any task, read .gourd/skills/gourd-task/SKILL.md and follow it.
Run `.gourd/bin/gourd verify` before saying work is done.
All skills are listed in .gourd/skills/INDEX.md.
<!-- gourd:end -->
```

CLAUDE.md contains only `@AGENTS.md`, because Claude Code doesn't read AGENTS.md on its own. Everything outside the markers belongs to the user and is never touched on re-runs.

**Gates enforce, skills guide.** Any rule that matters is checked by something the agent can't skip:

- **Git hooks:** pre-commit blocks commits on `main`; commit-msg enforces Conventional Commits; pre-push blocks pushes to `main` and runs `gourd verify --fast`.
- **The tests gate:** module code that changes without any test changing fails `gourd verify`, for UI and non-UI work alike, unless the plan sets `tests: not-affected` with a `tests_reason`. In CI the branch name (and so the plan) comes from `GOURD_BRANCH` / `GITHUB_HEAD_REF`.
- **CI (opt-in):** with `ci: github`, `gourd verify` runs on every PR and on main: build, unit tests, E2E, plan, docs and tracking-plan checks. Without it, the same checks run in the local hooks.
- **The `gourd` CLI:** `verify`, `docs-check`, `analytics-check`, `doctor`, `sync`, `remote`, `add`, `upgrade`.

**Adapters** add agent-specific extras that call the same gates: a Claude Code PreToolUse hook that blocks edits on `main` before they happen (plus "ask" permissions for `git commit` and `git push`), a Cursor rule, Copilot instructions, and links from each agent's skills folder into `.gourd/skills/`. Only the Claude adapter's hook has been exercised (by simulated payloads); the other agents' folders follow their documented locations and are untested against the real tools.

**Known limit:** an agent-neutral harness can't stop an agent editing files while on `main`, only a commit from there. The user commits, so this is enough as the hard gate, and adapters add the earlier check where the agent supports it.

## Skills

The harness ships its process as skills in the open SKILL.md format, which Claude Code, Codex, Cursor, Copilot and many other agents read. **Decided**, and the list below is built in v0.1.

- **Skills are the workflows.** There is no separate workflows folder. An agent without skill support reads the same files through the AGENTS.md pointer and `skills/INDEX.md`.
- **Each skill ends at a gate.** For example, `gourd-tdd` finishes by running `gourd verify`, so the agent can't call a step done until the gate passes.
- **Descriptions are triggers.** "Use when starting any coding task…" rather than a topic name. Vague descriptions are the main reason agents drift off the process in long sessions.

| Skill | Fires when |
| --- | --- |
| `gourd-task` | Any new task starts. Checks the branch and routes to the next step. |
| `gourd-plan` | There's no plan in `docs/plans/`. Writes one from the template with acceptance criteria and a test list. |
| `gourd-tdd` | Implementing any code, UI or not. Red first, then green, with `gourd verify` as the bar; a table names the first test for each kind of change. |
| `gourd-e2e` | The task touches UI. Maestro and Playwright conventions: tags, env vars, test IDs. |
| `gourd-docs` | Code has changed. Updates the wiki and architecture to current state, with Mermaid and the writing rules. |
| `gourd-adr` | A decision is architecturally significant. New ADR, superseding rather than editing old ones. |
| `gourd-analytics` | A task adds behaviour users can see. Updates the tracking plan, events and tests together. |
| `gourd-land` | Work is committed. Rebase, PR, checks green, rebase-merge. |
| `gourd-release` | Shipping. Tags, changelog, mobile train, hotfix branch. |
| `gourd-module` | Adding a surface. Wraps `gourd add` and updates the docs. |
| `gourd-campaign` | Marketing work. Campaign briefs and social posts in the brand voice. |
| `gourd-<kind>` | Working in a module of that kind, including creating its code the first time. One per module kind in the project. |
| `gourd-hosting-caddy` | Deploying, rolling back, health, logs on the self-hosted target. |

**Distribution.** `.gourd/skills/` is the single source. Each adapter links it into its agent's folder (`.claude/skills/`, `.agents/skills/`, `.cursor/skills/`, `.github/skills/`). `gourd sync` refreshes the links, and `gourd verify` (so CI) fails if a link is missing or wrong.

**Ownership.** `gourd upgrade` replaces the managed `gourd-*` skills. `.gourd/skills/local/` belongs to the user and is never touched; its skills are linked for each agent too. The manifest records the harness version, so `gourd doctor` can flag stale guidance.

**Humanizer (required).** Wiki and architecture pages are written for people, so they must not read like a machine wrote them. Every project gets the [humanizer](https://github.com/blader/humanizer) skill, linked to its repo rather than copied into Bittergourd:

- The wizard fetches it at setup into `.gourd/skills/humanizer/` (its `SKILL.md` and `LICENSE`) and pins the commit in the manifest under `skills`. The files are committed with the project, so clones, CI and every agent have it.
- `gourd skills` shows whether upstream has new commits, and so does `gourd doctor`. `gourd skills update` pulls them in as a diff the user reviews and commits. `gourd skills restore` puts back the pinned commit.
- `gourd-docs` ends by running humanizer over every wiki and architecture page it touched, and `docs/AGENTS.md` says the same to any agent working in `docs/`. Marketing copy and release notes go through it too.
- `gourd verify` fails if the skill is missing. No gate can prove a page was humanized; the skill instructions carry that part.
- The same mechanism takes other skills from other repos: list them under `skills:` in the answers file. `catalog/external-skills.yaml` holds the required ones.

## Modules and providers

Bittergourd grows through two kinds of plugins, and the core never changes when one is added. **Decided**, with the file format built as below.

**Modules** are surfaces of the product. Each module kind is a folder in the package's `catalog/modules/<kind>/` with `module.yaml`, `guide.md` and `skill/SKILL.md`; the project gets the ones it uses in `.gourd/modules/`, `.gourd/guides/` and `.gourd/skills/`:

```yaml
kind: mobile-android
component: mobile
detect: settings.gradle.kts      # the module has code once this file exists
commands:
  build: ./gradlew assembleLocalDebug
  test: ./gradlew testLocalDebugUnitTest
envs: [local, staging, production]
guide: guides/mobile-android.md
skill: gourd-mobile-android
```

- `gourd verify` loops over every module in the manifest, skips it until `detect` exists, then runs its build and test commands. The gates never need updating for a new module.
- One kind can be used more than once: `gourd add backend payments` creates a second backend at `engineering/src/payments/`.
- A new kind is just a new folder (plus its mapping from the wizard's answers).

| Module kind | v1 | Later |
| --- | --- | --- |
| Web | React + Vite, Next.js | |
| Backend | TypeScript | Go, Rust, Spring Boot (Kotlin) |
| Mobile | Native Android, native iOS, KMP + Compose Multiplatform | React Native |
| Marketing | Folders and skills | |

**Providers** fill a service slot. The harness owns the contract; the user picks the provider.

| Slot | v1 | Later |
| --- | --- | --- |
| Hosting | Self-hosted: Docker Compose + Caddy on the user's own server | AWS (Floci locally), GCP, others |
| Analytics | Any destination the user names, or "decide later" | More adapters |

## Environments and testing

Three environments, one E2E suite per surface, and every run headless by default. **Decided**, with CI details **proposed**.

| Environment | What runs there | E2E |
| --- | --- | --- |
| Local | Backend and database in Docker Compose (`gourd up`, not built yet); emulator or browser on the dev machine | Before every "done" |
| Staging | Mirrors production, with seeded test data | After each merge to `main`; gates promotion to production |
| Production | Only builds that already passed staging | Smoke checks after deploy |

**Config and secrets.** Commit `.example` env files only. Real secrets go in the CI secret store and on the server. Mobile builds have one flavour per environment, each with its own app ID, so all three install side by side.

**Web: Playwright.**

- Headless by default; `--headed` or `--ui` only for local debugging.
- `baseURL` comes from an env var, so the same tests run against local or staging.
- Record a trace on the first retry.

**Mobile: Maestro.**

- The flows are shared across environments, and the target is passed in with `-e API_URL=…`. Flows are tagged `smoke` or `regression`.
- The project AVD is `gourd_<slug>`, with the image that matches the host chip (arm64-v8a on Apple Silicon). Hardware acceleration through Hypervisor.framework is automatic.
- Headless boot: `emulator -avd gourd_<slug> -no-window -no-audio -no-boot-anim -gpu swiftshader_indirect`. Try `-gpu host` for speed, and keep it if it's stable.
- `gourd e2e mobile` (not built yet) boots or reuses the emulator, waits for boot to finish, installs the build, runs Maestro and shuts the emulator down. Until then the Maestro guide gives these steps to the agent.
- `gourd doctor` runs `emulator -accel-check`, so a missing hypervisor shows up before a test hangs.
- iOS simulators also run headless (`simctl boot`), but need a macOS machine.

**CI** (proposed).

- Before merge: E2E runs against an ephemeral local stack inside CI. After merge: E2E runs against staging.
- Android emulators run on Ubuntu x86 runners with KVM enabled. GitHub's macOS arm64 runners and its Linux ARM runners can't do hardware-accelerated emulation.
- Local runs use arm64 images and CI uses x86_64 images, so apps that ship native libraries must build both ABIs.

## Engineering task loop

Every task follows the same loop, and nothing reaches `main` until every module builds, all tests pass and the docs match the code. **Decided.**

```mermaid
flowchart LR
    A[Start task<br/>gourd-task skill] --> B[On a branch<br/>never on main]
    B --> C[Plan ready<br/>write if missing]
    C --> D[Tests first<br/>for all code; E2E too if UI]
    D --> E[Confirm red<br/>tests fail first]
    E --> F[Implement<br/>make tests pass]
    F --> G{Verify green?}
    G -- no: fix and rerun --> F
    G -- yes --> H[Update docs<br/>wiki, arch, ADR]
    H --> I[Commit needed<br/>user commits]
    I --> J[Land on main<br/>PR, rebase-merge]
```

1. **On a branch.** The agent checks first; the pre-commit hook blocks commits on `main`.
2. **Plan ready.** If the user gave a plan, use it. Otherwise write one in `docs/plans/` with acceptance criteria, a test list and the analytics events.
3. **Tests first, for every code change.** Write the tests from the plan's test list before the code, whatever the work is: unit tests for rules and use cases, integration tests for endpoints, databases and HTTP, a migration test for schema changes, and a reproducing test for a bug fix. For UI work, also write the Maestro or Playwright flow first. Run them and confirm they fail for the expected reason. `gourd verify` fails a change that touches code without touching tests, unless the plan sets `tests: not-affected` with a reason.
4. **Implement** until `gourd verify` passes: every module builds, and the unit and E2E tests pass locally.
5. **Update docs:** wiki and architecture to the current state, a new ADR if a significant decision was made, and the tracking plan if events changed.
6. **Suggest the commit.** Say the code is ready and needs committing, and suggest a message. Never offer to commit.
7. **Land** after the user commits, by rebasing onto `main` (proposed: through a PR with "Rebase and merge", so CI still gates `main`).

The first task in a module whose folder is empty also creates the module's code, following its `gourd-<kind>` skill.

## Documentation rules

The docs always describe the system as it is now, written for humans. **Decided**, with the ADR split **proposed**.

| Doc | Lives in | Rule |
| --- | --- | --- |
| Plan | `docs/plans/<slug>.md` | One per task, with acceptance criteria, a test list covering every criterion (UI or not) and the analytics events |
| Wiki | `docs/wiki/` | For humans: getting started, environments, running tests, release. Present tense only |
| Architecture | `docs/architecture/` | Current system design, with Mermaid diagrams. Present tense only |
| ADR | `docs/adr/` | The one place for "why". Never edited; a new ADR supersedes an old one |

- **No historical reasoning** in the wiki or architecture docs. ADRs are history by nature, so they hold the reasons and the rest stays current. `gourd docs-check` flags history phrasing ("previously", "we used to", …) in these folders; a line can opt out with `<!-- gourd:allow-history -->`.
- **Writing rules** from `guides/writing.md` (humanizer-style) apply to every human-facing doc.
- **Mermaid diagrams** are linted by `gourd docs-check` (each block starts with a diagram type). Full validation with the Mermaid CLI in CI is not built yet.
- **Freshness gate.** `gourd docs-check` fails a change that touches a module without updating `docs/wiki`, `docs/architecture` or `docs/adr`, unless the plan marks `docs: not-affected`.

## Hosting contract

Where the project runs is the user's call. The harness defines what every hosting target must provide. **Decided.**

| Operation | Meaning |
| --- | --- |
| `local` | What the local environment looks like for this target |
| `deploy <env>` | Ship a built artifact to staging or production |
| `rollback <env>` | Return to the previous release |
| `health <env>` | Check that the deployed system is up |
| `logs <env>` | Read recent logs |
| `secrets` | Where secrets come from for each environment |

**v1: self-hosted with Caddy.** Docker Compose services behind Caddy, which handles routing and TLS, on a server the user controls. Staging and production can share a box under different hostnames or use separate boxes; the user decides. In v0.1 this is a contract file, a guide and a skill; the deploy automation itself is phase 6.

**Later: AWS.** Floci, an open-source local AWS emulator, covers the AWS target's local environment, and staging and production deploy to real AWS. How the AWS resources are defined (Terraform/OpenTofu or CDK) is open.

**Build once, promote.** The artifact that passed staging is the one that goes to production. Production never gets a fresh build.

## Analytics contract

The harness defines what good analytics looks like. The user decides where the data goes, and can choose "decide later". **Decided.**

**Kinds of analytics**, all turned on by the wizard's yes, each with its own destination (`later` until a tool is chosen):

| Kind | Covers |
| --- | --- |
| Product events | What users do in the app |
| Traffic | Page views, sources, referrers |
| Crashes and errors | Crash reports and handled errors |
| Performance | App start time, web vitals, API latency |
| Marketing attribution | UTM tags and campaign conversions |

**Rules, whatever the destination:**

- **One tracking plan.** `docs/analytics/events.yaml` lists every event with its purpose, owner, properties, types and a PII flag.
- **One naming convention.** Events are `object_action` in snake_case (`list_created`). Every event carries `env`, `platform`, `app_version` and an anonymous ID.
- **One internal API.** Code calls only `analytics.track()`. Provider adapters sit behind it, and an event can go to more than one destination.
- **Safe defaults per environment.** Local writes events to a file (`.gourd/local/events.jsonl`), staging goes to a separate destination or nowhere, and only production sends real data.
- **Gates (built).** An event tracked in code but missing from the plan fails the build, and so do a badly named event and a property flagged as PII.
- **Analytics is tested.** Plans list the events a feature must emit as acceptance criteria. E2E tests check the local event file for them.
- **Consent first.** Nothing is tracked before the user opts in, which GDPR and Quebec's Law 25 both require.
- **UTM convention.** One naming scheme for campaign links, shared with marketing.

With "decide later", events still go to the local file, so the instrumentation is ready whenever a destination is chosen.

## Marketing

Marketing covers social media and ad campaigns. The harness's role is thin: structure, skills and one link to analytics. **Decided** in scope; details come later.

- **Folders:** `brand/`, `social/`, `campaigns/<name>/` and `store-listing/` (mobile projects only).
- **Skill:** `gourd-campaign` drafts posts in the brand voice and writes campaign briefs from a template.
- **Analytics link:** the UTM convention in `guides/marketing.md` tags ad and social traffic by campaign before it reaches analytics.
- **Open:** whether non-technical team members will work in git, or keep their work in other tools and link to it from here.

## Release process

The proposal is trunk-based releases with tags on `main`, plus a release branch only when a hotfix needs one. **Proposed**, waiting for confirmation. The `gourd-release` skill already describes it and says it's a proposal.

- **Landing.** Branch → PR → checks green (CI when enabled, otherwise a full local `gourd verify`) → "Rebase and merge". History stays linear.
- **Tags per surface:** `web/v1.2.0`, `backend/v2.3.0`, `mobile/v1.4.0`. Mobile releases on a slower cadence than web and backend.
- **Web and backend:** every merge to `main` deploys to staging. Pushing a tag promotes that same build to production.
- **Mobile:** a release train every two weeks or so. Staging builds go to TestFlight or the Play internal track; production uses a staged rollout.
- **Hotfixes:** cut `release/x.y` from the tag only when a shipped version needs a patch and `main` has moved on. Store review lag is the usual reason.
- **Changelog:** conventional commits, with release-please or git-cliff generating release notes.
- **Feature flags** separate deploying from releasing. Any flag system works; the analytics provider may already offer one.
- **Backward-compatible APIs,** because old mobile versions stay installed for a long time.

## Open questions

These need an answer before the phase that depends on them starts.

- [ ] **Wizard language.** v0.1 is zero-dependency Node ES modules with line-based prompts (no `@clack/prompts`). Confirm, or pick a Go binary.
- [ ] **Automatic skill updates.** Today an update is pulled with `gourd skills update`. A scheduled CI job could open a PR whenever humanizer changes upstream.
- [ ] **Short command and folder.** Confirm `gourd` and `.gourd/` (used in v0.1).
- [x] **Web framework.** Both are offered; the wizard asks.
- [ ] **Landing and release.** Confirm PR rebase-merge, tags on `main` and lazy release branches. Needed for phase 7.
- [ ] **ADR split.** Confirm that ADRs are the only place for reasoning. Needed for phase 4.
- [ ] **AWS infrastructure as code.** Terraform/OpenTofu or CDK. Needed when the AWS provider is built.
- [ ] **Marketing in git.** Will non-technical team members work in the repo? Needed for phase 9.
- [ ] **Best-practice research.** Scope and timing for the per-stack research pass. The v0.1 stack guides are drafts (`status: draft`) written without that pass.
- [ ] **Continuity-harness features.** Port any of the old harness's extras that the spec doesn't include: plan locking once resolved, the knowledge-accounting gate, tiered shell permissions, the no-attribution commit rule?

## Build plan

Ten phases, each ending in something that works end to end. Web and backend come before mobile because they're the fastest to get green, and the CI for them is cheaper.

### Phase 0: Foundations — done in v0.1

- [x] Create the Bittergourd repo and the CLI skeleton (`create-bittergourd` and `gourd`)
- [x] Define the `manifest.yaml` schema
- [x] Define the `module.yaml` and provider contract formats
- [x] **Done when** `create-bittergourd --config answers.yaml` writes a valid manifest

### Phase 1: Bootstrap and wizard — done in v0.1

- [x] Preflight checks and the empty-folder check
- [x] `git init -b main`, remote prompt and the `git ls-remote` emptiness check
- [x] Project name, components, follow-ups, hosting, analytics and agent questions
- [x] Summary screen and confirm
- [x] **Done when** an empty folder becomes a git repo with a remote and a manifest

### Phase 2: Core harness — done in v0.1

- [x] `.gourd/` layout and the AGENTS.md and CLAUDE.md managed blocks
- [x] Git hooks: block commits on `main`, conventional commits, block pushes to `main`, fast pre-push checks
- [x] `gourd verify`, `docs-check`, `tests-check`, `analytics-check` and `doctor`
- [x] Templates for plans, ADRs, wiki pages, architecture docs and campaign briefs
- [x] **Done when** a project with no module code passes `gourd verify`

### Phase 3: First modules (web and backend) — instructions done

- [x] TypeScript backend module kind: `module.yaml`, guide, skill (Postgres guide when picked)
- [x] Web module kinds: React + Vite and Next.js
- [x] Playwright conventions and setup steps, and the GitHub Actions workflow running `gourd verify`
- [x] Day-1 green, the scaffold commit and push; branch protection through `gh` (untested against GitHub)
- [ ] **Done when** an agent creates a web + backend project's code from the skills and it's green locally and in CI

### Phase 4: Skills and adapters — mostly done

- [x] `gourd-task`, `gourd-plan`, `gourd-tdd`, `gourd-e2e`, `gourd-docs`, `gourd-adr`, `gourd-land`, plus release, module, analytics, campaign and hosting skills
- [x] Humanizer fetched from its repo at setup, pinned, required, and run by `gourd-docs`; `gourd skills` to check and update
- [x] Adapters for Claude Code, Codex, Cursor and Copilot, plus `gourd sync`
- [ ] **Done when** a real agent finishes a sample task by following the whole loop (the simulation scripts the loop's steps; no live agent has run it yet)

### Phase 5: Mobile — instructions done

- [x] Native Android, native iOS, and KMP + Compose Multiplatform module kinds (guides and skills)
- [x] Layered Kotlin mobile skills (ADR 0004): entry skills per kind; topic skills for modules (core / middleware / feature, -api and impl), build logic, Orbit MVI, testing (orbit-test, Turbine, coroutines-test), coroutines, Compose UI, design system (tokens, atoms, molecules, compounds), Navigation 3 graph providers, Dagger/Hilt and Koin, data, quality; workflows for new module, screen and component
- [x] Module rules enforced with modules-graph-assert through `./gradlew unitTests assertModuleGraph` in `gourd verify`
- [x] ViewModels consume use cases, never repositories (ADR 0005): `gourd-mobile-domain` skill, and an `architecture` gate in `gourd verify` that fails a ViewModel taking or importing a `*Repository`, `*DataSource` or `*Dao`
- [x] Skill evals in `test/skill-evals/mobile/`
- [x] Maestro conventions, the project AVD and headless boot steps in the guide
- [ ] `gourd e2e mobile`
- [ ] CI on Ubuntu x86 with KVM
- [ ] **Done when** a fresh mobile project is green locally and in CI

### Phase 6: Hosting (self-hosted with Caddy)

- [x] Hosting contract, guide and skill
- [ ] Deploy, rollback, health, logs and secrets automation for staging and production
- [ ] Merging to `main` deploys to staging and runs E2E against it
- [ ] **Done when** a merge reaches staging and passes E2E there

### Phase 7: Release

- [ ] Per-surface tags, promoting builds to production, changelog generation
- [ ] Mobile release train and the hotfix-branch flow
- [x] `gourd-release` skill (describes the proposed process)
- [ ] **Done when** pushing a tag promotes the staging build to production

### Phase 8: Analytics

- [x] Tracking-plan schema and its gates
- [x] `gourd-analytics` skill and the wrapper design in `guides/analytics.md`
- [ ] First provider adapters
- [ ] **Done when** an E2E test asserts that a feature's events fired

### Phase 9: Marketing

- [x] Marketing folders, the `gourd-campaign` skill and the UTM convention
- [ ] **Done when** a campaign brief and its UTM links can be generated

### Ongoing: best-practice research

Research each stack before relying on its module, and turn the findings into that module's guide and skill content. Each guide pins versions and has a "last verified" date, so `gourd doctor` can flag stale guidance. The v0.1 guides carry `status: draft` until this pass is done.

- [ ] TypeScript backend and web
- [ ] Android, iOS, and KMP + Compose Multiplatform
- [ ] Docker, Caddy, CI, security and observability

### Later

- [ ] AWS hosting provider, with Floci for local
- [ ] Go, Rust and Spring Boot backend modules
- [ ] React Native mobile module
- [ ] More analytics adapters
