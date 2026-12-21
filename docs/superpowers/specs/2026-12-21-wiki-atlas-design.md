# The wiki as the project's atlas: design

Date: 2026-12-21. Branch: `feat/wiki-atlas`.

## Intent

Gourd is a harness. It keeps coding agents doing the right thing across the AI SDLC (branch, plan, tests first, docs, land) and leaves the work itself to the agent's own skill. This change is about the docs step.

In a project that uses gourd, the wiki fell so far behind the code that it stopped making sense. Gourd already asks plans to list the docs they affect and checks that some doc changed alongside the code. That wasn't enough, for three reasons:

- An ADR alone satisfies the freshness check, so the wiki can rot while `verify` stays green.
- The plan's "Docs affected" list is free text. Nothing checks it against what the branch changed.
- Nothing catches a page the plan *should* have named but didn't. This is the most common way a wiki goes stale: the agent changes how something works and doesn't think of the page that explains it.

Gourd also defines the wiki too narrowly ("how-tos"). The person wants the wiki to be the project's atlas.

## What the wiki and architecture are

**Wiki** (`docs/wiki/`): explains everything the project has, in prose, as it is today. Every feature, core service, integration, build step, piece of setup or operation that someone needs to understand has a page saying what it is and how it works. Pages explain rather than list links. Where a topic has a strict design behind it, the wiki page links to the architecture page for that design, so a reader can go through the wiki and the architecture as one continuous read. A new reader can start at the wiki's index and come away understanding the project.

**Architecture** (`docs/architecture/`): strict and specific. Each page covers one problem or subsystem and states its design precisely, with Mermaid diagrams. The wiki gives the overview and links down into these pages.

Neither kind of page holds history: no "we used to", no story of how the project got here, no change notes. The why goes in ADRs, and the history stays in git. This rule exists today and stays.

Not every change touches the wiki. A bug fix or a small tweak usually doesn't, and the plan says so with a reason.

## Goals

1. Every plan has a required `## Wiki` section: the pages the change creates, updates or removes, or a reason why it touches none.
2. `gourd verify` holds the branch to that section.
3. Wiki and architecture pages declare the code they explain (`covers:`). `gourd verify` fails when that code changes and the page neither changes nor gets a stated reason in the plan. This is the tripwire for forgotten pages.
4. An audit, for wikis that have already drifted: a mechanical whole-wiki pass (`gourd docs-audit`) and an agent procedure in `gourd-docs` that compares the wiki with the code and writes the repairs up as a plan.
5. Gourd's docs, templates and skills give the wiki the definition above.

## Non-goals

- Checking that a page's *content* is true. No gate can do that. The plan review, the agent's own work and the audit cover it.
- Generating wiki pages from code. The agent writes them.
- Making the whole existing wiki pass the new checks on upgrade. Branch checks look at what the branch touches. The whole-wiki pass is the audit, run on request.
- A new skill. `AGENTS.md` and ADR 0008 keep `.gourd/skills/` to the gourd process skills, so the audit procedure lives in `gourd-docs`.

## Anti-goals (failure even if it works)

- The wiki turning into a link tree or a changelog because that's what passes the checks.
- Agents writing `keep` reasons on autopilot until the tripwire is noise. The guidance has to make each `keep` a considered statement about why the page is still true.
- Adopted projects failing every branch because their old wiki doesn't meet the new rules.

## Approaches considered

1. **The plan names its pages and verify holds the branch to them.** This catches a named page that wasn't updated. It doesn't catch a page nobody remembered to name, and that's how wikis drift.
2. **A required section, with nothing checked against the diff.** This is the least friction, and it leaves the same gap that gourd has today.
3. **Option 1 plus coverage (chosen).** Pages declare the code they explain, and verify fails when that code changes and the page wasn't touched or given a reason. It costs upkeep of the coverage lists and a one-line reason on small changes in covered code. Pages without coverage aren't tripwired, so existing wikis switch on gradually.

The person chose 3 because it is the only option where forgetting a page fails the build.

## Design

### 1. The plan's `## Wiki` section

It replaces `## Docs affected` in `.gourd/templates/plan.md`. Each entry is one list item:

```markdown
## Wiki

- create `docs/wiki/weather.md`: how the app fetches and caches the forecast.
- update `docs/wiki/getting-started.md`: the build now needs the PlatformIO CLI.
- update `docs/architecture/sync.md`: the retry diagram.
- remove `docs/wiki/legacy-import.md`: the importer is gone.
- keep `docs/wiki/mqtt.md`: timing fix only; the reconnect behaviour the page describes is unchanged.
```

Or, when the change touches no page:

```markdown
## Wiki

- none: fixes an off-by-one in the date picker; no page describes it.
```

Rules:

- Verbs: `create`, `update`, `remove`, `keep`, `none`. Each page entry names one backticked path under `docs/wiki/` or `docs/architecture/`, followed by a colon and a reason or description. The section lists wiki and architecture pages together, because they are read together.
- `none` is the only entry when it's used, and it needs a reason.
- `keep` is only for the coverage tripwire (part 3): it says why a page whose code changed still describes it truly.
- The frontmatter key `docs: affected | not-affected` is retired. The section carries that information now. A plan that still has the key isn't failed for it, but nothing reads it.

