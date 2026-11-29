# Architecture overview

Bittergourd has two programs that share one library: the wizard (`create-bittergourd`), which runs once per project from the npm package, and `gourd`, which is copied into every project and runs from `.gourd/bin/`.

```mermaid
flowchart LR
    answers["Wizard answers<br/>or answers.yaml"] --> normalize["normalize()<br/>manifest.mjs"]
    normalize --> manifest[".gourd/manifest.yaml"]
    manifest --> generate["generate()<br/>src/generate.mjs"]
    catalog["catalog/"] --> generate
    generate --> harness[".gourd/ harness"]
    generate --> skeleton["folders and starting docs"]
    harness --> sync["sync()<br/>AGENTS.md, adapters, hooks"]
    harness --> gourd["gourd verify / doctor / docs-check"]
```

## Pieces

| Piece | Responsibility | Code |
| --- | --- | --- |
| Wizard | Preflight, empty-folder and git checks, questions, summary, day-1 verify, scaffold commit and push | `bin/create-bittergourd.mjs`, `src/wizard.mjs`, `src/prompts.mjs` |
| Manifest | Normalizes answers into modules; validates them; reads and writes `.gourd/manifest.yaml` | `catalog/core/bin/lib/manifest.mjs` |
| Generator | Copies the wanted skills, guides, module kinds and providers; writes starting files once; removes managed skills no longer wanted | `src/generate.mjs`, `src/skeleton.mjs` |
| Sync | Managed blocks in AGENTS.md and area pointers, per-agent adapters and skill links, the skills index, `core.hooksPath` | `catalog/core/bin/lib/sync.mjs` |
| Gates | Plan, tests changed with code, docs freshness and lint, tracking plan, Kotlin mobile architecture (ViewModels use use cases), wiring | `catalog/core/bin/lib/checks.mjs` |
| External skills | Fetch skills from their own repos (humanizer), pin the commit, check upstream, update and restore | `catalog/core/bin/lib/external.mjs`, `catalog/external-skills.yaml` |
| `gourd` CLI | verify, doctor, sync, skills, remote, guard, commit-msg; forwards add and upgrade to the package | `catalog/core/bin/gourd.mjs` |

## Ownership of generated files

- **Managed:** everything in `.gourd/` except `skills/local/`, plus `.github/workflows/gourd.yml`. Rewritten on every `upgrade`, `add` and `sync`.
- **Managed blocks:** the `<!-- gourd:begin -->` to `<!-- gourd:end -->` section of `AGENTS.md`, `CLAUDE.md`, `engineering/AGENTS.md`, `marketing/AGENTS.md` and `.github/copilot-instructions.md`. Text outside the markers belongs to the user.
- **Merged:** `.claude/settings.json` gets the guard hook and two permission rules added; other keys and hooks are kept. Invalid JSON is reported and left alone.
- **Fetched:** `.gourd/skills/<name>/` for each entry under `skills` in the manifest. Written at setup and by `gourd skills update` or `restore`; `upgrade` leaves them alone.
- **User-owned:** everything else (docs, READMEs, env examples, marketing files), written only if missing.

## Module kinds

A module kind is a folder in `catalog/modules/<kind>/` with `module.yaml` (where the module's code is detected, its build and test commands), `guide.md` and `skill/SKILL.md`. `gourd verify` loops over the manifest's modules, so a new kind needs no change to the gates. Kinds: `web-react-vite`, `web-nextjs`, `backend-ts`, `mobile-android`, `mobile-ios`, `mobile-kmp`.

`mobile-android` and `mobile-kmp` also install the Kotlin mobile skill set from `catalog/mobile/skills/` (`KOTLIN_MOBILE_SKILLS` in `src/generate.mjs`): topic skills with Android and KMP references, and workflow skills.

## Decisions

- [0001. Ship instructions, not code](../adr/0001-ship-instructions-not-code.md)
- [0002. Zero-dependency Node](../adr/0002-zero-dependency-node.md)
- [0003. Link humanizer from its repo](../adr/0003-link-humanizer-from-its-repo.md)
- [0004. Layered skills for Kotlin mobile apps](../adr/0004-kotlin-mobile-architecture-skills.md)
- [0005. ViewModels use use cases, never repositories](../adr/0005-viewmodels-use-use-cases.md)
- [0006. Tests first for all code, checked by a gate](../adr/0006-tests-gate-for-all-code.md)
