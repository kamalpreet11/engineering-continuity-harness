---
name: gourd-adopt
description: "Use when .gourd/manifest.yaml has `adoption: pending`, or when asked to adopt Bittergourd in an existing project. Moves the project fully to Bittergourd's folders and process, keeps its knowledge, and ends at `gourd adopt finish`."
---

# Adopt Bittergourd

Bittergourd was just installed in an existing project, on the branch `chore/adopt-bittergourd`. The owner has been told only to run this skill: you explain the rest as you go, in plain words. Your job is to move the project over, so that afterwards it works exactly like a project Bittergourd created. Its process is replaced by gourd's. Its knowledge is kept.

Work on `chore/adopt-bittergourd`. Don't commit or push; the owner does. Until you finish, gourd's git hooks are off and the project's own hooks still run.

## 1. Read everything

Start with `.gourd/bin/gourd adopt status`. It lists what still has the old shape. Then read, in full:

- `CLAUDE.md` and every file it imports (`@path`), `AGENTS.md`, nested `CLAUDE.md` and `AGENTS.md` files, `GEMINI.md`, `.cursorrules`, `.cursor/rules/`, `.github/copilot-instructions.md`, `.github/instructions/`.
- `.claude/`: settings (hooks, `plansDirectory`, permissions), commands, agents, hook scripts, skills.
- Git hooks: the folder `core.hooksPath` points to, `.githooks/`, `.husky/`, `.pre-commit-config.yaml`, lefthook config, `.git/hooks/`, and the `package.json` scripts that install them.
- Commit rules (commitlint), the PR template, CI workflows.
- The docs: plans, decisions, architecture notes, guides, wherever they are.

Never copy a secret, token, password or test credential anywhere. If an instruction file has one, list it in the plan for the owner, and leave that line where it is. Removing and rotating it is their call.

## 2. Sort every rule

Put each rule or paragraph in one of these groups.

| Group | What it covers | What happens |
| --- | --- | --- |
| **Process** | Branching, where plans live and how they're named, test workflow, commit format, who commits, review and merge, how docs are kept, which tool or command to use for a step | gourd's process replaces it. Drop it. |
| **Process, beyond gourd** | A process rule gourd doesn't cover and doesn't contradict ("run the UI tests before every PR", "never commit `.env`") | Keep it as a project rule in `AGENTS.md`. |
| **Conflict** | A process rule that contradicts gourd's | Ask the owner. Switching to gourd is the default. |
| **Knowledge** | Architecture, module layout, domain terms, coding standards, libraries to use or avoid, setup, commands, gotchas, links to org docs | Keep it word for word, and move it (step 4). |

The usual conflicts:

- Committing straight to `main`. gourd blocks it; work lands through pull requests.
- The agent commits on its own. With gourd, the person commits.
- Commit messages in another style. gourd checks Conventional Commits.
- A command, skill or agent that does a gourd step its own way (a `/plan` command, a TDD skill). Ask whether to remove it. If it does more than gourd's step, the extra part is a project rule.
- A doc system with its own rules (an index rebuilt by a hook, "promises" a hook enforces). gourd keeps docs current through `gourd-docs` and the docs gate.

Commands, agents and skills that are project tooling rather than process (deploy, release, database, a domain helper) stay where they are.

## 3. Write the plan and ask

Write `docs/plans/adopt-bittergourd.md` from `.gourd/templates/plan.md`, with this frontmatter:

```yaml
status: created
branch: chore/adopt-bittergourd
tests: not-affected
tests_reason: Moves instructions, docs and hooks to Bittergourd's layout; no behaviour changes.
```

In the plan, list every file you read with its verdict and destination, every conflict, every check a hook runs and where it goes, and any secrets you found. Its `## Wiki` section lists the pages the move creates under `docs/wiki/` and `docs/architecture/`. A folder that arrives whole can be one line: `` - create `docs/architecture/`: moved from docs/concepts. ``

Then ask the owner everything in one message, in plain words, and wait for the answers before moving anything:

