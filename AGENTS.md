# Working on Bittergourd

- Work on a branch, never on `main`. The person commits; suggest a Conventional Commit message.
- No npm dependencies, ever. Node 18+ standard library only (see docs/adr/0002-zero-dependency-node.md). The one external tool is the pinned skills CLI, called through npx (ADR 0007).
- Code shared by the wizard and the in-project `gourd` CLI lives in `catalog/core/bin/lib/`.
- Skills and guides follow `catalog/core/guides/writing.md`. Skill descriptions start with "Use when". Run the humanizer skill (https://github.com/blader/humanizer) over README and docs changes.
- Bittergourd covers the AI SDLC only: branch, plan, tests first, docs, land (ADR 0008). No stack, hosting, analytics or marketing features.
- `.gourd/skills/` holds only the six `gourd-*` process skills. Third-party skills are never copied into this repo or into `.gourd/`. A skill from another repo is Bittergourd's business only when a gourd skill needs it; `catalog/external-skills.yaml` lists those, and setup installs them with the skills CLI (ADR 0007).
- Run `npm test` (the end-to-end simulation) before saying work is done, and add a scenario or check for any new behaviour.
- Keep `docs/architecture/overview.md` current; record significant decisions as ADRs in `docs/adr/`.