### 2. What verify checks about the section

These checks join `docs-check`. They run when the branch changes code (test-only changes excluded, as today), against the branch's own plan, whether it is `created` or `implemented`. A branch's plan is usually `implemented` by the time the pre-push hook, `verify --land` and CI run, so the checks have to apply then too. Only a plan that is already resolved *on the base branch* is exempt. It's locked, as today, and the plan gate already fails code changes against a `superseded` or `rejected` plan.

- The section exists and has at least one valid entry. Otherwise it fails and names the template.
- `create`: the file exists and was added on this branch.
- `update`: the file was changed on this branch.
- `remove`: the file was deleted on this branch.
- `keep` and `none` need a non-empty reason.
- The match works both ways: every wiki or architecture page the branch adds, changes or deletes is listed as `create`, `update` or `remove`. `none` means the branch changes no page at all. That keeps the section a true record of what the branch did to the wiki. Fixing a miss takes one line, as long as the plan is still `created`.

Files are classed as added, changed or deleted with `git diff --name-status` against the base, plus the working tree's status.

The old freshness rule ("some file under `docs/wiki`, `docs/architecture` or `docs/adr` changed") goes away, so an ADR alone no longer counts.

Plans resolved on the base aren't checked, as today. A plan for live work written before this change fails until it gets the section. The message says what to add. Upgrading means the new rules apply to live work.

### 3. Coverage: `covers:` and the tripwire

Any wiki or architecture page may declare, in frontmatter:

```yaml
---
covers:
  - src/weather/**
  - platformio.ini
---
```

Patterns are repo-relative globs: `*` within one path segment, `**` across segments, `?` for one character. A pattern with no glob characters matches that exact file, or everything inside it when it names a folder.

On a branch that changes code, `docs-check` takes every changed code file, deleted ones included and test files excluded, and finds the pages whose `covers` match it. Each such page must be one of:

- changed on the branch (whatever the plan says), or
- named in the plan's `## Wiki` section as `keep` with a reason.

If not, the check fails and lists each page, with the changed file that tripped it and the two ways to clear it. A plan that says `none` while covered pages are hit fails the same way, because `none` claims no page is affected. With the two-way match in part 2, a changed page is always listed as `update`, so there is no case where `none` and an edited page both pass.

Patterns are matched against the project's files as git sees them: tracked files plus untracked files that aren't ignored (`git ls-files --cached --others --exclude-standard`). Build output and `node_modules` never count, so a laptop and a clean CI checkout agree.

A `covers` pattern that matches none of those files also fails, so dead coverage can't pile up after renames and deletions. This is checked on every page that has `covers`, not only the ones the branch touched. On main it is always clean, because the branch that broke it would have failed.

Changed code that no page covers doesn't fail `verify`. `docs-check` prints a one-line note ("4 changed code files aren't covered by any page") and the audit reports it in full.

Guidance in `.gourd/guides/docs.md` on choosing coverage: cover a feature's folder or a service's files. Don't cover the whole tree (`src/**`), because every change would trip it. Don't cover only one function's file, because that misses the rest. `getting-started.md` covers the build files. Concept pages with no code of their own carry no `covers`.

### 4. Lint of touched pages

On pages the branch adds or changes (untouched pages are left alone, as today):

- History phrasing and Mermaid checks stay as they are.
- Relative links resolve to files that exist.
- A wiki page added on the branch can be reached from the wiki index, `docs/wiki/README.md`, either directly or through pages the index links to. So a wiki split into topic folders, each with its own front page, works. If the index doesn't exist yet, the message says to create it. The branch check and the audit share the same link-following code and agree on what "reachable" means.

### 5. The wiki index

`docs/wiki/README.md` is the wiki's front page (GitHub shows it when you open the folder). It introduces the project in a paragraph and links every wiki page in reading order, grouped by topic, plus the architecture overview. New projects get one from the skeleton, linking the starting pages. Upgraded projects create theirs the first time they add a page, or through the audit.

### 6. The audit

**`gourd docs-audit`** (new CLI command, not part of `verify`): the mechanical pass over the whole of `docs/wiki/` and `docs/architecture/`, touched or not. It reports:

- history phrasing and malformed Mermaid on every page;
- broken relative links;
- wiki pages the index doesn't reach (directly, or through pages it links);
- `covers` patterns that match nothing;
- code files that no page covers, grouped by top-level folder so the list stays readable;
- a missing index.

It exits 1 when it finds any of the problems above *except* uncovered code. Uncovered code is reported, but it doesn't affect the exit code. In a real project, lockfiles, assets, generated sources and CI config would never all be covered, and making the audit fail on them would push agents toward the `src/**` coverage the guide warns against. A person can run the audit in CI if they choose; gourd doesn't wire it in.

**The audit procedure in `gourd-docs`**, for when the person asks for an audit, or at the end of adoption (`gourd-adopt` points to it):

