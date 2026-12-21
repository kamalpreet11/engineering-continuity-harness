---
name: gourd-docs
description: "Use after changing code, before handing work back, whenever writing or editing a wiki or architecture page, and when asked to audit the wiki. Makes the pages in the plan's ## Wiki section describe the system as it is now, then runs the humanizer skill so people can read them."
---

# Keep the docs current

The wiki explains the project as it is now, for people; the architecture pages state each design precisely. Rules: `.gourd/guides/docs.md` and `.gourd/guides/writing.md`.

1. Read the plan's `## Wiki` section. It lists the pages this change creates, updates, removes or keeps. If the work turned out different from the plan, fix the section while the plan is still `created`.
2. Run `.gourd/bin/gourd docs-check`. It names any page whose `covers` matches code you changed. For each one, either update the page and list it as `update`, or list it as `keep` with the reason it is still true.
3. **Wiki** (`docs/wiki/`): explain what changed for a reader: new features, services, behaviour, config, commands, setup. A new part of the project gets a new page from `.gourd/templates/wiki-page.md`, with `covers` naming its code, and a link from `docs/wiki/README.md` (or from a page the front page links). A page explains in prose; it isn't a list of links.
4. **Architecture** (`docs/architecture/`): update the page for each design that changed, one problem per page, from `.gourd/templates/architecture.md`. Use Mermaid, and keep diagrams small enough to read. Link it from the wiki page that explains that part.
5. **Present tense only.** No "previously", "we used to", "was changed to", no change notes. If the reason for a change matters, it goes in an ADR (gourd-adr) and the page links to it.
6. Rewrite rather than append. A page that grows a "Notes" or "Changes" section at the bottom is drifting.
7. **Humanize.** Run the **humanizer** skill (`.agents/skills/humanizer/SKILL.md`) over every wiki and architecture page you wrote or changed, and over any README you touched. Give it the prose, not the code blocks, tables of commands or Mermaid. Then check the result against the code: every fact, command, path, number and name must survive unchanged. Humanizer changes how a page reads, never what it says.
8. Run `.gourd/bin/gourd docs-check` again.

## Audit

When the person asks for a wiki audit, or at the end of adoption:

1. Work on a branch: `git switch -c docs/wiki-audit`.
2. Run `.gourd/bin/gourd docs-audit` for the mechanical problems: broken links, pages the front page can't reach, dead `covers`, history phrasing, code no page covers.
3. Read the code and the wiki side by side. List what the project has that no page explains, what pages say that the code contradicts, history and monologue to cut, pages to split, merge or move to architecture, and the `covers` each page should have.
4. Write the findings as a plan, `docs/plans/wiki-audit.md` (gourd-plan), with one acceptance criterion per repair and every page in its `## Wiki` section. Show it to the person and wait for a go-ahead. Change nothing until then.
5. Make the repairs with the steps above.

## Gate

`gourd docs-check` (part of `gourd verify`) fails when the branch changes code and:

- its plan has no `## Wiki` section, or `keep` or `none` without a reason;
- a `create`, `update` or `remove` didn't happen, or the branch changed a page the section doesn't list;
- a page's `covers` matches changed code and the page neither changed nor is listed as `keep`.

On any branch it also fails when a `covers` pattern matches no file, and, on the pages the branch changed, on history phrasing, malformed Mermaid, broken links, and a new wiki page that `docs/wiki/README.md` can't reach.
