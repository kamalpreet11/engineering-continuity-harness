# Working on Bittergourd

- Work on a branch, never on `main`. The person commits; suggest a Conventional Commit message.
- No npm dependencies, ever. Node 18+ standard library only (see docs/adr/0002-zero-dependency-node.md).
- Code shared by the wizard and the in-project `gourd` CLI lives in `catalog/core/bin/lib/`.
- Skills and guides follow `catalog/core/guides/writing.md`. Skill descriptions start with "Use when".
- A new module kind is a folder in `catalog/modules/<kind>/` with `module.yaml`, `guide.md` and `skill/SKILL.md`, plus its mapping in `catalog/core/bin/lib/manifest.mjs`.
- Run `npm test` (the end-to-end simulation) before saying work is done, and add a scenario or check for any new behaviour.
- Keep `docs/architecture/overview.md` current; record significant decisions as ADRs in `docs/adr/`.
