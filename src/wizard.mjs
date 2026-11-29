// The wizard's questions. Each answer decides which questions come next.

import { slugify, defaultAppId, ANALYTICS_KINDS, COMPONENTS } from "../catalog/core/bin/lib/manifest.mjs";
import { probeRemote, remoteHint } from "../catalog/core/bin/lib/git.mjs";

const COMPONENT_OPTIONS = [
  { value: "web", label: "Web app" },
  { value: "backend", label: "Backend API" },
  { value: "mobile", label: "Mobile app" },
];

// One question decides both the approach and the platforms. Native Android
// and native iOS are separate apps; KMP is one Kotlin codebase for both.
export const MOBILE_TARGETS = [
  { value: "android", label: "Android (native)", hint: "Kotlin + Jetpack Compose" },
  { value: "ios", label: "iOS (native)", hint: "Swift + SwiftUI" },
  { value: "kmp", label: "Android + iOS (Kotlin Multiplatform)", hint: "one Kotlin codebase, Compose Multiplatform" },
];

export function checkMobileTargets(targets) {
  if (targets.includes("kmp") && targets.length > 1) {
    return "Kotlin Multiplatform already covers Android and iOS. Pick it on its own, or pick the native apps you want.";
  }
  return null;
}

export function mobileFromTargets(targets) {
  if (targets.includes("kmp")) return { approach: "kmp", platforms: ["android", "ios"] };
  return { approach: "native", platforms: ["android", "ios"].filter((t) => targets.includes(t)) };
}

export const CI_INTRO = [
  "",
  "  The checks (plan, tests, docs, architecture) always run on your machine,",
  "  in git hooks before each push. If you'll use CI/CD on GitHub, a workflow",
  "  can run the same checks on every pull request, so nothing reaches main",
  "  without passing. If not, the checks stay local.",
  "",
].join("\n");

export const ANALYTICS_INTRO = [
  "",
  "  Analytics shows what people do in your app, where they come from, and",
  "  what crashes or runs slow. Without it you're guessing which features",
  "  matter and finding bugs from reviews. With it on, your agent adds",
  "  tracking as it builds each feature. You don't pick a tool now: events",
  "  go to a local file until you and your agent choose one.",
  "",
].join("\n");

export async function askName(p) {
  const name = await p.text("Project name", { validate: (v) => (v ? null : "A name is required.") });
  const slug = await p.text("Slug", { initial: slugify(name), validate: (v) => (/^[a-z0-9][a-z0-9-]*$/.test(v) ? null : "Lowercase letters, digits and dashes only.") });
  return { name, slug };
}

// Asks until the remote is empty, skipped, or the user gives up on a non-empty one.
export async function askRemote(p) {
  for (;;) {
    const url = await p.text("Git remote URL (blank to skip; add it later with gourd remote)");
    if (!url) return null;
    const probe = probeRemote(url);
    if (probe.state === "empty") { p.say("  Remote is reachable and empty."); return url; }
    if (probe.state === "has-refs") {
      throw Object.assign(new Error(`${url} already has commits or branches (${probe.detail}). Bittergourd starts from an empty remote and never force-pushes. Create a new empty repo and run again.`), { code: "REMOTE_NOT_EMPTY" });
    }
    p.say(`  Can't reach ${url}: ${probe.detail}`);
    p.say(`  ${remoteHint(url)}`);
  }
}

export async function askComponentFollowUps(p, component, slug) {
  if (component === "web") {
    const framework = await p.select("Web framework", [
      { value: "react-vite", label: "React + Vite", hint: "single-page app, static hosting" },
      { value: "nextjs", label: "Next.js", hint: "server rendering, routes and API in one app" },
    ]);
    return { framework };
  }
  if (component === "backend") {
    const language = await p.select("Backend language", [
      { value: "typescript", label: "TypeScript (Node)", hint: "Go, Rust and Spring come later" },
    ]);
    const database = await p.select("Database", [
      { value: "postgres", label: "Postgres" },
      { value: "none", label: "None" },
    ]);
    return { language, database };
  }
  if (component === "mobile") {
    const targets = await p.multiselect("Which mobile apps?", MOBILE_TARGETS, { min: 1, validate: checkMobileTargets });
    const { approach, platforms } = mobileFromTargets(targets);
    const app_id = await p.text("App ID", { initial: defaultAppId(slug), validate: (v) => (/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(v) ? null : "Use reverse-domain form, like com.acme.notes.") });
    return { approach, platforms, app_id };
  }
  throw new Error(`unknown component ${component}`);
}

