// Text for the files a new project starts with. Plain functions of the manifest.

import { suitesFor, ANALYTICS_KINDS } from "../catalog/core/bin/lib/manifest.mjs";
import { stringifyYaml } from "../catalog/core/bin/lib/yaml.mjs";

const KIND_LABEL = {
  "web-react-vite": "React + Vite web app",
  "web-nextjs": "Next.js web app",
  "backend-ts": "TypeScript backend API",
  "mobile-android": "Native Android app (Kotlin, Jetpack Compose)",
  "mobile-ios": "Native iOS app (Swift, SwiftUI)",
  "mobile-kmp": "Kotlin Multiplatform app (Compose Multiplatform)",
};
export const kindLabel = (k) => KIND_LABEL[k] || k;
const today = () => new Date().toISOString().slice(0, 10);

export function gourdReadme() {
  return `# .gourd

This folder is the project's harness, installed by Bittergourd. Coding agents read it through AGENTS.md; people can read it too.

| Folder | What it holds |
| --- | --- |
| \`manifest.yaml\` | The project's modules, providers, environments and harness version. The single source of truth. |
| \`skills/\` | The process, as skills in the SKILL.md format. \`local/\` is yours; everything else is managed. |
| \`guides/\` | Standards: writing, testing, git, docs, and one guide per stack in this project. |
| \`templates/\` | Plan, ADR, wiki page and architecture templates. |
| \`modules/\` | One \`module.yaml\` per module kind: where it lives and how it builds and tests. |
| \`e2e/\` | End-to-end suites and how to run them. |
| \`providers/\` | The hosting contract and analytics destinations. |
| \`bin/\` | The \`gourd\` CLI and its gates. |
| \`hooks/\` | Git hooks, active through \`core.hooksPath\`. |

Everything here except \`skills/local/\` is rewritten by \`gourd upgrade\` and \`gourd sync\`. Change the manifest, not the generated files.
`;
}

export function localSkillsReadme() {
  return `# Local skills

Skills you write for this project go here, one folder per skill with a SKILL.md inside. Bittergourd never touches this folder. \`gourd sync\` links them into each agent's skills folder alongside the managed ones.
`;
}

export function rootReadme(m) {
  const mods = m.modules.map((x) => `| \`${x.name}\` | ${kindLabel(x.kind)} | \`${x.path}/\` |`).join("\n");
  return `# ${m.project.name}

| Module | What it is | Where |
| --- | --- | --- |
${mods}

## Working on this project

Every change follows the same loop: a branch, a plan, tests first, then code, then docs. Coding agents follow it through [AGENTS.md](AGENTS.md); the steps are in \`.gourd/skills/gourd-task/SKILL.md\`.

- Check your machine: \`.gourd/bin/gourd doctor\`
- Check the project: \`.gourd/bin/gourd verify\`

Guides for people are in [docs/wiki](docs/wiki/getting-started.md). The current design is in [docs/architecture](docs/architecture/overview.md), and the reasons behind it are in [docs/adr](docs/adr/).
`;
}

export function gitignore(m) {
  const comps = new Set(m.modules.map((x) => x.component));
  const lines = ["# Secrets: commit only .env.example files", ".env", ".env.*", "!.env.example", "", "# Machine-local files: analytics events, where Bittergourd lives", ".gourd/local/", "", ".DS_Store", ".idea/", ".vscode/*", "!.vscode/extensions.json", "*.log"];
  if (comps.has("web") || comps.has("backend")) lines.push("", "# Node", "node_modules/", "dist/", "build/", ".next/", "coverage/", "playwright-report/", "test-results/");
  if (comps.has("mobile")) lines.push("", "# Mobile", ".gradle/", "**/build/", "local.properties", "*.iml", ".kotlin/", "DerivedData/", "*.xcuserstate", "xcuserdata/", "Pods/", "*.keystore", "*.jks");
  return lines.join("\n") + "\n";
}

