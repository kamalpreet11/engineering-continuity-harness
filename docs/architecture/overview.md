# Architecture overview

Bittergourd has two programs that share one library: the wizard (`create-bittergourd`), which sets a project up once and runs again for `upgrade`, and `gourd`, which is copied into every project and runs from `.gourd/bin/`. The wizard isn't on npm yet, so it runs from a clone of this repo. Setup records the clone's path in the project's `.gourd/local/bittergourd-home`, and `gourd upgrade` runs the wizard from there (or from `BITTERGOURD_HOME`), falling back to npm only when neither is found.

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
| Wizard | Preflight; a new project (empty folder: the four questions, summary, day-1 verify, scaffold commit and push) or an existing one (a repo with commits: two questions, the adoption branch, install, the list of what to move) | `bin/create-bittergourd.mjs`, `src/wizard.mjs`, `src/prompts.mjs` |
| Scan | For an existing project: its name, remote, history and the agents it already has files for | `src/scan.mjs` |
| Manifest | Normalizes answers; validates them; reads and writes `.gourd/manifest.yaml`; drops settings older versions wrote; holds `adoption: pending` while an existing project moves over; `LAYOUT` names the folders every project uses | `catalog/core/bin/lib/manifest.mjs` |
| Generator | Copies the process skills (plus `gourd-adopt` while an adoption is pending), guides and templates; writes starting docs once for a new project; removes anything an older version left in `.gourd/` | `src/generate.mjs`, `src/skeleton.mjs` |
| Sync | Managed blocks in AGENTS.md and the docs folder's AGENTS.md, per-agent adapters and skill links, the skills index, `core.hooksPath` (left alone while an adoption is pending) | `catalog/core/bin/lib/sync.mjs` |
| Gates | Plan, tests changed with code, docs, wiring. The docs gate holds a code change to its plan's `## Wiki` section (both ways) and to the pages whose `covers` match the changed code, fails dead `covers` on any page, and lints the docs the branch changed. Code is any changed file outside docs, the harness, agent folders, CI config and prose; a renamed file counts at both paths | `catalog/core/bin/lib/checks.mjs` |
| Wiki | The wiki and architecture pages as a whole: listing them, the files git sees, how a branch changed each page, `covers`, links and reachability from `docs/wiki/README.md`, page lint, and `gourd docs-audit` | `catalog/core/bin/lib/wiki.mjs`, `catalog/core/bin/lib/glob.mjs` |
| Plan lifecycle | A plan's `status` (`created`, `implemented`, `superseded`, `rejected`) and what each needs: ticked acceptance criteria, `superseded_by`, `rejected_reason`. Every plan in the folder needs a valid status; `wikiSection` parses a plan's `## Wiki` section; the plans a branch touches, plus its own, also need what their status needs; `--land` needs the branch's plan resolved; a plan resolved on the base is locked, and the agent guard refuses edits to a resolved plan on disk | `catalog/core/bin/lib/plans.mjs` |
| Adoption | Lists what an existing project still has in the old layout (hook folders and tools, plans and decisions elsewhere, other docs folders, instructions outside AGENTS.md, missing build and test commands); `gourd adopt status` and `finish` | `catalog/core/bin/lib/adopt.mjs` |
| Outside skills | Install humanizer with the pinned skills CLI, check it in `verify`, report upstream updates in `doctor`, restore it in `sync` | `catalog/core/bin/lib/external.mjs`, `catalog/external-skills.yaml` |
| `gourd` CLI | verify (`--land`), plan-check, tests-check, docs-check, docs-audit, doctor, sync, remote, adopt, guard, hook; forwards upgrade to the package | `catalog/core/bin/gourd.mjs` |

## Ownership of generated files

- **Managed:** everything in `.gourd/` except `commands` in the manifest, plus `.github/workflows/gourd.yml`. Rewritten on every `upgrade` and `sync`.
- **Managed blocks:** the `<!-- gourd:begin -->` to `<!-- gourd:end -->` section of `AGENTS.md`, `CLAUDE.md`, the docs folder's `AGENTS.md` and `.github/copilot-instructions.md`. Text outside the markers belongs to the user, and a block stays wherever the user moves it in the file.
- **Merged:** `.claude/settings.json` gets the guard hook and two permission rules unless it already has them in another spelling; other keys and hooks are kept, and so is the file's indentation. Invalid JSON is reported and left alone.
- **Adopted projects:** `.gitignore` gets `.gourd/local/` and, if needed, `!skills-lock.json`. Everything else the agent moves with `gourd-adopt` is the project's own.
- **Installed by the skills CLI:** `.agents/skills/humanizer/` and its link from `.claude/skills/`, pinned in `skills-lock.json`. Setup and upgrade install what's missing and never move a pinned commit; `npx skills update` does that.
- **User-owned:** everything else, including the starting docs (written only if missing) and any skill the user installs.

## Decisions

- [0001. Ship instructions, not code](../adr/0001-ship-instructions-not-code.md)
- [0002. Zero-dependency Node](../adr/0002-zero-dependency-node.md)
- [0006. Tests first for all code, checked by a gate](../adr/0006-tests-gate-for-all-code.md)
- [0007. Only gourd's own skills in .gourd; outside skills installed with the skills CLI](../adr/0007-gourd-skills-only-outside-skills-via-skills-cli.md)
- [0008. Bittergourd covers the AI SDLC only](../adr/0008-ai-sdlc-only.md)
- [0010. Adoption moves the project fully to Bittergourd, led by the agent](../adr/0010-adoption-moves-the-project-to-bittergourd.md)
- [0012. Every plan has a status, and implemented means every criterion is ticked](../adr/0012-every-plan-has-a-status.md)
- [0013. The wiki is the project's atlas, held to the plan and to the code it covers](../adr/0013-wiki-is-the-atlas.md)

ADRs 0003, 0004, 0005, 0009 and 0011 are superseded and kept for the record.
