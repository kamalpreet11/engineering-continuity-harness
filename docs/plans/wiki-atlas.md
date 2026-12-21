---
status: implemented
branch: feat/wiki-atlas
docs: affected
tests: affected
---

# The wiki as the project's atlas

> **For agentic workers:** REQUIRED SUB-SKILL: use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to carry out this plan task by task. Steps are `- [ ]` checkboxes for tracking.

**Spec:** [docs/superpowers/specs/2026-12-21-wiki-atlas-design.md](../superpowers/specs/2026-12-21-wiki-atlas-design.md). Read it first. This plan builds what it describes and refers to its parts as "spec §N".

## Goal

Every gourd plan says which wiki and architecture pages it creates, updates, removes or keeps. `gourd verify` holds the branch to that list and to the code each page says it covers. `gourd docs-audit` and an audit procedure in `gourd-docs` repair a wiki that has already drifted.

**Architecture:** A dependency-free glob matcher (`lib/glob.mjs`), wiki helpers for pages, links, coverage and the audit (`lib/wiki.mjs`), and a `## Wiki` section parser in `plans.mjs`. `docsCheck` in `checks.mjs` is rewritten on top of them, and the CLI gains `docs-audit`. Templates, guides, skills and the skeleton get the new definitions.

**Tech stack:** Node 18+ standard library only (ADR 0002). Tests are scenarios in `test/simulate.mjs`, run with `npm test`; `node test/simulate.mjs <name>` runs the scenarios whose name contains `<name>`.

## Global constraints

- No npm dependencies. Node 18 has no `path.matchesGlob`, so the glob matcher is written here.
- Work stays on `feat/wiki-atlas`. The person commits: at the end, suggest one Conventional Commit message, with no attribution lines.
- Run the humanizer skill over every README and docs page you change (`AGENTS.md`). Skills and guides follow `catalog/core/guides/writing.md`.
- No new skill in `catalog/core/skills/` (ADR 0008).
- `npm test` passes before the work is called done.
- Version 0.4.0.

## Acceptance criteria

- [x] A branch that changes code fails `docs-check` when its plan has no `## Wiki` section, when `none` or `keep` has no reason, or when `none` sits next to other entries.
- [x] `create`, `update` and `remove` entries fail unless the branch adds, changes or deletes that page. A folder path (ending in `/`) is allowed for `create` and `remove` and stands for every page under it.
- [x] A wiki or architecture page the branch adds, changes or deletes, but which the section doesn't list as `create`, `update` or `remove`, fails.
- [x] The section checks run on the branch's own plan whether it is `created` or `implemented`. Only a plan resolved on the base is exempt.
- [x] A page whose `covers` matches a changed code file (deleted files included, test files excluded) fails unless the page changed or the plan lists it as `keep` with a reason. `none` fails while covered pages are hit.
- [x] A `covers` pattern that matches no file git sees (tracked, or untracked and not ignored) fails, on any page, touched or not.
- [x] Changed code that no page covers is reported on a line, and the check still passes.
- [x] An ADR alone no longer satisfies the docs check.
- [x] On touched pages: broken relative links fail, and a new wiki page that `docs/wiki/README.md` can't reach (directly or through linked pages) fails. A missing index is named in the message.
- [x] `gourd docs-audit` reports, for the whole wiki and architecture: history phrasing, bad Mermaid, broken links, unreachable wiki pages, dead `covers` patterns, a missing index (all of these exit 1), and uncovered code grouped by top-level folder (reported only).
- [x] New projects get `docs/wiki/README.md`. The plan template, docs guide, wiki and architecture templates, `gourd-plan`, `gourd-docs` (with the audit procedure), `gourd-task`, `gourd-adopt` and the docs `AGENTS.md` block describe the atlas and the `## Wiki` section. `docs:` is gone from the plan template.
- [x] ADR 0013, the architecture overview, the build spec and the README are updated. Version 0.4.0.
- [x] `npm test` passes.