- Each conflict, with what gourd would do instead.
- **Coding agents:** "Which coding agents does your team use here: Claude Code, Codex, Cursor, GitHub Copilot?" The wizard guessed from the files in the repo; say what it guessed.
- **CI:** "Is this project on GitHub, and should every pull request run the same checks there before it can merge?" Yes means a GitHub Actions workflow is added. No means the checks run only on each person's machine, before every push.

Put the answers in `.gourd/manifest.yaml`: `agents` (a list of `claude`, `codex`, `cursor`, `copilot`) and `ci` (`github` or `none`). If either changed, run `.gourd/bin/gourd upgrade --yes` to apply them.

## 4. Move

Use `git mv` for every move, so history follows the file.

| What | Goes to |
| --- | --- |
| Rules and knowledge agents need on every task | `AGENTS.md`, below the gourd block, under headings of your choice |
| Knowledge about one folder or module | `AGENTS.md` in that folder, with `CLAUDE.md` beside it containing only `@AGENTS.md` |
| How the system is built | `docs/architecture/` (a root `ARCHITECTURE.md` becomes `docs/architecture/overview.md`) |
| How to set up, run and operate it | `docs/wiki/` |
| Decisions and their reasons | `docs/adr/`, as `NNNN-title.md`. Keep existing numbers; number unnumbered ones by date |
| Plans | `docs/plans/`, keeping their names. Each gets a `status:` (see gourd-plan): map the old lifecycle where there is one (abandoned or dropped becomes `rejected` with a `rejected_reason`). Ask the owner about any plan whose outcome you can't tell |
| `CLAUDE.md` | Only the gourd block (`@AGENTS.md`) |
| Cursor, Copilot and other tools' rule files | Their content moves to `AGENTS.md`; the files go, except gourd's own |

Then:

- Search the whole repo for every old path you moved (code comments, READMEs, CI, scripts, settings) and fix the links. Set `plansDirectory` in `.claude/settings.json` to `docs/plans`, or remove it.
- If the project has no architecture doc, write `docs/architecture/overview.md` from what you read and the code, with the **gourd-docs** skill. Wiki and architecture pages describe the present: move any history into an ADR.
- If the project has wiki pages but no `docs/wiki/README.md`, write one that introduces the project and links every page.
- Tell the owner that a wiki audit (the audit in **gourd-docs**) is the next step once adoption is finished: it finds what the wiki is missing or gets wrong, and gives each page its `covers`.
- Add an ADR, numbered after the existing ones, recording that the project adopted Bittergourd and the conflicts the owner decided.

## 5. Hooks and commands

For each git hook the project runs, list what it does:

- Lint, format checks, type checks, tests, builds: put them in `commands.build` or `commands.test` in `.gourd/manifest.yaml` (join several with `&&`). `gourd verify` runs them before every push and in CI.
- Branch and commit-format rules: gourd's hooks replace them.
- Anything gourd can't express (a rule about commit trailers, say): write it in `AGENTS.md` as a project rule, and tell the owner it's no longer enforced by a hook.

Then remove the hooks: the hooks folder, the hook tool's config and its install step (a `prepare` script, say), and hooks in `.git/hooks/`. Don't unset `core.hooksPath`; finishing sets it.

Set `commands.build` and `commands.test` even when the project had no hooks. Run them: they must pass today. If the tests already fail on `main`, tell the owner and don't fix code on this branch.

## 6. Finish

1. Run `.gourd/bin/gourd adopt status` until it lists nothing. If it flags something that isn't process (a `documents/` folder of contracts, say), ask the owner. If they want it kept, pass it to finish with `--keep <path>`.
2. Run `.gourd/bin/gourd adopt finish` (with any `--keep` paths). It checks again, clears `adoption: pending`, turns on gourd's hooks, removes this skill and runs `gourd verify`, which must pass.
3. Hand over to the owner: what moved where, what was dropped, the conflicts they decided, any checks no longer enforced by a hook, and any secrets to deal with. Suggest the commit message `chore: adopt bittergourd`. They commit, open a pull request and merge it. After the merge, everyone runs `.gourd/bin/gourd sync` once in their clone to turn the hooks on.

## Gate

The adoption is done when `gourd adopt finish` passes. Until then, don't start other work in this project.
