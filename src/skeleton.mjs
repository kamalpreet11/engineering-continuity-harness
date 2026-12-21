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

The [wiki](docs/wiki/README.md) explains the project for people. The current design is in [docs/architecture](docs/architecture/overview.md), and the reasons behind it are in [docs/adr](docs/adr/).
`;
}

export function gitignore() {
  return ["# Secrets: commit only .env.example files", ".env", ".env.*", "!.env.example", "", "# Machine-local: where Bittergourd lives", ".gourd/local/", "", ".DS_Store", ".idea/", ".vscode/*", "!.vscode/extensions.json", "*.log"].join("\n") + "\n";
}

export function plansReadme() {
  return `# Plans

One plan per task, named after the branch: \`feat/notes-api\` → \`notes-api.md\`. Start from \`.gourd/templates/plan.md\`; the gourd-plan skill writes it.

A plan holds the acceptance criteria and the test list, and a \`status\`: \`created\` while the work is live, \`implemented\` once every acceptance criterion is ticked, or \`superseded\` or \`rejected\` if it is dropped. A resolved plan is never edited again; new work gets a new plan.

\`gourd verify\` fails when a branch changes code and its plan is missing, when any plan has no status, or when a plan it touches lacks what its status needs. A pull request lands only when its plan is resolved (\`gourd verify --land\`).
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
- Every plan has a status: \`created\` while the work is live, then \`implemented\` once every acceptance criterion is ticked, or \`superseded\` or \`rejected\`. A branch lands only when its plan is resolved, and a resolved plan is never edited again.
- Commit messages follow Conventional Commits.
- CI: ${m.ci === "github" ? "GitHub Actions runs \`gourd verify --land\` on every pull request" : "none; the checks run locally in the git hooks, and the gourd-land skill runs \`gourd verify --land\` before a branch is merged"}.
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

export function wikiIndex(m) {
  return `# ${m.project.name} wiki

This wiki explains ${m.project.name} as it is today: what it does, how each part works, and how to build, run and change it. Read it top to bottom to understand the project. Where a part has a strict design, its page links to the [architecture](../architecture/overview.md).

## Working on the project

- [Getting started](getting-started.md): set up a clone and check it.
- [Running tests](running-tests.md): what \`gourd verify\` runs and when.

## Design

- [Architecture overview](../architecture/overview.md): the parts of the system and how they connect.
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
  return `# Managed by Bittergourd. Runs the same gates as \`gourd verify\` on every PR and on main;
# --land also needs the branch's plan resolved, so a PR goes green only when its plan is done.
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
        run: .gourd/bin/gourd verify --land
        env:
          GOURD_BASE: \${{ github.event.pull_request.base.sha }}
          GOURD_BRANCH: \${{ github.head_ref }}
`;
}