## Test list

All in `test/simulate.mjs`:

- New scenario `glob: covers patterns` (Task 1).
- New scenario `wiki atlas: plan section, coverage and audit` (Tasks 2–6).
- Existing scenarios moved to the new section: `agent loop`, `plan status`, `setup --config: all agents` (the `docs/extra` branch), and the adopt scenarios (Task 7).

## Docs affected

- `catalog/core/guides/docs.md`, `catalog/core/templates/{plan,wiki-page,architecture}.md`, `catalog/core/skills/{gourd-plan,gourd-docs,gourd-task,gourd-adopt}/SKILL.md`, the docs block in `catalog/core/bin/lib/sync.mjs`, `src/skeleton.mjs`.
- `docs/adr/0013-wiki-is-the-atlas.md` (new), `docs/architecture/overview.md`, `docs/bittergourd-build-spec.md`, `README.md`.

## Out of scope

- Checking whether a page's content is true (spec, non-goals).
- Running `docs-audit` in CI by default.
- Moving this repo's own docs to the new rules. Its plans keep their current format.

## Review focus

These are the inputs most likely to hurt someone that no single task's tests reach, with where their test goes:

1. A branch whose plan was written before the upgrade (`## Docs affected`, `docs:` key, still `created`). Expected: a clear message saying to add `## Wiki`, nothing about the `docs:` key. Test in Task 5.
2. A rename (`git mv src/weather src/forecast`). Expected: the old paths trip the page that covered them, and the page's now-dead pattern fails until `covers` is updated. Test in Task 5.
3. CI's detached checkout (`GOURD_BRANCH`/`GITHUB_HEAD_REF`, `GOURD_BASE` set). Expected: the plan is found and the pages are classed against `GOURD_BASE`. Test in Task 5.
4. A project with no commits yet, or a branch with no merge base. Expected: no crash; pages are classed against `HEAD`, or treated as added when there is no `HEAD`. Test in Task 2.
5. Links with anchors (`weather.md#cache`), external URLs and links inside code fences. Expected: anchors stripped, URLs and fenced text ignored. Test in Task 3.

---

## File structure

| File | Responsibility |
| --- | --- |
| `catalog/core/bin/lib/glob.mjs` (new) | `covers` pattern matching |
| `catalog/core/bin/lib/wiki.mjs` (new) | Doc pages, their links and `covers`, the files git sees, page change kinds, page lint, the audit |
| `catalog/core/bin/lib/plans.mjs` | `## Wiki` section parser, next to `acceptanceCriteria` |
| `catalog/core/bin/lib/checks.mjs` | `docsCheck` rewritten; page lint moves to `wiki.mjs` |
| `catalog/core/bin/gourd.mjs` | `docs-audit` command and help |

## Tasks

### Task 1: Glob matcher

**Files:** create `catalog/core/bin/lib/glob.mjs`. Test: `test/simulate.mjs` (new scenario after the yaml one).

**Produces:** `matchesPattern(file: string, pattern: string): boolean`. Both are repo-relative paths with `/` separators, and a leading `./` on the pattern is ignored.

- [ ] **Step 1: Write the failing scenario.** Import `matchesPattern` from `../catalog/core/bin/lib/glob.mjs` at the top of the file, then:

```js
scenario("glob: covers patterns", () => {
  const m = matchesPattern;
  check("** crosses folders", m("src/weather/api/fetch.mjs", "src/weather/**") && m("src/weather/x.mjs", "src/weather/**"));
  check("**/ matches zero folders", m("src/a.mjs", "src/**/a.mjs") && m("src/x/y/a.mjs", "src/**/a.mjs"));
  check("* stays in one segment", m("src/a.mjs", "src/*.mjs") && !m("src/x/a.mjs", "src/*.mjs"));
  check("? is one character", m("v1.txt", "v?.txt") && !m("v10.txt", "v?.txt"));
  check("a plain path is that file", m("platformio.ini", "platformio.ini") && !m("platformio.ini.bak", "platformio.ini"));
  check("a plain folder covers what's inside", m("src/weather/x.mjs", "src/weather") && m("src/weather/x.mjs", "src/weather/") && !m("src/weatherman.mjs", "src/weather"));
  check("dots and brackets are literal", m("a.b", "a.b") && !m("axb", "a.b") && m("[x].md", "[x].md"));
  check("./ prefix is ignored", m("src/a.mjs", "./src/*.mjs"));
});
```

