// Text for the files a new project starts with. Plain functions of the manifest.

const today = () => new Date().toISOString().slice(0, 10);

export function gourdReadme() {
  return `# .gourd

This folder is the project's harness, installed by Bittergourd. It holds the engineering process for working with coding agents: branch, plan, tests first, docs, land. Coding agents read it through AGENTS.md; people can read it too.

| Path | What it holds |
| --- | --- |
| \`manifest.yaml\` | The project's settings, and the build and test commands \`gourd verify\` runs. The single source of truth. |
| \`skills/\` | The process, as skills: gourd-task, gourd-plan, gourd-tdd, gourd-docs, gourd-adr, gourd-land. |
| \`external-skills.yaml\` | Skills from other repos that those skills need (humanizer). They're installed with the skills CLI into \`.agents/skills/\` and pinned in \`skills-lock.json\`. |
| \`guides/\` | Standards: writing, testing, git, docs. |
| \`templates/\` | Plan, ADR, wiki page and architecture templates. |
| \`bin/\` | The \`gourd\` CLI and its gates. |
| \`hooks/\` | Git hooks, active through \`core.hooksPath\`. |

Everything here is rewritten by \`gourd upgrade\` and \`gourd sync\`, except the \`commands\` in the manifest. Skills of your own go in your agent's folder (\`.claude/skills/\`, \`.agents/skills/\`); gourd leaves them alone.
`;
}

export function rootReadme(m) {
  return `# ${m.project.name}

## Working on this project

Every change follows the same loop: a branch, a plan, tests first, then code, then docs. Coding agents follow it through [AGENTS.md](AGENTS.md); the steps are in \`.gourd/skills/gourd-task/SKILL.md\`.

- Check your machine: \`.gourd/bin/gourd doctor\`
- Check the project: \`.gourd/bin/gourd verify\`

Guides for people are in [docs/wiki](docs/wiki/getting-started.md). The current design is in [docs/architecture](docs/architecture/overview.md), and the reasons behind it are in [docs/adr](docs/adr/).
`;
}

export function gitignore() {
  return ["# Secrets: commit only .env.example files", ".env", ".env.*", "!.env.example", "", "# Machine-local: where Bittergourd lives", ".gourd/local/", "", ".DS_Store", ".idea/", ".vscode/*", "!.vscode/extensions.json", "*.log"].join("\n") + "\n";
}

export function plansReadme() {
  return `# Plans

One plan per task, named after the branch: \`feat/notes-api\` → \`notes-api.md\`. Start from \`.gourd/templates/plan.md\`; the gourd-plan skill writes it.

A plan holds the acceptance criteria and the test list. \`gourd verify\` fails when a branch changes code and its plan is missing.
`;
}

export function adr0001() {
  return `---
status: accepted
date: ${today()}
---

# 0001. Record architecture decisions

## Context

Wiki and architecture docs describe the system as it is now. The reasons behind it need a home that doesn't go stale.

## Decision

Every architecturally significant decision gets an ADR in \`docs/adr/\`, numbered in order. An ADR is never edited after it's accepted; a new ADR supersedes it and links back.

## Consequences

The "why" lives in one place. Wiki and architecture pages stay in the present tense.
`;
}

export function adr0002(m) {
  return `---
status: accepted
date: ${today()}
---

# 0002. Engineering process

## Context

The project was set up with Bittergourd, so coding agents and people work the same way from the first commit. The settings are in \`.gourd/manifest.yaml\`.

## Decision

- Work happens on a branch, never on \`main\`, and lands through a pull request.
- Each task has a plan in \`docs/plans/\`, tests are written before the code, and docs are updated with it.
- Commit messages follow Conventional Commits.
- CI: ${m.ci === "github" ? "GitHub Actions runs \`gourd verify\` on every pull request" : "none; the checks run locally in the git hooks"}.
- Coding agents: ${m.agents.join(", ")}.

## Consequences

The git hooks and \`gourd verify\` enforce the rules. The stack is chosen by the first tasks, each recorded in its own ADR.
`;
}

export function architecture(m) {
  return `# Architecture overview

${m.project.name} has no code yet. The first task that adds code describes the system here: its parts, how they connect, and a Mermaid diagram. The decisions behind it go in \`docs/adr/\`.
`;
}

export function wikiGettingStarted(m) {
  return `# Getting started

1. Clone the repo and run \`.gourd/bin/gourd doctor\`. It lists the tools this project needs and anything missing on your machine.
2. Run \`.gourd/bin/gourd sync\` once per clone. It turns on the git hooks.
3. Run \`.gourd/bin/gourd verify\`. It builds the code, runs the tests and checks the plan and docs.

## How work happens

Work never happens on \`main\`. Each task gets a branch (\`feat/<slug>\`), a plan in \`docs/plans/\`, tests before code, and doc updates before it lands. A coding agent follows this loop on its own through \`AGENTS.md\`; you review and commit.

Pages in \`docs/wiki/\` and \`docs/architecture/\` are for people. The agent runs them through the humanizer skill (\`.agents/skills/humanizer/\`) before handing back, so they read like a person wrote them. Humanizer comes from its own repo, pinned in \`skills-lock.json\`; \`.gourd/bin/gourd doctor\` says when there's a newer version, and \`npx skills update humanizer\` brings it in.
`;
}

