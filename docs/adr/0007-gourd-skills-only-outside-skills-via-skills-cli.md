---
status: accepted
date: 2026-12-07
supersedes: 0003
---

# 0007. Only gourd's own skills in .gourd; outside skills installed with the skills CLI

## Context

Bittergourd's job is the engineering process for AI-assisted work: branch, plan, test first, keep docs current, land. In v0.1, `.gourd/skills/` held three kinds of skill:

- the process skills
- humanizer, copied in from its repo by Bittergourd's own downloader
- a `local/` folder for the person's own skills

v0.1 also shipped short skills for React + Vite, Next.js, the TypeScript backend, native iOS and Caddy hosting. They were drafted without research, and community skills cover the same ground.

A common installer for skills exists: the `skills` CLI (`npx skills`). It installs into the agents' own folders, pins each skill to an upstream commit in `skills-lock.json`, and has `check`, `update` and `install` (restore from the lock).

## Options

1. **Keep v0.1.** `.gourd/skills/` holds everything, and Bittergourd maintains its own downloader and update commands.
2. **Install outside skills with the skills CLI, outside `.gourd/`.** `.gourd/skills/` holds only Bittergourd's own skills. A skill from another repo is installed only when a gourd skill depends on it.

## Decision

Option 2.

`.gourd/skills/` holds only `gourd-*` skills: the process skills, and stack skills that carry house rules, which today means the Kotlin mobile architecture for native Android and KMP. The web, backend, iOS and Caddy skills are removed. Their module kinds, guides and the hosting contract stay, so `gourd verify` still builds and tests those modules.

`catalog/external-skills.yaml` lists the outside skills a gourd skill needs, each with the skill that needs it. Today that's humanizer, for `gourd-docs`. Setup and upgrade run `npx skills@1.10.1 add <source> --skill <name> -a universal <agents> -y`, so the skill lands in `.agents/skills/<name>/`, which Codex, Cursor and Copilot read directly, and Claude Code gets a link from `.claude/skills/<name>`. `skills-lock.json` and the installed files are committed, so clones and CI need no install step.

`gourd verify` (wiring) fails when a required skill is missing from the lock, from `.agents/skills/`, or from a selected agent's folder. `gourd doctor` compares the pinned commit with upstream and names the `npx skills update` command. `gourd sync` restores a missing skill from the lock at its pinned commit.

Skills a person installs for themselves aren't Bittergourd's concern: `gourd` doesn't list, link or check them, and `.gourd/skills/local/` is gone. So are the manifest's `skills:` list, Bittergourd's downloader and the `gourd skills` command.

This narrows ADR 0002. The package still has no npm dependencies, but setup, upgrade and `gourd sync` call one pinned external tool. The CLI's telemetry is turned off (`DO_NOT_TRACK=1`, `DISABLE_TELEMETRY=1`).

## Consequences

- When humanizer's author ships a new version, `gourd doctor` says so, and `npx skills update humanizer` brings it in. The update is a diff to `.agents/skills/humanizer/` and `skills-lock.json` that the person reviews and commits. Nothing changes without that step.
- Setup needs npx (it comes with npm), the npm registry and GitHub.
- `gourd upgrade` moves a v0.1 project over:
  - it removes `.gourd/skills/humanizer/` and the dropped stack skills
  - it installs humanizer with the CLI
  - it drops the manifest's `skills:` list
  - a `local/` folder holding skills of the person's own is left in place with a warning
- Stack knowledge for web, backend, iOS and hosting comes from the agent's own skills or community skills until a researched gourd skill is warranted.
- `skills@1.10.1` can't restore from a `file://` source (it appends `#<commit>` to the path). GitHub sources restore correctly. The simulation checks restoring against the live humanizer repo.
