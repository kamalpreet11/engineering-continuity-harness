// Reads an existing repository before Bittergourd is adopted into it: where
// its agent instructions live, the conventions it already keeps (plans,
// decisions, current-state docs, commit style, git hooks), and candidate build
// and test commands. Nothing is written. The wizard turns this into answers
// and conventions; the adoption plan lists it for the agent that reconciles
// the instructions (the gourd-adopt skill).

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, basename, relative, resolve } from "node:path";
import { git } from "../catalog/core/bin/lib/git.mjs";
import { DEFAULT_CONVENTIONS } from "../catalog/core/bin/lib/manifest.mjs";

const SKIP = new Set([".git", "node_modules", ".venv", "venv", "build", "dist", ".gradle", ".next", "Pods", "DerivedData", "worktrees", ".idea", "target", "coverage"]);
const CONVENTIONAL = /^(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(\([^)]+\))?!?: /;

const isDir = (p) => { try { return statSync(p).isDirectory(); } catch { return false; } };
const isFile = (p) => { try { return statSync(p).isFile(); } catch { return false; } };
const list = (p) => { try { return readdirSync(p); } catch { return []; } };
const readJson = (p) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return null; } };

// Every file a coding agent reads as instructions, by where agents look for them.
function instructionFiles(root) {
  const out = [];
  const add = (rel, kind) => { if (existsSync(join(root, rel))) out.push({ path: rel, kind }); };
  const walk = (dir, depth) => {
    for (const name of list(join(root, dir))) {
      if (SKIP.has(name) || (name.startsWith(".") && ![".claude", ".cursor", ".github"].includes(name))) continue;
      const rel = dir ? `${dir}/${name}` : name;
      if (isDir(join(root, rel))) { if (depth < 3 && !rel.startsWith(".claude") && !rel.startsWith(".cursor") && !rel.startsWith(".github")) walk(rel, depth + 1); }
      else if (["CLAUDE.md", "AGENTS.md", "GEMINI.md"].includes(name) && dir) out.push({ path: rel, kind: `${name} (nested)` });
    }
  };
  for (const f of ["CLAUDE.md", "AGENTS.md", "GEMINI.md", ".cursorrules", ".windsurfrules", "CONVENTIONS.md", ".github/copilot-instructions.md", ".claude/system_prompt.md", ".claude/settings.json", ".claude/settings.local.json", ".mcp.json", "commitlint.config.js", ".commitlintrc", ".commitlintrc.json", ".github/pull_request_template.md"]) add(f, f.startsWith(".claude/settings") ? "agent settings (hooks, plansDirectory, attribution)" : f.endsWith(".mcp.json") ? "MCP servers" : f.includes("commitlint") ? "commit rules" : f.includes("pull_request") ? "PR template" : "instructions");
  for (const [dir, kind] of [[".claude/commands", "slash command"], [".claude/agents", "subagent"], [".claude/hooks", "agent hook text"], [".cursor/rules", "Cursor rule"], [".github/instructions", "Copilot instructions"], [".github/workflows", "CI workflow"]]) {
    for (const name of list(join(root, dir))) if (isFile(join(root, dir, name)) && !name.startsWith(".")) out.push({ path: `${dir}/${name}`, kind });
  }
  for (const dir of [".claude/skills", ".agents/skills", ".cursor/skills", ".github/skills"]) {
    for (const name of list(join(root, dir))) if (existsSync(join(root, dir, name, "SKILL.md"))) out.push({ path: `${dir}/${name}/SKILL.md`, kind: "skill" });
  }
  walk("", 0);
  return out;
}

function hooksDir(root) {
  const path = git(["config", "--get", "core.hooksPath"], root, { allowFail: true }).out;
  if (path) {
    const abs = resolve(root, path);
    if (abs.startsWith(root + "/")) return relative(root, abs);
    // An absolute path recorded on another machine or checkout: match it by
    // the folder name inside this repo (/elsewhere/repo/.githooks -> .githooks).
    const name = basename(abs);
    return isDir(join(root, name)) ? name : null;
  }
  const own = list(join(root, ".git/hooks")).filter((f) => !f.endsWith(".sample"));
  return own.length ? ".git/hooks" : null;
}

function commitStyle(root) {
  const subjects = git(["log", "--no-merges", "--format=%s", "-50"], root, { allowFail: true }).out.split("\n").filter(Boolean);
  if (!subjects.length) return { style: DEFAULT_CONVENTIONS.commits, conventionalShare: 1 };
  const share = subjects.filter((s) => CONVENTIONAL.test(s)).length / subjects.length;
  return { style: share >= 0.6 ? "conventional" : "any", conventionalShare: share };
}

