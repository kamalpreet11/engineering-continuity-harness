---
name: gourd-land
description: "Use after the user has committed work on a branch. Rebases onto main, opens a PR, waits for checks, and lands it with rebase-and-merge."
---

# Land a branch

Only after the user has committed. Nothing reaches `main` except through a PR with green checks.

1. `git fetch origin` and `git rebase origin/main`. Resolve conflicts, rerun `.gourd/bin/gourd verify --land`, and if the rebase changed anything, ask the user to review and amend or commit.
2. Ask the user before pushing: `git push -u origin <branch>` (after a rebase, `--force-with-lease` on your own branch only, never on main).
3. Open the PR: `gh pr create --fill` if `gh` is available; otherwise give the user the compare URL. The PR body links the plan.
4. Wait for the checks. If `.github/workflows/gourd.yml` exists, wait for CI (`gh pr checks --watch`). If it doesn't, the project has no CI and the checks are local: run the full `.gourd/bin/gourd verify --land` and show the result. If a check fails, fix it on the branch, run verify, and hand back for a commit.
5. When checks are green and the user approves, merge with **Rebase and merge** (`gh pr merge --rebase --delete-branch`). History stays linear.
6. `git switch main && git pull --ff-only`.

Never push to `main` directly; the pre-push hook and branch protection block it.

`--land` fails while the branch's plan is still `created`. A branch lands finished work: the plan must be `implemented`, with every acceptance criterion ticked (gourd-task, step 6). A branch that only records a dropped plan, with no code, can land it as `rejected` or `superseded`.