export function plansReadme() {
  return `# Plans

One plan per task, named after the branch: \`feat/notes-api\` → \`notes-api.md\`. Start from \`.gourd/templates/plan.md\`; the gourd-plan skill writes it.

A plan holds the acceptance criteria, the test list and the analytics events the task must emit. \`gourd verify\` fails when a branch changes code and its plan is missing.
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
  const lines = m.modules.map((x) => {
    const extra = [x.database && x.database !== "none" ? `database: ${x.database}` : null, x.platforms ? `platforms: ${x.platforms.join(", ")}` : null].filter(Boolean).join("; ");
    return `- \`${x.name}\`: ${kindLabel(x.kind)}${extra ? ` (${extra})` : ""}`;
  });
  return `---
status: accepted
date: ${today()}
---

# 0002. Initial stack

## Context

The project was set up with Bittergourd. These choices were made in the setup wizard and are recorded in \`.gourd/manifest.yaml\`.

## Decision

${lines.join("\n")}
- Hosting: ${hostingLabel(m)}
- CI: ${m.ci === "github" ? "GitHub Actions runs \`gourd verify\` on every pull request" : "none; the checks run locally in the git hooks"}
- Analytics: ${analyticsLabel(m)}
- Environments: ${m.envs.join(", ")}

## Consequences

Each module follows its guide in \`.gourd/guides/\`. A change to any of these choices needs a new ADR that supersedes this one.
`;
}

export function analyticsLabel(m) {
  const a = Object.entries(m.analytics);
  if (!a.length) return "off";
  const chosen = a.filter(([, v]) => v !== "later");
  const kinds = a.length === Object.keys(ANALYTICS_KINDS).length ? "all kinds" : a.map(([k]) => k.replace("_", " ")).join(", ");
  if (!chosen.length) return `on for ${kinds}; tools chosen later`;
  return `on for ${kinds}; ${chosen.map(([k, v]) => `${k.replace("_", " ")} → ${v}`).join(", ")}${chosen.length < a.length ? ", the rest later" : ""}`;
}

export function hostingLabel(m) {
  if (m.hosting === "caddy") return "self-hosted, Docker Compose behind Caddy";
  if (m.hosting === "none") return "none chosen yet";
  return m.hosting;
}

export function architecture(m) {
  const nodes = m.modules.map((x) => `    ${x.name.replace(/-/g, "_")}["${x.name}<br/>${kindLabel(x.kind)}"]`);
  const backends = m.modules.filter((x) => x.component === "backend");
  const clients = m.modules.filter((x) => x.component !== "backend");
  const edges = [];
  for (const c of clients) for (const b of backends) edges.push(`    ${c.name.replace(/-/g, "_")} --> ${b.name.replace(/-/g, "_")}`);
  for (const b of backends) if (b.database === "postgres") { nodes.push(`    ${b.name.replace(/-/g, "_")}_db[("Postgres")]`); edges.push(`    ${b.name.replace(/-/g, "_")} --> ${b.name.replace(/-/g, "_")}_db`); }
  return `# Architecture overview

${m.project.name} is made of ${m.modules.length} module${m.modules.length > 1 ? "s" : ""}. Each one lives under \`engineering/src/\` and has no code until its first task creates it.

\`\`\`mermaid
flowchart LR
${[...nodes, ...edges].join("\n")}
\`\`\`

| Module | Kind | Path |
| --- | --- | --- |
${m.modules.map((x) => `| ${x.name} | ${kindLabel(x.kind)} | \`${x.path}/\` |`).join("\n")}

Every environment (${m.envs.join(", ")}) runs the same artifacts. ${m.hosting === "none" ? "No hosting target is chosen yet; when something needs deploying, pick one and record it in an ADR." : `Hosting follows the contract in \`.gourd/providers/hosting/${m.hosting}/provider.yaml\`.`}
`;
}

export function wikiGettingStarted(m) {
  return `# Getting started

