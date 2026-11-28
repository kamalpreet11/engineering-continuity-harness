# Working on Bittergourd

- Work on a branch, never on `main`. The person commits; suggest a Conventional Commit message.
- No npm dependencies, ever. Node 18+ standard library only (see docs/adr/0002-zero-dependency-node.md).
- Code shared by the wizard and the in-project `gourd` CLI lives in `catalog/core/bin/lib/`.
- Skills and guides follow `catalog/core/guides/writing.md`. Skill descriptions start with "Use when". Run the humanizer skill (https://github.com/blader/humanizer) over README and docs changes.
- Third-party skills are never copied into this repo. `catalog/external-skills.yaml` lists them, and generated projects fetch them from their own repos at setup.
- A new module kind is a folder in `catalog/modules/<kind>/` with `module.yaml`, `guide.md` and `skill/SKILL.md`, plus its mapping in `catalog/core/bin/lib/manifest.mjs`.
- Run `npm test` (the end-to-end simulation) before saying work is done, and add a scenario or check for any new behaviour.
- Keep `docs/architecture/overview.md` current; record significant decisions as ADRs in `docs/adr/`.
