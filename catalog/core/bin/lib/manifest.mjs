// The manifest (.gourd/manifest.yaml) is the single source of truth for a project.
// Answers from the wizard, or from `--config answers.yaml`, are normalized into it.

import { join } from "node:path";
import { parseYaml, stringifyYaml } from "./yaml.mjs";
import { readText, writeManaged } from "./fsutil.mjs";

export const MANIFEST_PATH = ".gourd/manifest.yaml";
export const AGENTS = ["claude", "codex", "cursor", "copilot"];
export const CI = ["github", "none"];
// Where a project keeps its plans, decisions and current-state docs, how it
// writes commit messages, and which hooks of its own run before gourd's. New
// projects use the defaults; an adopted project keeps the conventions it had.
export const DEFAULT_CONVENTIONS = {
  plans_dir: "docs/plans",
  plan_prefix: "",
  adr_dir: "docs/adr",
  docs_root: "docs",
  current_state: ["docs/wiki", "docs/architecture"],
  commits: "conventional",
  hooks_chain: null,
};
export const COMMIT_STYLES = ["conventional", "any"];

export function conventions(manifest) {
  return { ...DEFAULT_CONVENTIONS, ...(manifest?.conventions || {}) };
}

// Settings older versions wrote that this one no longer uses. Dropped on load.
export const RETIRED = ["modules", "components", "hosting", "analytics", "envs", "skills", "web", "backend", "mobile"];

export function slugify(name) {
  return String(name || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// Accepts the answers.yaml shape or an existing manifest. Returns { manifest, errors, retired }.
export function normalize(raw) {
  const errors = [];
  const src = raw || {};
  const projectName = src.project?.name ?? src.name;
  const slug = src.project?.slug || slugify(projectName);
  if (!projectName) errors.push("project.name is required");
  else if (!slug) errors.push("project.slug could not be derived; set it explicitly");
  else if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) errors.push(`project.slug "${slug}" must be lowercase letters, digits and dashes`);

  // CI is opt-in: without it, the checks run only in the local git hooks.
  const ci = src.ci || "none";
  if (!CI.includes(ci)) errors.push(`ci must be one of ${CI.join(", ")}`);

  const agents = src.agents ?? ["claude"];
  if (!Array.isArray(agents) || !agents.length) errors.push(`agents: pick at least one of ${AGENTS.join(", ")}`);
  else for (const a of agents) if (!AGENTS.includes(a)) errors.push(`agents: unknown "${a}" (use ${AGENTS.join(", ")})`);

  // How `gourd verify` builds and tests the project's code. Empty until the
  // project has code; the agent fills it in with the first task that adds some.
  const commands = {};
  for (const k of ["build", "test"]) {
    const v = src.commands?.[k];
    if (v !== undefined && v !== null && v !== "") {
      if (typeof v !== "string") errors.push(`commands.${k} must be a shell command`);
      else commands[k] = v;
    }
  }

  // Only what differs from the defaults is stored.
  const conv = {};
  for (const [k, v] of Object.entries(src.conventions || {})) {
    if (!(k in DEFAULT_CONVENTIONS)) { errors.push(`conventions.${k} is not a known setting (use ${Object.keys(DEFAULT_CONVENTIONS).join(", ")})`); continue; }
    if (JSON.stringify(v) !== JSON.stringify(DEFAULT_CONVENTIONS[k])) conv[k] = v;
  }
  if (conv.commits && !COMMIT_STYLES.includes(conv.commits)) errors.push(`conventions.commits must be one of ${COMMIT_STYLES.join(", ")}`);
  for (const k of ["plans_dir", "adr_dir", "docs_root", "hooks_chain"]) {
    if (conv[k] && (typeof conv[k] !== "string" || conv[k].startsWith("/") || conv[k].includes(".."))) errors.push(`conventions.${k} must be a path inside the repo`);
  }
  if (conv.current_state && !Array.isArray(conv.current_state)) errors.push("conventions.current_state must be a list of folders or files");

  return {
    errors,
    retired: RETIRED.filter((k) => src[k] !== undefined),
    manifest: {
      project: { name: projectName, slug },
      remote: src.remote || null,
      ci,
      agents,
      commands,
      ...(Object.keys(conv).length ? { conventions: conv } : {}),
      ...(src.adopted ? { adopted: src.adopted } : {}),
    },
  };
}

export function loadManifest(root) {
  const text = readText(join(root, MANIFEST_PATH));
  if (text === null) return null;
  return parseYaml(text);
}

export function saveManifest(root, manifest) {
  const header = "# Bittergourd manifest. Single source of truth for this project's harness.\n# commands.build and commands.test are what `gourd verify` runs; set them when the project has code.\n";
  return writeManaged(join(root, MANIFEST_PATH), header + stringifyYaml(manifest));
}