1. Clone the repo and run \`.gourd/bin/gourd doctor\`. It lists the tools this project needs and anything missing on your machine.
2. Run \`.gourd/bin/gourd sync\` once per clone. It turns on the git hooks.
3. Run \`.gourd/bin/gourd verify\`. It builds every module, runs the tests and checks the docs.

## How work happens

Work never happens on \`main\`. Each task gets a branch (\`feat/<slug>\`), a plan in \`docs/plans/\`, tests before code, and doc updates before it lands. A coding agent follows this loop on its own through \`AGENTS.md\`; you review and commit.

Pages in \`docs/wiki/\` and \`docs/architecture/\` are for people. The agent runs them through the humanizer skill (\`.gourd/skills/humanizer/\`) before handing back, so they read like a person wrote them. \`.gourd/bin/gourd skills\` shows whether humanizer has a newer version upstream.

## Where things are

- Code: \`engineering/src/\` (${m.modules.map((x) => x.name).join(", ")})
- End-to-end tests: \`engineering/e2e/\`
- Environments: \`engineering/infra/\`
- Docs: \`docs/\`
- Marketing: \`marketing/\`
`;
}

export function wikiEnvironments(m) {
  return `# Environments

| Environment | What runs there | End-to-end tests |
| --- | --- | --- |
| Local | Services in Docker Compose on your machine; emulator or browser for the apps | Before every "done" |
| Staging | A mirror of production with seeded test data | After each merge to \`main\` |
| Production | Only builds that passed staging | Smoke checks after each deploy |

Configuration for each one is in \`engineering/infra/<env>/\`. Only \`.env.example\` files are committed. Real secrets live outside the repo, in ${m.ci === "github" ? "GitHub's secret store" : "a secret store"} and on the server.
${m.modules.some((x) => x.component === "mobile") ? "\nMobile apps build one flavour per environment, each with its own app ID, so all three install side by side.\n" : ""}`;
}

export function wikiRunningTests(m) {
  const suites = suitesFor(m);
  return `# Running tests

\`.gourd/bin/gourd verify\` runs everything: each module's build and unit tests, the end-to-end suites, and the docs and analytics checks. \`--fast\` skips the end-to-end suites; the pre-push hook uses it.${m.ci === "github" ? " On every pull request, GitHub Actions runs the full \`gourd verify\` again." : " There is no CI, so run the full \`gourd verify\` before you merge."}

Unit and integration tests live inside each module. End-to-end tests live in \`engineering/e2e/\`:

${suites.length ? suites.map((s) => `- \`${s.path}/\`: ${s.name === "playwright" ? "Playwright, headless, for the web app" : "Maestro flows, headless, for the mobile app"}`).join("\n") : "- No end-to-end suites: this project has no user interface."}
`;
}

export function trackingPlan(m) {
  const kinds = Object.keys(m.analytics);
  return `# Tracking plan. Every analytics event the code sends must be listed here.
# Rules: .gourd/guides/analytics.md. Checked by \`gourd verify\`.
version: 1
common_properties: [env, platform, app_version, anonymous_id]
kinds: [${kinds.join(", ")}]
events: []
# Example:
# events:
#   - name: list_created
#     purpose: Measure how many users create their first list
#     owner: product
#     properties:
#       - name: list_id
#         type: string
#         pii: false
`;
}

export function analyticsDestinations(m) {
  const body = Object.keys(m.analytics).length
    ? Object.fromEntries(Object.entries(m.analytics).map(([k, v]) => [k, { destination: v, label: ANALYTICS_KINDS[k] }]))
    : {};
  return "# Where each kind of analytics goes. \"later\" means events go to the local file only.\n# To choose a tool, set it per kind under analytics in .gourd/manifest.yaml and run\n# .gourd/bin/gourd upgrade. No kinds listed means analytics is off.\n" + stringifyYaml({ local: ".gourd/local/events.jsonl", staging: "none", kinds: body });
}

export function moduleReadme(x) {
  return `# ${x.name}

