---
name: gourd-adopt
description: "Use when Bittergourd has just been added to an existing project (there is an adoption plan and the branch is chore/adopt-bittergourd), or when the project's own agent instructions change and may disagree with gourd's rules. Reconciles the project's instructions with gourd's process rule by rule, without losing any of the project's rules."
---

# Adopt Bittergourd into an existing project

The project already guides its agents, often in detail. Your job is to fit gourd's loop to what's there. Nothing of the project's is deleted, moved or reworded without the owner's approval, and every conflict goes to the owner.

Work on the adoption branch. The adoption plan in the project's plans folder (`adopt-bittergourd`, named in the project's style) lists what the scan found: the instruction files, the conventions gourd now follows, the git history and candidate build and test commands.

## 1. Read everything first

Read every file the plan lists, in full. Then follow what they point to:

- files they import (`@path`) or tell the agent to read first (an index, a router, a system prompt)
- agent settings: `plansDirectory`, hooks that run on edits, attribution, enabled plugins (a plugin can bring its own planning or TDD skills)
- slash commands and agent hook texts, step by step: they are process rules too
- git hooks in the folder the plan names, and what they enforce

If an instruction file holds a secret, a credential or a test password, don't copy it into anything you write. List the file for the owner under Decisions.

## 2. Sort what you read

Split each file into four kinds of content:

| Kind | Examples | What happens |
| --- | --- | --- |
| Process rules | branching, plans, tests, docs, decisions, commits, landing, tickets, what to do before and after work | Reconciled against gourd, below |
| Project rules | architecture layering, migration safety, tenancy, which API to use for text input, writing style | Kept word for word |
| Knowledge | overview, architecture, operations, incidents, commands, tech stack | Kept word for word |
| Pointers | an org-wide section shared by several repos (an org map, server rules) | Never changed |

## 3. Reconcile each process rule

For each row in the plan's table, find the project's rule on the same question and give it a verdict:

| Verdict | When | What you do |
| --- | --- | --- |
| same | Both rules say the same | The project's wording stays the source. Don't add gourd's text beside it. |
| extends | The project's rule is stricter or adds detail: a "Rejected Alternatives" section in every plan, decisions only when reversing them costs weeks | Keep it. gourd's gate still runs; the project's rule adds to it. |
| project's convention | Same rule, different place or format: plans named `PLAN-<name>.md`, decisions in `docs/decisions/`, current-state docs in `docs/concepts/`, plain imperative commit messages | gourd follows the project. Check `conventions` in `.gourd/manifest.yaml` and fix anything the scan got wrong. Don't move or rename the project's files. |
| conflict | The two can't both hold: commits straight to main against a branch per task, "commit after each step" against "the person commits" | Add it under Decisions for the owner, quoting both rules with their files. Don't settle it yourself. |
| gourd only | The project says nothing on this | gourd's rule applies. Nothing to edit; the `AGENTS.md` block already points to it. |

Process rules gourd doesn't cover stay as they are: tickets and sprint trackers, knowledge stores and memory servers, release logs, doc-index rebuild hooks, required tools per area of the code. List them under the table so the owner sees they were read. Where one meets the loop, write down how they fit together. For example, a ticket ID goes into the branch name (`feat/KIN-047-goal-sharing`) and the plan's frontmatter, and a post-work checklist runs after `gourd verify` and before the hand-over.

Conflicts and overlaps to look for:

- **Commits on main.** The plan says how many commits went straight to the main branch. gourd's hooks block that from now on. Owner's call: confirm, or say how to phase it in.
- **Who commits.** Instructions that tell the agent to commit, or to commit after each step. In gourd, the agent suggests a message and the person commits.
- **Commit format.** If the project has its own rules or hook, gourd's format check stays off (`conventions.commits: any`) and the project's hook runs first.
- **Two places for plans.** The project's plan files and another set, such as a plugin's specs folder or plans inside tickets. Settle on one with the owner; gourd's plan gate reads `conventions.plans_dir`.
- **Two skills for one step.** A plugin's TDD or planning skill and gourd's. One leads; ask which.
- **Docs rules.** "Don't update docs from code inspection, only within a plan" fits gourd-docs, because docs change inside the task's plan. That's extends, not a conflict.

## 4. Make the changes, small

After the owner has settled the conflicts:

- If the scan got a path or style wrong, edit `conventions` in `.gourd/manifest.yaml` and run `.gourd/bin/gourd sync`.
- Where the owner chose gourd's rule over the project's, change the project's file at that one rule: replace it with a one-line pointer to the gourd skill or guide that now owns it. Touch nothing else in the file.
- Where the owner kept the project's rule against gourd's, record the choice in the plan, and change `conventions` if it's one gourd can follow.
- gourd's managed blocks (between `<!-- gourd:begin -->` and `<!-- gourd:end -->`) are rewritten by `gourd sync`, so put nothing of your own inside them. You can move a block within its file, for example below the file's title; sync keeps it where it is.
- Don't move knowledge out of instruction files in this task. That's a follow-up with its own plan.

## 5. Set the build and test commands

Run each candidate command in the plan. Set `commands.build` and `commands.test` in `.gourd/manifest.yaml` to the ones that pass and finish quickly enough to run before every push. For a repo with several parts, chain them: `cd backend && npm test && cd ../web && npm run build`. If the tests fail today, leave `commands` empty and say why in the plan; fixing them is a task of its own.

## 6. Finish

1. Fill the plan's table and the list under it, and tick the acceptance criteria.
2. If the project tracks a status in its plans (`status: created | implemented`), set this plan's status the way it does.
3. Run `.gourd/bin/gourd verify`. It must pass.
4. Hand over: say the work is ready to commit on the adoption branch, and suggest a commit message in the project's style. Then gourd-land.
5. Suggest the first follow-up: a task that writes or refreshes the current-state docs for the existing system.

## Gate

`gourd verify` checks the wiring (hooks, agent links, humanizer) and the plan. Nothing can check the reconciliation itself; the owner reviews it in the pull request. Keep every change small and traceable to a row in the table.
