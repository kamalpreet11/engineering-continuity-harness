// Adoption: an existing project moving over to Bittergourd. The wizard sets
// `adoption: pending` in the manifest; the agent moves the project with the
// gourd-adopt skill; `gourd adopt finish` ends it. `leftovers` lists what still
// has the old shape, so the agent (and finish) can tell when the move is done.

import { join, basename } from "node:path";
import { existsSync, readdirSync } from "node:fs";
import { git } from "./git.mjs";
import { readText } from "./fsutil.mjs";
import { stripBlock } from "./blocks.mjs";
import { LAYOUT } from "./manifest.mjs";
import { isCode, under } from "./checks.mjs";

export const ADOPT_BRANCH = "chore/adopt-bittergourd";
export const isPending = (manifest) => manifest?.adoption === "pending";

const GIT_HOOK_NAMES = new Set(["applypatch-msg", "commit-msg", "post-applypatch", "post-checkout", "post-commit", "post-merge", "post-rewrite", "pre-applypatch", "pre-auto-gc", "pre-commit", "pre-merge-commit", "pre-push", "pre-rebase", "prepare-commit-msg"]);
const HOOK_TOOLS = [".githooks", "githooks", ".hooks", ".husky", ".pre-commit-config.yaml", "lefthook.yml", "lefthook.yaml", ".lefthook.yml", ".lefthook.yaml"];
const OTHER_RULES = [".cursorrules", ".windsurfrules", ".clinerules", "GEMINI.md", "CONVENTIONS.md"];
const DOC_ROOTS = ["documents", "documentation", "doc"];
const DECISION_DIRS = /^(decisions|adr|adrs|architecture-decisions|decision-records)$/i;

// Files in the working tree that git tracks or would track.
function files(root) {
  const out = git(["ls-files", "-co", "--exclude-standard"], root, { allowFail: true }).raw || "";
  return out.split("\n").filter((f) => f && !f.startsWith(".gourd/") && existsSync(join(root, f)));
}

const readJson = (p) => { try { return JSON.parse(readText(p, "")); } catch { return null; } };

// Text in a file outside gourd's managed block.
const ownText = (text) => stripBlock(text || "").trim();

