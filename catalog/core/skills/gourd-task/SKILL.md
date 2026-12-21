---
name: gourd-task
description: "Use at the start of any task in this repo: a feature, fix, refactor, docs change or question that may lead to edits. Checks the branch and plan, then routes to the next skill."
---

# Start a task

Every task runs the same loop. Do the steps in order and don't skip ahead.

If `.gourd/manifest.yaml` has `adoption: pending`, this project is still moving over to Bittergourd. Use **gourd-adopt** instead, and start other work only after it's finished.

1. **Get off main.** Run `git symbolic-ref --short HEAD`. If it prints `main`, create a branch before touching any file: `git switch -c <type>/<slug>`, where type is `feat`, `fix`, `refactor`, `docs`, `test` or `chore`, and slug is a few words in kebab-case (`feat/shared-lists`). The pre-commit hook blocks commits on main, and some agents block edits there too.
2. **Have a plan.** The plan for `<type>/<slug>` is `docs/plans/<slug>.md`.
   - The user gave you a plan: save it there in the template's shape, filling gaps only with what they said.
   - No plan: use the **gourd-plan** skill. If the task is unclear, ask the user one short question first.
3. **Tests first, for every code change.** Use **gourd-tdd**, whether the work is an endpoint, a business rule, a migration, a bug fix or a screen; its table says which test to write first. `gourd verify` fails code changes that come without test changes.
4. **Implement until green.** `.gourd/bin/gourd verify` must pass: the build and tests succeed, and the gates are clean.
5. **Docs.** Use **gourd-docs** to make the pages in the plan's `## Wiki` section describe the new current state; it finishes with the **humanizer** skill, because those pages are for people. Use **gourd-adr** if you made an architecturally significant decision.
6. **Hand over.** Run `.gourd/bin/gourd verify` and fix what it finds, the plan's `## Wiki` section included, while the plan is still `created`: once it is `implemented` you can't edit it. Then check the plan's acceptance criteria one by one against what the code now does. Tick each box that is met; if one isn't, go back to step 3. When every box is ticked, set `status: implemented` in the same edit; that is the plan's last edit, and the guard locks it afterwards. Run `.gourd/bin/gourd verify --land`. Tell the user the work is ready and needs committing, and suggest a Conventional Commit message (`feat(lists): share a list by link`). Do not commit, push, or offer to.
7. **Land.** After the user has committed, use **gourd-land**.

## Where things are

- The build and test commands `gourd verify` runs: `commands` in `.gourd/manifest.yaml`. A project with no code yet has none; the task that adds the first code sets them, and records the stack it chose in an ADR (gourd-adr).
- Standards: `.gourd/guides/` (testing, git, docs, writing).

## Done means

`gourd verify --land` passes: every acceptance criterion is ticked and the plan says `status: implemented`, the build and tests pass, and the docs describe what the code now does.

If the user drops the work, set `status: rejected` with a `rejected_reason`. If another plan replaces it, set `status: superseded` with `superseded_by`.
