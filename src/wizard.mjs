// The wizard's questions. Each answer decides which questions come next.

import { slugify, defaultAppId, ANALYTICS_KINDS, COMPONENTS } from "../catalog/core/bin/lib/manifest.mjs";
import { probeRemote, remoteHint } from "../catalog/core/bin/lib/git.mjs";

const COMPONENT_OPTIONS = [
  { value: "web", label: "Web app" },
  { value: "backend", label: "Backend API" },
  { value: "mobile", label: "Mobile app" },
];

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
    const approach = await p.select("Mobile approach", [
      { value: "native", label: "Native", hint: "Kotlin + Compose for Android, Swift + SwiftUI for iOS" },
      { value: "kmp", label: "Kotlin Multiplatform + Compose Multiplatform", hint: "one Kotlin codebase" },
    ]);
    const platforms = await p.multiselect("Platforms", [
      { value: "android", label: "Android" },
      { value: "ios", label: "iOS" },
    ], { initial: ["android", "ios"], min: 1 });
    const app_id = await p.text("App ID", { initial: defaultAppId(slug), validate: (v) => (/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(v) ? null : "Use reverse-domain form, like com.acme.notes.") });
    return { approach, platforms, app_id };
  }
  throw new Error(`unknown component ${component}`);
}

export async function runWizard(p) {
  p.say("Bittergourd sets up this folder so it's production-ready from the first commit.\n");
  const project = await askName(p);
  const remote = await askRemote(p);
  const components = await p.multiselect("What are you building?", COMPONENT_OPTIONS, { min: 1 });
  const answers = { project, remote, components };
  for (const c of COMPONENTS) if (components.includes(c)) answers[c] = await askComponentFollowUps(p, c, project.slug);

  answers.hosting = await p.select("Hosting target", [
    { value: "caddy", label: "Self-hosted: Docker Compose + Caddy on your own server", hint: "AWS comes later" },
  ]);

  const kinds = await p.multiselect("Analytics this project needs", Object.entries(ANALYTICS_KINDS).map(([value, label]) => ({ value, label })));
  answers.analytics = {};
  for (const k of kinds) {
    answers.analytics[k] = await p.text(`Where should ${k.replace("_", " ")} go? (a tool name, or "later")`, { initial: "later" });
  }

  answers.agents = await p.multiselect("Coding agents to support", [
    { value: "claude", label: "Claude Code" },
    { value: "codex", label: "Codex" },
    { value: "cursor", label: "Cursor" },
    { value: "copilot", label: "GitHub Copilot" },
  ], { initial: ["claude"], min: 1 });
  return answers;
}