export function leftovers(root, manifest, keep = []) {
  const found = [];
  const add = (path, what, fix) => { if (!found.some((f) => f.path === path)) found.push({ path, what, fix }); };
  const all = files(root);

  // Git hooks: a hooks folder of the project's own, hook tools, and hooks
  // installed straight into .git/hooks on this machine.
  const hooksPath = git(["config", "--get", "core.hooksPath"], root, { allowFail: true }).out;
  if (hooksPath && hooksPath !== ".gourd/hooks") {
    const name = basename(hooksPath.replace(/\/+$/, ""));
    // A path recorded on another machine is matched by folder name. A folder
    // that's gone needs nothing: finishing points core.hooksPath to gourd's.
    const inRepo = existsSync(join(root, hooksPath)) && !hooksPath.startsWith("/") ? hooksPath : existsSync(join(root, name)) ? name : null;
    if (inRepo && inRepo !== ".git/hooks") add(inRepo, `git hooks run from ${inRepo}`, "move what they check into commands.build or commands.test, then delete the folder. gourd's hooks replace them when adoption finishes.");
  }
  for (const t of HOOK_TOOLS) if (existsSync(join(root, t))) add(t, "git hooks of the project's own", "move what they check into commands.build or commands.test, then remove them and their install step (a `prepare` script or a `core.hooksPath` setting, say).");
  const local = join(root, ".git/hooks");
  if (existsSync(local)) for (const f of readdirSync(local)) if (GIT_HOOK_NAMES.has(f)) add(`.git/hooks/${f}`, "a git hook installed on this machine", "move what it checks into commands.build or commands.test, then delete it.");

  // Plans and decisions outside gourd's folders.
  for (const f of all) {
    const parts = f.split("/");
    const name = parts.at(-1);
    if (!under(f, LAYOUT.plans_dir) && f.endsWith(".md") && (/^PLAN[-_]/i.test(name) || parts.slice(0, -1).some((p) => p.toLowerCase() === "plans"))) {
      if (parts.length === 1) add(f, "a plan outside docs/plans", "git mv it into docs/plans/.");
      else add(parts.slice(0, -1).join("/"), "plans outside docs/plans", "git mv them into docs/plans/.");
    }
    if (!under(f, LAYOUT.adr_dir) && parts.slice(0, -1).some((p) => DECISION_DIRS.test(p))) {
      add(parts.slice(0, parts.findIndex((p) => DECISION_DIRS.test(p)) + 1).join("/"), "decision records outside docs/adr", "git mv them into docs/adr/, numbered NNNN-title.md.");
    }
  }
  const settings = readJson(join(root, ".claude/settings.json"));
  if (settings?.plansDirectory && settings.plansDirectory.replace(/^\.\/|\/+$/g, "") !== LAYOUT.plans_dir) {
    add(".claude/settings.json", `plansDirectory is ${settings.plansDirectory}`, `set it to ${LAYOUT.plans_dir}, or remove it.`);
  }

  // Docs that live somewhere other than docs/.
  for (const d of DOC_ROOTS) if (all.some((f) => under(f, d) && f.endsWith(".md"))) add(d, `docs kept in ${d}/`, "git mv them into docs/architecture, docs/wiki, docs/adr or docs/plans.");
  const gourdDocs = [LAYOUT.plans_dir, LAYOUT.adr_dir, ...LAYOUT.current_state, `${LAYOUT.docs_root}/AGENTS.md`, `${LAYOUT.docs_root}/README.md`];
  for (const f of all) {
    if (!under(f, LAYOUT.docs_root) || !f.endsWith(".md") || gourdDocs.some((d) => under(f, d))) continue;
    const parts = f.split("/");
    const at = parts.length > 2 ? parts.slice(0, 2).join("/") : f;
    if (!found.some((x) => x.path === at || under(at, x.path))) add(at, "docs outside gourd's folders", "git mv them into docs/architecture (how it's built), docs/wiki (how to use and run it), docs/adr or docs/plans.");
  }
  if (existsSync(join(root, "ARCHITECTURE.md"))) add("ARCHITECTURE.md", "architecture at the repo root", "git mv it to docs/architecture/overview.md, or merge it in.");

  // Instructions: AGENTS.md holds the project's own rules; everything else
  // points to it.
  if (ownText(readText(join(root, "CLAUDE.md")))) add("CLAUDE.md", "instructions in CLAUDE.md", "move them to AGENTS.md (outside the gourd block) or the docs. CLAUDE.md keeps only the gourd block.");
  if (ownText(readText(join(root, ".github/copilot-instructions.md")))) add(".github/copilot-instructions.md", "Copilot instructions of the project's own", "move them to AGENTS.md; the file keeps only the gourd block.");
  for (const f of OTHER_RULES) if (existsSync(join(root, f))) add(f, "rules for another tool", "move what applies to AGENTS.md or the docs, then delete it.");
  for (const dir of [".cursor/rules", ".github/instructions"]) {
    for (const f of existsSync(join(root, dir)) ? readdirSync(join(root, dir)) : []) {
      if (`${dir}/${f}` !== ".cursor/rules/gourd.mdc") add(`${dir}/${f}`, "a rule file of the project's own", "move it to AGENTS.md, or a nested AGENTS.md for one folder, then delete it.");
    }
  }
  for (const f of all) {
    if (f.endsWith("/CLAUDE.md") && readText(join(root, f), "").trim() !== "@AGENTS.md") {
      add(f, "a nested CLAUDE.md", "move its text to AGENTS.md in the same folder and leave CLAUDE.md as the single line @AGENTS.md.");
    }
  }

  // The checks gourd verify runs.
  const commands = manifest?.commands || {};
  if (!commands.build && !commands.test && all.some((f) => isCode(f))) {
    add(".gourd/manifest.yaml", "no build or test commands", "set commands.build and commands.test to commands that pass today.");
  }

  // One line per place: a folder already listed covers what's inside it.
  return found
    .filter((f) => !found.some((o) => o !== f && o.path !== f.path && under(f.path, o.path)))
    .filter((f) => !keep.some((k) => under(f.path, k)));
}