export function wikiRunningTests(m) {
  return `# Running tests

\`.gourd/bin/gourd verify\` runs the build and test commands in \`.gourd/manifest.yaml\` (\`commands.build\`, \`commands.test\`), then the plan, tests and docs checks. The pre-push hook runs it with \`--fast\`.${m.ci === "github" ? " On every pull request, GitHub Actions runs the full \`gourd verify\` again." : " There is no CI, so run the full \`gourd verify\` before you merge."}

Until the project has code, the commands are empty and \`gourd verify\` skips them. The task that adds the first code sets them.
`;
}

export function ciWorkflow() {
  return `# Managed by Bittergourd. Runs the same gates as \`gourd verify\` on every PR and on main.
name: gourd
on:
  pull_request:
  push:
    branches: [main]
jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - name: gourd verify
        run: .gourd/bin/gourd verify
        env:
          GOURD_BASE: \${{ github.event.pull_request.base.sha }}
          GOURD_BRANCH: \${{ github.head_ref }}
`;
}

// The first plan in an adopted project: what the scan found, and the
// reconciliation the agent does with the gourd-adopt skill.
export function adoptionPlan(m, s, branch) {
  const c = { ...s.conventions, ...(m.conventions || {}) };
  const plans = `${c.plans_dir === "." ? "" : `${c.plans_dir}/`}${c.plan_prefix}<name>.md`;
  const conv = [
    ["Plans", `\`${plans}\``, s.found.plans ? "found in the repo" : "gourd's default (none found)"],
    ["Decisions", `\`${c.adr_dir}/\``, s.found.adr ? "found in the repo" : "gourd's default (none found)"],
    ["Current-state docs", c.current_state.map((d) => `\`${d}\``).join(", "), s.found.currentState ? "found in the repo" : "gourd's default (none found)"],
    ["Commit messages", c.commits === "any" ? "the project's own style" : "Conventional Commits", `${Math.round(s.commits.conventionalShare * 100)}% of the last 50 commits are Conventional`],
    ["Git hooks", c.hooks_chain ? `\`${c.hooks_chain}/\` runs first, then gourd's` : "none of the project's own", c.hooks_chain ? "chained, not replaced" : ""],
  ];
  const files = s.instructions.map((i) => `- \`${i.path}\` (${i.kind})`).join("\n") || "- none";
  const decisions = [];
  if (s.history.mostlyOnMain) decisions.push(`- [ ] **Work on branches.** ${s.history.commits - s.history.merges} of ${s.history.commits} commits went straight to the main branch. From now on the hooks block commits and pushes there, and every task lands through a pull request. Confirm, or say how to phase it in.`);
  if (c.commits === "any") decisions.push("- [ ] **Commit messages.** gourd keeps the project's own style and its hooks; it adds no format check of its own. Confirm.");
  decisions.push("- [ ] Conflicts found while reconciling (the agent adds them here).");
  const today = new Date().toISOString().slice(0, 10);
  return `---
status: created
created: ${today}
updated: ${today}
branch: ${branch}
docs: not-affected
tests: not-affected
tests_reason: Adoption adds the harness and reconciles agent instructions; it changes no code.
---

# Adopt Bittergourd

## Goal

Bring this project under Bittergourd's loop (a branch per task, a plan, tests first, current docs, a pull request to land) without losing any rule the project already gives its agents. The agent does this with the \`gourd-adopt\` skill; the owner settles the conflicts.

## What the scan found

Conventions gourd follows in this project (\`conventions\` in \`.gourd/manifest.yaml\`):

| Setting | Value | Why |
| --- | --- | --- |
${conv.map((r) => `| ${r.join(" | ")} |`).join("\n")}

Agent instructions and process files:

${files}

History: ${s.history.commits} commits, ${s.history.merges} merges.

Build and test commands found (run them before setting \`commands\` in the manifest):

${s.buildCandidates.map((b) => `- \`${b}\``).join("\n") || "- none found"}

## Reconciliation

Filled in by the agent with the \`gourd-adopt\` skill: one row per rule, each citing the file it came from.

| Gourd rule | The project's rule (file) | Verdict | Change |
| --- | --- | --- | --- |
| Branch per task, never on main | | | |
| A plan before code | | | |
| Tests first | | | |
| Docs kept current | | | |
| Decisions recorded | | | |
| Commit message format | | | |
| The person commits | | | |
| Landing through a PR | | | |
| Humanizer on people-facing docs | | | |
| \`gourd verify\` before done | | | |

Verdicts: same, extends, project's convention, conflict, gourd only. Rules the project has that gourd doesn't cover are kept as they are and listed below the table.

## Decisions for the owner

${decisions.join("\n")}

## Acceptance criteria

- [ ] Every rule in the files above is accounted for, in the table or in the list below it, with the file it came from.
- [ ] No rule of the project's is deleted, moved or reworded without the owner's approval.
- [ ] Every conflict is listed under Decisions for the owner and settled there.
- [ ] \`commands.build\` and \`commands.test\` in \`.gourd/manifest.yaml\` are commands that pass today, or are left empty with a reason here.
- [ ] \`.gourd/bin/gourd verify\` passes.

## Rejected Alternatives

- Replacing the project's instructions with gourd's: it would drop rules only this project knows, and nobody could review what was lost.
- Adding gourd's instructions beside the project's without reconciling them: agents would get two answers to the same question.

## Out of scope

- Moving project knowledge out of agent instruction files into docs, and writing current-state docs for the existing system. Both are follow-up tasks with plans of their own.
`;
}