- [ ] **Step 2:** Run `node test/simulate.mjs glob`. Expected: FAIL (the module doesn't exist).
- [ ] **Step 3:** Implement `matchesPattern`. A pattern with none of `*?` matches the file itself or anything under it as a folder. Otherwise compile it to an anchored RegExp: `**/` → `(?:.*/)?`, `**` → `.*`, `*` → `[^/]*`, `?` → `[^/]`, and every other character escaped.
- [ ] **Step 4:** Run `node test/simulate.mjs glob`. Expected: PASS.

### Task 2: Wiki helpers, part 1: pages, files, change kinds, covers

**Files:** create `catalog/core/bin/lib/wiki.mjs`. Test: the new `wiki atlas` scenario.

**Consumes:** `LAYOUT` (manifest.mjs), `git`, `hasCommits` (git.mjs), `listFiles`, `readText` (fsutil.mjs), `parseFrontmatter`, `matchesPattern`.

**Produces:**
- `docPages(root): string[]`: every `.md` under `LAYOUT.current_state`, repo-relative and sorted.
- `projectFiles(root): string[]`: `git ls-files --cached --others --exclude-standard`, kept only if the file exists on disk.
- `pageChanges(root, changes): Map<string, "added"|"changed"|"deleted">`: for `.md` files under `current_state` in `changes.files`. The reference is `changes.base`, or `HEAD` when there is none and the repo has commits. Pages at the reference come from one `git ls-tree -r --name-only <ref> -- <current_state dirs>`. A page at the reference and on disk is `changed`, at the reference only is `deleted`, on disk only is `added`. With no reference at all, every page on disk is `added`.
- `pageCovers(root, rel): { patterns: string[], problem: string|null }`: `covers` from the frontmatter. A string becomes a one-item list. A non-list, or a list with a non-string item, gives `problem: "<rel>: covers must be a list of paths"`.
- `coveringPages(root, pages, file): string[]`: the pages with a pattern that matches `file`.
- `deadCovers(root, pages, files): string[]`: one message per pattern that matches no file in `files`: `` `${rel}: covers pattern "${p}" matches no file` ``.

- [ ] **Step 1: Write the failing scenario start.** Add `scenario("wiki atlas: plan section, coverage and audit", …)` after `plan status`. Set up a new project, `fresh("atlas")`, with `commit: true`. Add helpers inside the scenario: `wikiPlan(slug, branch, lines, status = "created")`, which writes `docs/plans/<slug>.md` with `## Acceptance criteria` (one ticked box when the status is `implemented`) and `## Wiki` followed by `lines`, and `land(branch)`, which switches to `main`, merges with `--no-ff --no-verify`, and deletes the branch. On `feat/weather`, add `src/weather/fetch.mjs` and a test, set the commands, write `docs/wiki/weather.md` with `covers: [src/weather/**]`, and link it from `docs/wiki/README.md`. Checks for this task:

```js
v = gourd(dir, ["docs-check"]);
check("a code change whose plan has no ## Wiki section fails", v.code === 1 && v.out.includes('has no "## Wiki" section'), v.out);
wikiPlan("weather", "feat/weather", ["- create `docs/wiki/weather.md`: how the forecast is fetched.", "- update `docs/wiki/README.md`: links the page."]);
v = gourd(dir, ["verify"]);
check("create and update entries that match the branch pass", v.code === 0, v.out);
```

Also add a check that `docs-check` on a fresh project with no commits (a second `fresh` dir, no `commit: true`) exits 0. That covers review focus 4.

- [ ] **Step 2:** Run `node test/simulate.mjs atlas`. Expected: FAIL.
- [ ] **Step 3:** Implement the `wiki.mjs` functions above. The section checks that use them come in Task 4, so this task's checks go green only after Task 4. Run the glob scenario to confirm nothing else broke.

### Task 3: Wiki helpers, part 2: links, reachability, page lint

**Files:** `catalog/core/bin/lib/wiki.mjs`, `catalog/core/bin/lib/checks.mjs` (move the lint out).

**Produces:**
- `pageLinks(root, rel): { target: string, line: number }[]`: Markdown links `[text](href)` outside code fences. `http:`, `https:`, `mailto:`, `#…` and root-absolute `/…` hrefs are skipped. `#anchor` and `?query` are stripped, and the target is resolved against the page's folder to a repo-relative path.
- `brokenLinks(root, rel): string[]`: `` `${rel}:${line}: link to ${target} points at nothing` `` for each target that isn't an existing file or folder.
- `WIKI_INDEX = "docs/wiki/README.md"`.
- `reachableWiki(root): Set<string> | null`: `null` when the index is missing. Otherwise a breadth-first walk from the index through `pageLinks` to `.md` targets under `current_state`, returning every page visited.
- `lintPage(root, rel): string[]`: the history, Mermaid and unclosed-fence checks that `docsCheck` runs today, moved here unchanged with the same messages, plus `brokenLinks`. `HISTORY` and `MERMAID_START` move with it.

- [ ] **Step 1: Add failing checks** to the atlas scenario:

```js
write(join(dir, "docs/wiki/caching.md"), "# Caching\n\nSee [weather](weather.md#cache), [site](https://example.com) and `[x](nowhere.md)`.\n");
v = gourd(dir, ["docs-check"]);
check("a new wiki page the index can't reach fails", v.code === 1 && v.out.includes("docs/wiki/caching.md isn't reachable from docs/wiki/README.md"), v.out);
appendFileSync(join(dir, "docs/wiki/weather.md"), "\nCaching is on [its own page](caching.md).\n");
v = gourd(dir, ["docs-check"]);
check("reachable through a linked page counts; anchors, URLs and code spans are fine", !v.out.includes("caching.md isn't reachable") && !v.out.includes("points at nothing"), v.out);
appendFileSync(join(dir, "docs/wiki/caching.md"), "\nBroken: [gone](gone.md).\n");
v = gourd(dir, ["docs-check"]);
check("a broken relative link on a touched page fails", v.code === 1 && v.out.includes("link to docs/wiki/gone.md points at nothing"), v.out);
```

Inline code spans count as code for link detection: strip `` `…` `` spans before matching. After these checks, delete `caching.md` and the link to it, so the later checks start from a clean `feat/weather`.

- [ ] **Step 2:** Run `node test/simulate.mjs atlas`. Expected: FAIL on these checks.
- [ ] **Step 3:** Implement the functions. In `docsCheck`, replace the inline lint loop with `lintPage` over the touched `.md` files under `docs/`. History phrasing stays limited to `current_state`, as today. Add the reachability check for touched wiki pages. When `reachableWiki` returns `null`, the message is `` docs/wiki/README.md is missing. Create it: it introduces the project and links every wiki page. ``
- [ ] **Step 4:** Run `node test/simulate.mjs atlas` and `node test/simulate.mjs loop`. The history and Mermaid checks in `loop` must still pass.

### Task 4: The `## Wiki` section and its checks

**Files:** `catalog/core/bin/lib/plans.mjs`, `catalog/core/bin/lib/checks.mjs`.

**Produces:** `wikiSection(body): { found: boolean, entries: { verb, path, note, line }[], problems: string[] }` in `plans.mjs`. The section runs from the `## Wiki` heading (any level, case-insensitive) to the next heading, and code fences are skipped. An entry is a list item matching ``/^\s*[-*+]\s+(create|update|remove|keep)\s+`([^`]+)`\s*:?\s*(.*)$/i``, or ``/^\s*[-*+]\s+none\s*:?\s*(.*)$/i`` with `verb: "none"` and `path: null`. Other lines are ignored. `problems` collects:
- a path outside `current_state`: `` `${verb} \`${path}\`: only pages under docs/wiki and docs/architecture belong here` ``;
- a folder path (ending `/`) on `update` or `keep`: `` `${verb} \`${path}\`: name a page, not a folder` ``;
- `keep` or `none` with an empty note: `` `"${verb}" needs a reason` ``;
- `none` alongside other entries: `` `"none" must be the only entry` ``;
- `found` with no entries: `` `the ## Wiki section has no entries` ``.

