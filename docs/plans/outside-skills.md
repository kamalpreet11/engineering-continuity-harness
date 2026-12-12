---
status: implemented
branch: feat/bittergourd
docs: affected
tests: affected
---

# Only gourd skills in .gourd; outside skills installed with the skills CLI

## Goal

`.gourd/skills/` holds only Bittergourd's own skills, the ones that run the AI SDLC. A skill from another repo is Bittergourd's business only when a gourd skill depends on it; today that is humanizer, which `gourd-docs` requires. Those are installed with the skills CLI (`npx skills add`) into the agents' own skill folders, pinned in `skills-lock.json`, and updated from upstream with `npx skills update`. Any other skill a person installs is theirs and Bittergourd ignores it.

## Acceptance criteria

- [x] A generated project's `.gourd/skills/` holds only `gourd-*` skills and `INDEX.md`: no `local/` folder and no humanizer.
- [x] The wizard runs `npx skills add` for humanizer without prompts, for the shared `universal` target plus the agents picked. The skill lands in `.agents/skills/humanizer/`, the CLI links it into each agent's folder (for example `.claude/skills/humanizer`), and `skills-lock.json` records the commit and hash.
- [x] `skills-lock.json` and the installed files are committed, so clones, CI and agents have the skill without a network call.
- [x] `catalog/external-skills.yaml` remains the list of required outside skills and names the gourd skill that needs each one. The manifest no longer stores commits or versions for them; the lock file does.
- [x] `gourd verify` fails when a required outside skill is missing from `skills-lock.json` or from a selected agent's skills folder.
- [x] `gourd doctor` reports upstream updates by running `npx skills check`. The `gourd skills` commands are removed; updates come from `npx skills update`.
- [x] `gourd sync` links only `gourd-*` skills into agent folders and never removes or edits anything else there.
- [x] Bittergourd's own downloader (`lib/external.mjs`) is removed.
- [x] `gourd upgrade` on a v0.1 project removes `.gourd/skills/humanizer/` and installs humanizer through the CLI. If `.gourd/skills/local/` has skills in it, it is left in place with a warning.

- [x] The drafted stack skills are removed: `gourd-web-react-vite`, `gourd-web-nextjs`, `gourd-backend-ts`, `gourd-mobile-ios`, `gourd-hosting-caddy`. Their module kinds, guides and the hosting contract stay; READMEs and `engineering/AGENTS.md` name a kind's skill only where one exists.
- [x] Version 0.2.0.

## Test list

- `test/simulate.mjs`, humanizer scenario rewritten: installed through the skills CLI from a local mirror, lock pins the commit, `verify` fails when it is removed, `doctor` reports a new upstream commit, `npx skills update` brings it in.
- Real fetch scenario installs from GitHub and checks that `gourd sync` restores a deleted humanizer at its pinned commit (the CLI can't restore from a `file://` mirror).
- Web-only and full-stack scenarios: no web, backend, iOS or Caddy skill is installed or named.
- `gourd sync` leaves a person's own `.claude/skills/my-skill` alone.
- No `.gourd/skills/local/` in any generated project.
- "upgrade from v0.1" scenario.

## Analytics events

None.

## Docs affected

- New ADR 0007 superseding ADR 0003. ADR 0002 narrowed: setup and updates call `npx skills`, while the package itself still has no dependencies.
- AGENTS.md (the third-party skills rule), README, architecture overview, the `.gourd/README.md` generator, the build spec (Skills section, humanizer bullets, layout tree).

## Risks

- Setup needs npm registry and GitHub access.
- The CLI's restore-from-lock command is still `experimental_install`.
- skills@1.10.1 can't restore from a `file://` source; the restore check runs against GitHub instead.
- The simulation calls the CLI for every generated project, so a full run takes minutes rather than seconds.
