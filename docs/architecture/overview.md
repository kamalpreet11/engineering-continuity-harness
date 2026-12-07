# Architecture overview

Bittergourd has two programs that share one library: the wizard (`create-bittergourd`), which runs once per project from the npm package, and `gourd`, which is copied into every project and runs from `.gourd/bin/`.

```mermaid
flowchart LR
    answers["Wizard answers<br/>or answers.yaml"] --> normalize["normalize()<br/>manifest.mjs"]
    normalize --> manifest[".gourd/manifest.yaml"]
    manifest --> generate["generate()<br/>src/generate.mjs"]
    catalog["catalog/core"] --> generate
    generate --> harness[".gourd/ harness"]
    generate --> docs["starting docs"]
    generate --> skillscli["npx skills<br/>humanizer"]
    harness --> sync["sync()<br/>AGENTS.md, adapters, hooks"]
    harness --> gourd["gourd verify / doctor"]
```

## Pieces

| Piece | Responsibility | Code |
| --- | --- | --- |
| Wizard | Preflight, empty-folder and git checks, the four questions, summary, day-1 verify, scaffold commit and push; `adopt` for an existing project | `bin/create-bittergourd.mjs`, `src/wizard.mjs`, `src/prompts.mjs` |
| Scan | For `adopt`: lists an existing project's agent instruction and process files and finds its conventions (plans, decisions, current-state docs, commit style, git hooks) and candidate build and test commands | `src/scan.mjs` |
| Manifest | Normalizes answers; validates them; reads and writes `.gourd/manifest.yaml`; drops settings older versions wrote; holds the project's `conventions` (only what differs from the defaults) | `catalog/core/bin/lib/manifest.mjs` |
| Generator | Copies the process skills, guides and templates with the project's paths written in; writes starting docs once, or the adoption plan for an adopted project; removes anything an older version left in `.gourd/` | `src/generate.mjs`, `src/skeleton.mjs` |
| Sync | Managed blocks in AGENTS.md and the docs folder's AGENTS.md, per-agent adapters and skill links, the skills index, `core.hooksPath`; chains a project's own hooks and, in an adopted project, installs hook dispatchers in `.git/gourd-hooks/` | `catalog/core/bin/lib/sync.mjs` |
| Gates | Plan, tests changed with code, docs freshness and lint of changed docs, wiring, all following the project's conventions. Code is any changed file outside docs, the harness, agent folders, CI config and prose | `catalog/core/bin/lib/checks.mjs` |
| Outside skills | Install humanizer with the pinned skills CLI, check it in `verify`, report upstream updates in `doctor`, restore it in `sync` | `catalog/core/bin/lib/external.mjs`, `catalog/external-skills.yaml` |
| `gourd` CLI | verify, tests-check, docs-check, doctor, sync, remote, guard, hook (git hooks: the project's own first, then gourd's); forwards upgrade to the package | `catalog/core/bin/gourd.mjs` |

## Ownership of generated files

- **Managed:** everything in `.gourd/` except `commands` in the manifest, plus `.github/workflows/gourd.yml`. Rewritten on every `upgrade` and `sync`.
- **Managed blocks:** the `<!-- gourd:begin -->` to `<!-- gourd:end -->` section of `AGENTS.md`, `CLAUDE.md`, the docs folder's `AGENTS.md` and `.github/copilot-instructions.md`. Text outside the markers belongs to the user, and a block stays wherever the user moves it in the file.
- **Merged:** `.claude/settings.json` gets the guard hook and two permission rules unless it already has them in another spelling; other keys and hooks are kept, and so is the file's indentation. Invalid JSON is reported and left alone.
- **Adopted projects:** the adoption plan is written once in the project's plans folder; `.gitignore` gets `.gourd/local/` and, if needed, `!skills-lock.json`; the hook dispatchers live in `.git/gourd-hooks/`.
- **Installed by the skills CLI:** `.agents/skills/humanizer/` and its link from `.claude/skills/`, pinned in `skills-lock.json`. Setup and upgrade install what's missing and never move a pinned commit; `npx skills update` does that.
- **User-owned:** everything else, including the starting docs (written only if missing) and any skill the user installs.

## Decisions

- [0001. Ship instructions, not code](../adr/0001-ship-instructions-not-code.md)
- [0002. Zero-dependency Node](../adr/0002-zero-dependency-node.md)
- [0006. Tests first for all code, checked by a gate](../adr/0006-tests-gate-for-all-code.md)
- [0007. Only gourd's own skills in .gourd; outside skills installed with the skills CLI](../adr/0007-gourd-skills-only-outside-skills-via-skills-cli.md)
- [0008. Bittergourd covers the AI SDLC only](../adr/0008-ai-sdlc-only.md)
- [0009. Adopt existing projects by following their conventions](../adr/0009-adopt-existing-projects.md)

ADRs 0003, 0004 and 0005 are superseded and kept for the record.