`docsCheck(root, manifest, changes)` keeps its signature. When the branch changes non-test code:

1. Find the plan with `findPlan`. With no plan, fail with `` code changed but the branch has no plan; its "## Wiki" section says which wiki and architecture pages change (gourd-plan). ``
2. If the plan is resolved on `changes.base` (`git show <base>:<plan>` has a resolved status), skip steps 3–5. Coverage in step 6 still applies, with no `keep` entries.
3. If the section isn't found: `` `${plan} has no "## Wiki" section. List the pages this change creates, updates, removes or keeps, or "none: <why>" (.gourd/templates/plan.md).` ``. The `docs:` key is never read.
4. Add the section's `problems`, prefixed with the plan path.
5. Using `pageChanges`: `create` needs `added` (for a folder, at least one page under it `added` and none `changed` or `deleted`), `update` needs `changed`, `remove` needs `deleted` (for a folder, at least one `deleted`). Messages: `` lists create `p` but the branch doesn't add it `` (and the same shape with update/change and remove/delete). Then every page in `pageChanges` that isn't covered by a `create`, `update` or `remove` entry (folder entries cover the pages under them): `` `${p} changed on this branch but isn't in the plan's "## Wiki" section. Add "update \`${p}\`: <what changed>" (or create/remove).` `` With `none`: `` `${plan} says "none" but the branch changes ${p}.` ``
6. Coverage: for each changed non-test code file, deleted ones included, each page from `coveringPages(root, docPages(root), file)`. Patterns match the path, so deleted code still trips the page that covered it. A page counts as handled if it is in `pageChanges` or has a `keep` entry. Otherwise: `` `${page} covers ${file}, which changed. Update the page and list it as "update", or add "keep \`${page}\`: <why it is still true>" to ${plan}.` `` One message per page; name the first file that tripped it and the count of the rest.
7. A note (no failure) when changed code files match no page: `` `${n} changed code file${s} no page covers (e.g. ${first}); gourd docs-audit lists them all` ``.