1. On a branch `docs/wiki-audit`, run `gourd docs-audit`.
2. Read the code and the wiki side by side. List: what the project has that no page explains; what pages say that the code contradicts; history and monologue to cut; pages that should be split, merged or moved to architecture; and the `covers` each page should have.
3. Write it up as a plan (`docs/plans/wiki-audit.md`), with one acceptance criterion per repair, and show it to the person. The repairs then go through the normal loop, and `gourd-docs` runs the humanizer on every page.

The audit gives findings, and the person decides. Nothing is rewritten until the plan is approved.

### 7. Wording across gourd

These all get the definitions above:

- `.gourd/guides/docs.md`: the table, a section on the atlas, and the coverage guidance.
- `.gourd/templates/wiki-page.md`: an explanation page (what it is, how it works, how you use or run it, links to architecture, `covers` in frontmatter), not a how-to only.
- `.gourd/templates/architecture.md`: one problem per page, and `covers`.
- `.gourd/templates/plan.md`: the `## Wiki` section; `docs:` dropped from frontmatter.
- `gourd-plan`: how to fill the section, and how to find covered pages (`gourd docs-check` lists them once code changes).
- `gourd-docs`: the steps follow the plan's section, plus the audit procedure.
- `gourd-task`: the docs step follows the plan's `## Wiki` section.
- The docs folder's `AGENTS.md` managed block (`sync.mjs`).
- The skeleton (`src/skeleton.mjs`): `docs/wiki/README.md`, and `covers` on the starting pages where they cover something.

This repo's own `README.md`, `docs/architecture/overview.md` and `docs/bittergourd-build-spec.md` are updated too. An ADR records the decision (part 8).

### 8. Records and release

- ADR 0013, "The wiki is the project's atlas, held to the plan and to the code it covers". It changes the "docs changed with code" gate from ADR 0008. It doesn't supersede 0008 as a whole.
- Version 0.4.0, because live plans need a new section and a branch can now fail where it passed before. The upgrade section of the README says what changes for an upgraded project.
- `npm test`: a new scenario in `test/simulate.mjs` (part 9).

### 9. Tests

The new scenario, `wiki atlas: plan section, coverage and audit`:

- A branch changes code, and its plan has no `## Wiki` section: fails. With `none:` and no reason: fails. With a reason: passes.
- `update` names a page the branch didn't change: fails. Changing the page: passes. `create` and `remove` are tested the same way.
- The branch changes a wiki page the section doesn't list: fails. `none` with a changed page: fails.
- The checks still run once the branch's plan is `implemented`, under `verify --land`.
- A page covers `src/weather/**`. The branch changes `src/weather/fetch.js` and not the page: fails, naming the page and the file. `keep` with a reason: passes. Changing the page: passes. `none` while the page is hit: fails.
- Deleting a covered file trips the page too.
- A `covers` pattern that matches nothing fails, even on a page the branch didn't touch.
- A test-only change doesn't trip coverage.
- An ADR alone no longer satisfies the docs check.
- A new wiki page that isn't linked from `docs/wiki/README.md` fails. A broken relative link on a touched page fails.
- A resolved plan with the old `## Docs affected` and `docs:` key on main is left alone.
- `gourd docs-audit` on a wiki with an orphan page, a dead `covers` pattern and a broken link reports each one and exits 1. On a clean wiki with some uncovered code it reports the code and exits 0.
- A page reached from the index only through another page passes the branch check and the audit.
- A `covers` pattern that matches only ignored files (build output) fails as matching nothing.
- The glob matcher gets direct checks for `*`, `**`, `?`, exact files and folders.

The existing scenarios that use `docs: not-affected` or `## Docs affected` move to the new section.

## Decided by the person

- The wiki definition and the separate, strict architecture pages (above).
- A mandatory wiki section in every plan, with minor changes exempt through a stated reason.
- Approach 3, coverage with the tripwire.
- An audit is included.

## My calls (open to correction)

- The section is called `## Wiki` and lists architecture pages too, since the two are read together.
- The verbs `create / update / remove / keep / none`, and `keep` as the way to clear the tripwire for one page.
- The index lives at `docs/wiki/README.md`.
- `covers` failures on dead patterns apply to all pages, while link and index checks apply only to touched pages.
- The section checks apply to the branch's own plan when it is `created` or `implemented`; only plans resolved on the base are exempt.
- The section matches the branch both ways: every page the branch changes is listed, and `none` means no page changed.
- A new page only needs to be reachable from the index, directly or through other pages.
- `covers` matches files git sees (tracked, or untracked and not ignored). Uncovered code is reported by the audit but doesn't change its exit code.
- The audit is a CLI command plus a procedure inside `gourd-docs`, not a new skill, and its output is a plan.
- The `docs:` frontmatter key is retired, and old resolved plans keep it untouched.
- Version 0.4.0.

## Left to the builder

- How the section parser handles odd Markdown (nested lists, extra prose under the heading). Lenient: a list item that doesn't start with a verb is ignored, and only a section with no valid entry fails.
- The glob matcher (no dependencies; Node 18 has no `path.matchesGlob`).
- How `docs-check` output is laid out. Its messages follow the existing style: say what's wrong and the two or three ways to fix it.
