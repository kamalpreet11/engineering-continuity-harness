---
status: superseded by 0007
date: 2026-11-28
---

# 0003. Link humanizer from its repo, and require it

## Context

Wiki and architecture pages are read by people and must not read like a machine wrote them. The humanizer skill (github.com/blader/humanizer, MIT) is the best rule set for that, and it keeps improving. ADR 0001 says Bittergourd fetches nothing, and the spec originally kept its own copy of humanizer-style rules in `guides/writing.md`.

## Options

1. **Bundle a copy in Bittergourd.** Works offline, but projects only get humanizer updates when Bittergourd re-bundles and the user upgrades.
2. **Git submodule in each project.** A true link, but a plain `git clone` leaves the folder empty, which silently breaks the skill for agents and CI.
3. **Fetch at setup, commit it, pin the commit.** Projects get the upstream version, every clone has the files, and updates come through `gourd skills update` as a reviewable diff.

## Decision

Option 3. `catalog/external-skills.yaml` lists humanizer as required. The wizard checks the repo is reachable before writing anything, fetches `SKILL.md` and `LICENSE` into `.gourd/skills/humanizer/`, and records source, ref, commit and version in the manifest. `gourd-docs` and `docs/AGENTS.md` require humanizer on wiki and architecture pages, and `gourd verify` fails if the skill is missing. `guides/writing.md` points at humanizer instead of keeping its own copy of the rules.

This narrows ADR 0001: Bittergourd still installs no dependencies and generates no code, but it fetches skills that live in their own repos.

## Consequences

- The wizard needs network access to GitHub during setup.
- Projects see humanizer updates through `gourd skills` and `gourd doctor`, and adopt them with one command and a commit.
- The same mechanism serves any other skill a project wants from another repo.
- Nothing can prove a page was humanized; the skill instructions carry that part.