Whether or not code changed: `deadCovers(root, docPages(root), projectFiles(root))` and any `pageCovers` problem fail. The old "nothing in docs/wiki, docs/architecture, docs/adr" rule and `DOC_ENTRIES` are deleted.

- [ ] **Step 1: Add failing checks** to the atlas scenario. Write each with the exact message substring from above. In order:
  - `none:` with no reason fails (`needs a reason`).
  - `none` plus another entry fails.
  - `update` on an untouched page fails (`doesn't change it`).
  - The branch changes `docs/wiki/getting-started.md` without listing it, and that fails (`isn't in the plan's "## Wiki" section`).
  - An ADR alone with `none: …` and no covered page passes (the section is what counts), and an ADR alone with no section fails.
  - Set the plan to `implemented` with a ticked box. `verify --land` passes, then still fails after an unlisted page edit (the checks run on implemented plans). Restore.
  - `land("feat/weather")`.
  - On `fix/timeout`: edit `src/weather/fetch.mjs` and its test. A plan with `none: timeout tweak` fails (`docs/wiki/weather.md covers src/weather/fetch.mjs, which changed`). `keep` with no reason fails. `` keep `docs/wiki/weather.md`: timeout only; the fetch flow on the page is unchanged. `` passes. Editing the page while it's listed `keep` fails (unlisted change). Listing it `update` passes.
  - Only the test file changes: no section is needed and no coverage trips.
  - `git rm src/weather/fetch.mjs`: the page trips (review focus 2). After `git mv src/weather src/forecast`, a dead pattern `src/weather/**` fails until `covers` is updated.
  - Old-format plan: a `created` plan with `docs: affected` and `## Docs affected` fails with `has no "## Wiki" section`, and the output doesn't mention `docs:` (review focus 1).
  - CI: detached checkout with `GOURD_BASE` and `GITHUB_HEAD_REF` gives the same verdicts as on the branch (review focus 3).
  - Dead coverage on an untouched page: commit to `main` (`--no-verify`) a page covering `src/nothing/**`. Any branch, docs-only included, fails with `covers pattern "src/nothing/**" matches no file`. Remove it.
  - Ignored files: add `build/` to `.gitignore`, create `build/out.js`, and give a page `covers: [build/**]`. That fails as matching nothing.