${kindLabel(x.kind)}. This folder has no code yet.

The first task that needs this module creates it, following \`.gourd/guides/${x.kind}.md\` and the \`gourd-${x.kind}\` skill. Build and test commands are in \`.gourd/modules/${x.kind}/module.yaml\`.
`;
}

export function suiteReadme(s) {
  return s.name === "playwright"
    ? `# Playwright\n\nEnd-to-end tests for the web app. Headless by default; \`baseURL\` comes from \`BASE_URL\`, so the same tests run against local or staging. Conventions: \`.gourd/guides/playwright.md\` and the gourd-e2e skill.\n`
    : `# Maestro\n\nEnd-to-end flows for the mobile app, tagged \`smoke\` or \`regression\`. The target backend is passed in with \`-e API_URL=...\`. Conventions: \`.gourd/guides/maestro.md\` and the gourd-e2e skill.\n`;
}

export function infraReadme(env, m) {
  const text = {
    local: m.hosting === "caddy" || m.modules.some((x) => x.database === "postgres")
      ? "Everything runs on your machine. Services start with Docker Compose; apps run in a browser, emulator or simulator."
      : "Everything runs on your machine. Apps run in a browser, emulator or simulator.",
    staging: "A mirror of production with seeded test data. Every merge to `main` deploys here and runs the end-to-end suites against it.",
    production: "Only builds that passed staging. Deploys promote the staging artifact; production never gets a fresh build.",
  }[env];
  const hosting = m.hosting === "caddy"
    ? "Docker Compose behind Caddy. See `.gourd/guides/hosting-caddy.md`."
    : "none chosen yet. When something needs deploying, pick a target and record it in an ADR.";
  return `# ${env[0].toUpperCase() + env.slice(1)}\n\n${text}\n\nHosting: ${hosting}\n`;
}

export function envExample(env, m) {
  const lines = [`# ${env} configuration. Copy to .env and fill in. Never commit the real file.`, `APP_ENV=${env}`];
  const host = env === "local" ? "localhost" : `${env === "staging" ? "staging." : ""}example.com`;
  if (m.modules.some((x) => x.component === "backend")) lines.push(`API_URL=${env === "local" ? "http://localhost:3000" : `https://api.${host}`}`);
  if (m.modules.some((x) => x.component === "web")) lines.push(`BASE_URL=${env === "local" ? "http://localhost:5173" : `https://${host}`}`);
  if (m.modules.some((x) => x.database === "postgres")) lines.push(env === "local" ? "DATABASE_URL=postgres://app:app@localhost:5432/app" : "DATABASE_URL=");
  if (Object.keys(m.analytics).length) lines.push(`ANALYTICS_ENABLED=${env === "production"}`);
  return lines.join("\n") + "\n";
}

export function brandVoice(m) {
  return `# Brand voice

How ${m.project.name} sounds in every post, ad and store listing. Fill this in; the gourd-campaign skill writes from it.

- **In one sentence:** what we do and for whom.
- **We sound like:** three adjectives, each with a short example.
- **We never sound like:** what to avoid, with an example.
- **Words we use / avoid:**
`;
}

export function brandReadme() {
  return "# Brand\n\nLogo, colours and voice. `voice.md` is the one file agents read before writing marketing copy.\n";
}
export function socialReadme() {
  return "# Social\n\nChannels, the posting calendar and post drafts. Drafts follow `marketing/brand/voice.md`.\n";
}
export function campaignsReadme() {
  return "# Campaigns\n\nOne folder per campaign: `campaigns/<name>/` with `brief.md`, creatives and results. The gourd-campaign skill creates the brief and the UTM links.\n";
}
export function storeListingReadme() {
  return "# Store listing\n\nApp Store and Play Store copy and screenshots, one file per store and language.\n";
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
