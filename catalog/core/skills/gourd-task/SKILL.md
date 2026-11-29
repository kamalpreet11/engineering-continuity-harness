---
name: gourd-task
description: "Use at the start of any task in this repo: a feature, fix, refactor, docs change or question that may lead to edits. Checks the branch and plan, then routes to the next skill."
---

# Start a task

Every task runs the same loop. Do the steps in order and don't skip ahead.

1. **Get off main.** Run `git symbolic-ref --short HEAD`. If it prints `main`, create a branch before touching any file: `git switch -c <type>/<slug>`, where type is `feat`, `fix`, `refactor`, `docs`, `test` or `chore`, and slug is a few words in kebab-case (`feat/shared-lists`). The pre-commit hook blocks commits on main, and some agents block edits there too.
2. **Have a plan.** The plan for `<type>/<slug>` is `docs/plans/<slug>.md`.
   - The user gave you a plan: save it there in the template's shape, filling gaps only with what they said.
   - No plan: use the **gourd-plan** skill. If the task is unclear, ask the user one short question first.
3. **Tests first, for every code change.** Use **gourd-tdd**, whether the work is a backend endpoint, a use case, a migration, a bug fix or a screen; its table says which test to write first. If the task touches a screen or page, also write the end-to-end flow first with **gourd-e2e**. `gourd verify` fails code changes that come without test changes.
4. **Implement until green.** `.gourd/bin/gourd verify` must pass: every module builds, unit and end-to-end tests pass, and the gates are clean.
5. **Docs.** Use **gourd-docs** to bring the wiki and architecture to the new current state; it finishes with the **humanizer** skill, because those pages are for people. Use **gourd-adr** if you made an architecturally significant decision, and **gourd-analytics** if user-visible behaviour changed.
6. **Hand over.** Run `.gourd/bin/gourd verify` once more. Tell the user the work is ready and needs committing, and suggest a Conventional Commit message (`feat(lists): share a list by link`). Do not commit, push, or offer to.
7. **Land.** After the user has committed, use **gourd-land**.

## Where things are

- The module you'll work in, its build and test commands: `.gourd/manifest.yaml` and `.gourd/modules/<kind>/module.yaml`.
- A module folder with only a README has no code yet. Its skill (`gourd-<kind>`) says how to create it.
- Standards: `.gourd/guides/`. Read the guide for the module's kind before writing code in it.

## Done means

`gourd verify` passes, the plan's acceptance criteria are met, and the docs describe what the code now does.