- [ ] **Step 2:** Run `node test/simulate.mjs atlas`. Expected: FAIL on these checks.
- [ ] **Step 3:** Implement `wikiSection` and the new `docsCheck`. Update the header comment in `checks.mjs`.
- [ ] **Step 4:** Run `node test/simulate.mjs atlas`. Expected: PASS. `npm test` is expected to fail in `loop`, `plan status`, `all agents` and `adopt` until Task 7.

### Task 5: `gourd docs-audit`

**Files:** `catalog/core/bin/lib/wiki.mjs`, `catalog/core/bin/gourd.mjs`.

**Produces:** `docsAudit(root): { name: "docs-audit", status: "pass"|"fail", details: string[] }`, which runs over all of `docPages(root)`:
- `lintPage` on every page, and `pageCovers` problems;
- wiki pages (other than the index) not in `reachableWiki`: `` `${p} isn't reachable from docs/wiki/README.md` ``;
- the missing-index message when `reachableWiki` is `null` and `docs/wiki/` has pages;
- `deadCovers`;
- uncovered code, reported only: code files from `projectFiles` (using `isCode` and not `isTestPath`, both exported from `checks.mjs`; import them from there) that no page covers, grouped by first path segment: `` `uncovered: ${folder}/ (${n} file${s})` ``, files at the root as `uncovered: ${file}`.

`status` is `fail` when anything other than the uncovered lines is found. With nothing at all: `details: ["the wiki and architecture are consistent"]`.