function plans(root) {
  const settings = readJson(join(root, ".claude/settings.json")) || {};
  const candidates = [settings.plansDirectory, "docs/plans", "documents/plans", "doc/plans", "plans"].filter(Boolean);
  let dir = candidates.find((d) => isDir(join(root, d)));
  if (!dir && list(root).some((f) => /^PLAN-.*\.md$/.test(f))) return { plans_dir: ".", plan_prefix: "PLAN-" };
  if (!dir) return { plans_dir: settings.plansDirectory || null, plan_prefix: "" };
  const files = list(join(root, dir)).filter((f) => f.endsWith(".md") && f.toLowerCase() !== "readme.md");
  const prefixed = files.filter((f) => f.startsWith("PLAN-")).length;
  return { plans_dir: dir.replace(/\/+$/, ""), plan_prefix: files.length && prefixed / files.length >= 0.5 ? "PLAN-" : "" };
}

function buildCandidates(root) {
  const out = [];
  const pkg = (rel) => readJson(join(root, rel, "package.json"));
  for (const rel of ["", ...list(root).filter((d) => isDir(join(root, d)) && !d.startsWith(".") && !SKIP.has(d))]) {
    const at = rel ? `cd ${rel} && ` : "";
    const p = pkg(rel);
    if (p?.scripts?.test && !/no test specified/.test(p.scripts.test)) out.push(`${at}npm test`);
    if (p?.scripts?.build) out.push(`${at}npm run build`);
    if (isFile(join(root, rel, "gradlew"))) out.push(`${at}./gradlew test`);
    if (isFile(join(root, rel, "go.mod"))) out.push(`${at}go test ./...`);
    if (isFile(join(root, rel, "Cargo.toml"))) out.push(`${at}cargo test`);
    if (isFile(join(root, rel, "pyproject.toml"))) out.push(`${at}pytest`);
    if (isFile(join(root, rel, "Makefile")) && /^test:/m.test(readFileSync(join(root, rel, "Makefile"), "utf8"))) out.push(`${at}make test`);
  }
  return out;
}

export function scan(root) {
  const docsRoot = ["docs", "documents", "documentation", "doc"].find((d) => isDir(join(root, d))) || DEFAULT_CONVENTIONS.docs_root;
  const adr = ["docs/decisions", "docs/adr", "docs/adrs", "doc/adr", "documents/decisions", "documents/adr", "decisions", "adr"].find((d) => isDir(join(root, d))) || `${docsRoot}/adr`;
  const currentState = ["docs/concepts", "docs/architecture", "docs/wiki", "documents/architecture", "ARCHITECTURE.md"].filter((d) => existsSync(join(root, d)));
  const p = plans(root);
  const commits = commitStyle(root);
  const remote = git(["remote", "get-url", "origin"], root, { allowFail: true }).out || null;
  const total = Number(git(["rev-list", "--count", "HEAD"], root, { allowFail: true }).out || 0);
  const merges = Number(git(["rev-list", "--merges", "--count", "HEAD"], root, { allowFail: true }).out || 0);
  const instructions = instructionFiles(root);
  const agents = [];
  if (existsSync(join(root, "CLAUDE.md")) || isDir(join(root, ".claude"))) agents.push("claude");
  if (existsSync(join(root, "AGENTS.md")) || isDir(join(root, ".codex")) || isDir(join(root, ".agents"))) agents.push("codex");
  if (isDir(join(root, ".cursor")) || existsSync(join(root, ".cursorrules"))) agents.push("cursor");
  if (existsSync(join(root, ".github/copilot-instructions.md")) || isDir(join(root, ".github/instructions"))) agents.push("copilot");

  const conv = {
    plans_dir: p.plans_dir || `${docsRoot}/plans`,
    plan_prefix: p.plan_prefix,
    adr_dir: adr,
    docs_root: docsRoot,
    current_state: currentState.length ? currentState : [`${docsRoot}/architecture`, `${docsRoot}/wiki`],
    commits: commits.style,
    hooks_chain: hooksDir(root),
  };
  return {
    name: basename(root),
    remote,
    agents: agents.length ? agents : ["claude"],
    conventions: conv,
    instructions,
    commits,
    history: { commits: total, merges, mostlyOnMain: total > 0 && merges / total < 0.05 },
    buildCandidates: [...new Set(buildCandidates(root))],
    found: {
      plans: Boolean(p.plans_dir),
      adr: adr !== `${docsRoot}/adr`,
      currentState: currentState.length > 0,
    },
  };
}