// The questions after the modules. Each takes the current answer as its
// default, so the same code serves a new project and gourd upgrade.
export async function askHosting(p, components, current) {
  // Mobile-only projects usually have nothing to deploy, so None is their
  // default; anything with a web app or backend starts on Caddy.
  const deploys = components.includes("web") || components.includes("backend");
  const options = [
    { value: "caddy", label: "Self-hosted: Docker Compose + Caddy", hint: "on your own server; AWS comes later" },
    { value: "none", label: "None for now", hint: "add one later when something needs deploying" },
  ];
  const at = options.findIndex((o) => o.value === current);
  return p.select("Hosting target", options, { initial: at >= 0 ? at : deploys ? 0 : 1 });
}

export async function askCi(p, remote, current) {
  p.say(CI_INTRO);
  const initial = current ? (current === "github" ? 0 : 1) : /github\.com/.test(remote || "") ? 0 : 1;
  return p.select("Run the checks on GitHub Actions too?", [
    { value: "github", label: "Yes", hint: "for CI/CD; every pull request runs gourd verify" },
    { value: "none", label: "No", hint: "checks stay local, in the git hooks; add CI later" },
  ], { initial });
}

// Returns true, false, or (on upgrade) the existing map when analytics stays
// on, so tools already chosen are kept.
export async function askAnalytics(p, current) {
  p.say(ANALYTICS_INTRO);
  const on = current === undefined ? true : Object.keys(current).length > 0;
  const yes = await p.select("Set up analytics?", [
    { value: true, label: "Yes", hint: "recommended; pick the tools later with your agent" },
    { value: false, label: "No", hint: "you can turn it on later" },
  ], { initial: on ? 0 : 1 });
  if (!yes) return false;
  return current && Object.keys(current).length ? current : true;
}

export const AGENT_OPTIONS = [
  { value: "claude", label: "Claude Code" },
  { value: "codex", label: "Codex" },
  { value: "cursor", label: "Cursor" },
  { value: "copilot", label: "GitHub Copilot" },
];

export async function askAgents(p, current = ["claude"]) {
  return p.multiselect("Coding agents to support", AGENT_OPTIONS, { initial: current, min: 1 });
}

export async function runWizard(p) {
  const project = await askName(p);
  const remote = await askRemote(p);
  const components = await p.multiselect("What are you building?", COMPONENT_OPTIONS, { min: 1 });
  const answers = { project, remote, components };
  for (const c of COMPONENTS) if (components.includes(c)) answers[c] = await askComponentFollowUps(p, c, project.slug);
  answers.hosting = await askHosting(p, components);
  answers.ci = await askCi(p, remote);
  answers.analytics = await askAnalytics(p);
  answers.agents = await askAgents(p);
  return answers;
}

// gourd upgrade: the same questions, with the project's current answers
// selected. Parts can be added but not removed; a part that exists keeps its
// stack (changing it means moving code, which is a task, not a setting).
// Returns the answers in manifest shape, plus the modules to add.
export async function runUpgradeWizard(p, m) {
  p.say("  Your current answers are selected. Press enter to keep each one, or change it.\n");
  const existing = [...new Set(m.modules.map((x) => x.component))];
  const components = await p.multiselect("What are you building?", COMPONENT_OPTIONS, {
    initial: existing,
    min: 1,
    validate: (picked) => {
      const dropped = existing.filter((c) => !picked.includes(c));
      return dropped.length ? `Upgrade adds parts but doesn't remove them. This project already has: ${existing.join(", ")}.` : null;
    },
  });
  const added = [];
  for (const c of COMPONENTS) {
    if (components.includes(c) && !existing.includes(c)) added.push({ component: c, follow: await askComponentFollowUps(p, c, m.project.slug) });
  }
  return {
    added,
    hosting: await askHosting(p, components, m.hosting),
    ci: await askCi(p, m.remote, m.ci),
    analytics: await askAnalytics(p, m.analytics),
    agents: await askAgents(p, m.agents),
  };
}