In `gourd.mjs`, add `case "docs-audit": printCheck(docsAudit(ROOT)); break;` (a manifest isn't needed) and this help line under `docs-check`:

```
  docs-audit          the whole wiki and architecture: links, reachability, covers, lint; lists uncovered code
```

Also change the `docs-check` help line to `the branch's docs: the plan's ## Wiki section, covered pages, lint of changed pages`.

- [ ] **Step 1: Add failing checks** at the end of the atlas scenario:

```js
write(join(dir, "docs/wiki/orphan.md"), "# Orphan\n\nNothing links here. [x](missing.md)\n");
let a = gourd(dir, ["docs-audit"]);
check("docs-audit fails on an orphan page and a broken link", a.code === 1 && a.out.includes("docs/wiki/orphan.md isn't reachable") && a.out.includes("link to docs/wiki/missing.md points at nothing"), a.out);
unlinkSync(join(dir, "docs/wiki/orphan.md"));
write(join(dir, "tools/gen.mjs"), "export {};\n");
a = gourd(dir, ["docs-audit"]);
check("uncovered code is reported but doesn't fail the audit", a.code === 0 && a.out.includes("uncovered: tools/ (1 file)"), a.out);
```

Plus a check that a dead pattern on an untouched page shows up in `docs-audit` and makes it exit 1.
- [ ] **Step 2:** Run `node test/simulate.mjs atlas`. Expected: FAIL.
- [ ] **Step 3:** Implement `docsAudit` and wire the CLI.
- [ ] **Step 4:** Run `node test/simulate.mjs atlas`. Expected: PASS.

### Task 6: What gourd installs: templates, guides, skills, skeleton

**Files:** `catalog/core/templates/{plan,wiki-page,architecture}.md`, `catalog/core/guides/docs.md`, `catalog/core/skills/{gourd-plan,gourd-docs,gourd-task,gourd-adopt}/SKILL.md`, `catalog/core/bin/lib/sync.mjs` (`docsBlock`), `src/skeleton.mjs`, `src/generate.mjs`.

Content comes from spec §1, §3 (coverage guidance), §5, §6 and §7. Specifically:

- `plan.md`: drop `docs: affected` from the frontmatter. Replace `## Docs affected` with `## Wiki`: one line on the verbs, then three example entries (`create`, `update`, `keep`) and a commented `none:` alternative, as in spec §1.
- `wiki-page.md`: frontmatter with a commented `covers:` example, then `# <Feature, service or part of the project>`, a sentence on what it is, `## How it works`, `## Using it` (commands or steps, when there are any), and `## Design` linking the architecture page(s). Drop the how-to-only shape.
- `architecture.md`: `covers:` in frontmatter, and the opening line saying one problem per page.
- `docs.md`: the table rows for Wiki and Architecture rewritten per spec §"What the wiki and architecture are". A new section, "The atlas": the index, explaining rather than linking, linking down to architecture. "Freshness" is replaced by "The plan's Wiki section" and "Coverage", which includes the guidance on choosing patterns from spec §3. "Audit" points to `gourd docs-audit` and `gourd-docs`. Bump `last_verified` to the day you edit it.
- `gourd-plan`: the **Docs affected** bullet becomes **Wiki**: how to choose pages, the verbs, `keep` as a statement that the page is still true, and `none` for changes no page describes. Tell the agent to run `gourd docs-check` once code changes, to see which covered pages are hit. Gate section: add the wiki section and coverage.
- `gourd-docs`: steps follow the plan's `## Wiki` section; new pages get `covers` and an index link. Add `## Audit` with the procedure from spec §6 (branch `docs/wiki-audit`, run `gourd docs-audit`, read code against the wiki, write the plan `docs/plans/wiki-audit.md` with one criterion per repair, show it, wait). Rewrite the Gate section for the new checks. Keep the description starting "Use when" and add "or when asked to audit the wiki".
- `gourd-task` step 5: "Use **gourd-docs** to make the pages in the plan's `## Wiki` section true, …".
- `gourd-adopt`: the plan frontmatter example loses nothing (it has no `docs:`), but the step that writes the plan says to fill `## Wiki` with `create` folder entries for the pages it moves (for example `` create `docs/wiki/`: moved from docs/concepts ``). The final docs step points to the audit in `gourd-docs`.
- `docsBlock()` in `sync.mjs`: add a line saying every plan has a `## Wiki` section, and that the wiki's front page is `docs/wiki/README.md`.
- `src/skeleton.mjs`: new `wikiIndex(m)`, an index page that introduces the project in a sentence and links `getting-started.md`, `running-tests.md` and `../architecture/overview.md`. The README line at :34 links `docs/wiki/README.md`. Starting pages get no `covers`, because a new project has no code. Write the index in `generate.mjs` with `once("docs/wiki/README.md", t.wikiIndex(manifest))`.

- [ ] **Step 1: Add failing checks** to `setup --config: one agent` (simulate.mjs:114):

```js
check("new projects get a wiki front page linking the starting pages", ["getting-started.md", "running-tests.md"].every((p) => read(join(dir, "docs/wiki/README.md")).includes(p)));
check("the plan template has a ## Wiki section and no docs: key", read(join(dir, ".gourd/templates/plan.md")).includes("## Wiki") && !/^docs:/m.test(read(join(dir, ".gourd/templates/plan.md"))));
check("gourd-docs has the audit procedure", read(join(dir, ".gourd/skills/gourd-docs/SKILL.md")).includes("gourd docs-audit"));
```

Also add `docs/wiki/README.md` to the "docs folders and starting docs" list at :124.
- [ ] **Step 2:** Run `node test/simulate.mjs "one agent"`. Expected: FAIL.
- [ ] **Step 3:** Make the edits. Run humanizer over the guide, templates and skill prose (not code blocks).
- [ ] **Step 4:** Run `node test/simulate.mjs "one agent"`. Expected: PASS.

### Task 7: Move the existing scenarios to the new rules

**Files:** `test/simulate.mjs`.

- `agent loop` (:280): the `notes-api` plan gets `## Wiki` with `` update `docs/architecture/overview.md` ``, plus entries for every page the scenario touches (`flow.md` is `create`; the history-phrasing edit to `getting-started.md` is reverted before the final verify, so it needs none). "docs gate still fails until docs change" now fails on the `update` entry until `overview.md` changes. The `title-trim` and `rename` plans drop `docs: not-affected` and get `` ## Wiki\n\n- none: <reason> ``. The check "plan with docs: not-affected lets a docs-free change pass" becomes "a plan with "none: <reason>" lets a docs-free change pass". The detached-CI check at :379 asserts that the output includes the none reason instead of `not-affected`.
- `plan status` (:399): the `plan()` helper adds `` ## Wiki\n\n- update `docs/architecture/overview.md`: sharing by link.\n ``.
- `setup --config: all agents` (:153): the `docs/extra` branch also links `extra.md` from `docs/wiki/README.md`.
- The adopt scenarios: add a `## Wiki` section to `adopt-bittergourd.md` (:787) that matches what the fixture moves (`create` folder entries), so `adopt finish` still verifies green.

- [ ] **Step 1:** Run `npm test` and note every failing check.
- [ ] **Step 2:** Make the edits above.
- [ ] **Step 3:** Run `npm test`. Expected: all scenarios pass, apart from the live humanizer fetch when offline (it skips itself).

### Task 8: Records and release

**Files:** create `docs/adr/0013-wiki-is-the-atlas.md`; modify `docs/architecture/overview.md`, `docs/bittergourd-build-spec.md`, `README.md`, `package.json`.

- ADR 0013, "The wiki is the project's atlas, held to the plan and to the code it covers", `status: accepted`, `date:` today. Context: the drift, and the three gaps from the spec's intent. Decision: spec §1–§6 in brief. Consequences: friction on small changes in covered code (one `keep` line), and that upgraded projects' live plans need the section. It amends ADR 0008's "docs changed with code" gate and doesn't supersede 0008. Link it from the overview's Decisions list.
- `overview.md`: add rows for `glob.mjs` and `wiki.mjs`, update the Gates and Plan lifecycle rows, and add `docs-audit` to the CLI row.
- Build spec: the Docs gate row at :110, a "Done in v0.4.0" section, the scenario and check counts from `npm test`'s summary, and the version on line 3.
- README: the gates table row for docs, the docs section (:127, :179), and an upgrade note for 0.4.0 (live plans need `## Wiki`; the `docs:` key is ignored). The version line at :228.
- `package.json`: `"version": "0.4.0"`.

- [ ] **Step 1:** Make the edits, then run humanizer over the ADR, README and doc prose.
- [ ] **Step 2:** Run `npm test`. Expected: PASS.
- [ ] **Step 3:** Tick this plan's acceptance criteria against the code, set `status: implemented`, and suggest a commit message to the person:

```
feat(docs): hold the wiki to the plan and to the code it covers
```
