// The wizard's questions: the project, its remote, CI, and the coding agents.

import { slugify } from "../catalog/core/bin/lib/manifest.mjs";
import { probeRemote, remoteHint } from "../catalog/core/bin/lib/git.mjs";

export const CI_INTRO = [
  "",
  "  The checks (branch, plan, tests, docs) always run on your machine, in",
  "  git hooks before each push. If you'll use CI/CD on GitHub, a workflow",
  "  can run the same checks on every pull request, so nothing reaches main",
  "  without passing. If not, the checks stay local.",
  "",
].join("\n");

export async function askName(p, initial) {
  const name = await p.text("Project name", { ...(initial ? { initial } : {}), validate: (v) => (v ? null : "A name is required.") });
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

// Each question takes the current answer as its default, so the same code
// serves a new project and gourd upgrade.
export async function askCi(p, remote, current) {
  p.say(CI_INTRO);
  const initial = current ? (current === "github" ? 0 : 1) : /github\.com/.test(remote || "") ? 0 : 1;
  return p.select("Run the checks on GitHub Actions too?", [
    { value: "github", label: "Yes", hint: "for CI/CD; every pull request runs gourd verify" },
    { value: "none", label: "No", hint: "checks stay local, in the git hooks; add CI later" },
  ], { initial });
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
  const ci = await askCi(p, remote);
  const agents = await askAgents(p);
  return { project, remote, ci, agents };
}

// gourd upgrade: the same questions, with the project's current answers selected.
export async function runUpgradeWizard(p, m) {
  p.say("  Your current answers are selected. Press enter to keep each one, or change it.\n");
  return {
    ci: await askCi(p, m.remote, m.ci),
    agents: await askAgents(p, m.agents),
  };
}
