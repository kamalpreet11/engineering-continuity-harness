// Writes a project from a manifest: the .gourd/ harness (managed, rewritten on
// every run) and the starting docs (user-owned, written once).

import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync, mkdirSync, writeFileSync } from "node:fs";
import { copyTree, writeManaged, writeIfMissing, removeDir } from "../catalog/core/bin/lib/fsutil.mjs";
import { saveManifest, conventions, DEFAULT_CONVENTIONS } from "../catalog/core/bin/lib/manifest.mjs";
import { sync } from "../catalog/core/bin/lib/sync.mjs";
import { installOutsideSkills, REQUIRED_PATH } from "../catalog/core/bin/lib/external.mjs";
import * as t from "./skeleton.mjs";
import { parseYaml } from "../catalog/core/bin/lib/yaml.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
export const CATALOG = join(HERE, "../catalog");
export const PACKAGE_ROOT = join(HERE, "..");
export const HOME_FILE = ".gourd/local/bittergourd-home";
export const VERSION = JSON.parse(readFileSync(join(HERE, "../package.json"), "utf8")).version;

// The engineering process, as skills. Every project gets all of them; an
// adopted project also gets gourd-adopt, which reconciles its own instructions.
export const SKILLS = ["gourd-task", "gourd-plan", "gourd-tdd", "gourd-docs", "gourd-adr", "gourd-land"];
export const ADOPT_BRANCH = "chore/adopt-bittergourd";
export const wantedSkills = (manifest) => (manifest.adopted ? [...SKILLS, "gourd-adopt"] : SKILLS);

// Skills, guides and templates name the default paths. A project that keeps
// its own conventions gets its own paths written in instead.
export function localize(text, c) {
  if (JSON.stringify(c) === JSON.stringify(DEFAULT_CONVENTIONS)) return text;
  const plansDir = c.plans_dir === "." ? "" : `${c.plans_dir.replace(/\/+$/, "")}/`;
  return text
    .replaceAll("docs/plans/<slug>.md", `${plansDir}${c.plan_prefix}<slug>.md`)
    .replaceAll("docs/plans/shared-lists.md", `${plansDir}${c.plan_prefix}shared-lists.md`)
    .replaceAll("docs/plans/", plansDir || "./")
    .replaceAll("docs/plans", c.plans_dir)
    .replaceAll("docs/adr/", `${c.adr_dir}/`)
    .replaceAll("docs/adr", c.adr_dir);
}

function localizeTree(dir, c) {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) localizeTree(p, c);
    else if (name.endsWith(".md")) { const t = readFileSync(p, "utf8"); const l = localize(t, c); if (l !== t) writeFileSync(p, l); }
  }
}
export const GUIDES = ["writing", "testing", "git", "docs"];

// Skills from other repos that gourd's own skills need (humanizer).
export function catalogOutsideSkills() {
  return parseYaml(readFileSync(join(CATALOG, "external-skills.yaml"), "utf8")).skills || [];
}

const catalogPath = (...p) => join(CATALOG, ...p);

export function planPathFor(c, name) {
  return `${c.plans_dir === "." ? "" : `${c.plans_dir.replace(/\/+$/, "")}/`}${c.plan_prefix}${name}.md`;
}

// Adds a line to a user-owned file if it isn't there yet.
function ensureLine(path, line, log) {
  const text = existsSync(path) ? readFileSync(path, "utf8") : "";
  if (text.split("\n").some((l) => l.trim() === line)) return;
  writeFileSync(path, `${text}${text && !text.endsWith("\n") ? "\n" : ""}${line}\n`);
  log(`updated: ${path.split("/").pop()} (+ ${line})`);
}

// Folders older versions wrote into .gourd/ that this one doesn't use.
const RETIRED_DIRS = [".gourd/modules", ".gourd/e2e", ".gourd/providers", ".gourd/skills/local"];

export function generate(root, manifest, { hooks = false, log = () => {}, scan = null } = {}) {
  const conv = conventions(manifest);
  const report = (path, result) => { if (result !== "unchanged" && result !== "kept") log(`${result}: ${path.slice(root.length + 1)}`); };
  const managed = (rel, content, mode) => report(join(root, rel), writeManaged(join(root, rel), content, mode));
  const once = (rel, content, mode) => report(join(root, rel), writeIfMissing(join(root, rel), content, mode));

  manifest.harness = { name: "bittergourd", version: VERSION };
  saveManifest(root, manifest);

  // Engine.
  copyTree(catalogPath("core/bin"), join(root, ".gourd/bin"), report);
  for (const f of ["gourd", "gourd.mjs"]) managed(`.gourd/bin/${f}`, readFileSync(catalogPath("core/bin", f), "utf8"), 0o755);
  copyTree(catalogPath("core/hooks"), join(root, ".gourd/hooks"), report, { executable: true });
  copyTree(catalogPath("core/templates"), join(root, ".gourd/templates"), report);
  localizeTree(join(root, ".gourd/templates"), conv);
  managed(".gourd/README.md", t.gourdReadme());
  managed(REQUIRED_PATH, readFileSync(catalogPath("external-skills.yaml"), "utf8"));

  // Skills: gourd's own only. Anything else in .gourd/skills/ is from an older version.
  const skillsDir = join(root, ".gourd/skills");
  const skills = wantedSkills(manifest);
  for (const name of skills) { copyTree(catalogPath("core/skills", name), join(skillsDir, name), report); localizeTree(join(skillsDir, name), conv); }
  for (const name of readdirSync(skillsDir)) {
    if (name === "INDEX.md" || skills.includes(name) || name === "local") continue;
    if (statSync(join(skillsDir, name)).isDirectory()) { removeDir(join(skillsDir, name)); log(`removed: .gourd/skills/${name}`); }
  }
  const localDir = join(skillsDir, "local");
  if (existsSync(localDir)) {
    const own = readdirSync(localDir).filter((n) => n !== "README.md");
    if (!own.length) { removeDir(localDir); log("removed: .gourd/skills/local"); }
    else log(`warning: .gourd/skills/local/ has skills of your own (${own.join(", ")}). gourd no longer links them; move them to .claude/skills/ or .agents/skills/.`);
  }

  // Guides: the process standards only.
  const guidesDir = join(root, ".gourd/guides");
  for (const name of GUIDES) managed(`.gourd/guides/${name}.md`, localize(readFileSync(catalogPath("core/guides", `${name}.md`), "utf8"), conv));
  for (const f of existsSync(guidesDir) ? readdirSync(guidesDir) : []) {
    if (f.endsWith(".md") && !GUIDES.includes(f.slice(0, -3))) { removeDir(join(guidesDir, f)); log(`removed: .gourd/guides/${f}`); }
  }
  for (const rel of RETIRED_DIRS) {
    if (rel === ".gourd/skills/local") continue;
    if (existsSync(join(root, rel))) { removeDir(join(root, rel)); log(`removed: ${rel}`); }
  }

  // Remember where this copy of Bittergourd lives, so gourd upgrade can run it
  // again before (or without) the npm package. Machine-local: .gourd/local/ is
  // gitignored. A run from the npx cache is not recorded; that folder can disappear.
  if (!/[\\/]_npx[\\/]/.test(PACKAGE_ROOT)) {
    mkdirSync(join(root, ".gourd/local"), { recursive: true });
    writeFileSync(join(root, HOME_FILE), PACKAGE_ROOT + "\n");
  }

  // CI is a gate, so it is managed too.
  const workflow = join(root, ".github/workflows/gourd.yml");
  if (manifest.ci === "github") managed(".github/workflows/gourd.yml", t.ciWorkflow());
  else if (existsSync(workflow)) {
    removeDir(workflow);
    log("removed: .github/workflows/gourd.yml");
    const dir = join(root, ".github/workflows");
    if (!readdirSync(dir).length) removeDir(dir);
  }

  // User-owned starting files. A new project gets the starting docs; an adopted
  // one keeps its own and gets the adoption plan instead.
  once(".gitignore", t.gitignore());
  ensureLine(join(root, ".gitignore"), ".gourd/local/", log);
  if (manifest.adopted) {
    if (scan) once(planPathFor(conv, "adopt-bittergourd"), t.adoptionPlan(manifest, scan, ADOPT_BRANCH));
  } else {
    once("README.md", t.rootReadme(manifest));
    once("docs/plans/README.md", t.plansReadme());
    once("docs/adr/0001-record-architecture-decisions.md", t.adr0001());
    once("docs/adr/0002-engineering-process.md", t.adr0002(manifest));
    once("docs/architecture/overview.md", t.architecture(manifest));
    once("docs/wiki/getting-started.md", t.wikiGettingStarted(manifest));
    once("docs/wiki/running-tests.md", t.wikiRunningTests(manifest));
  }

  const { problems, changes } = sync(root, { hooks });
  changes.forEach((c) => log(c));

  // Outside skills last: the links sync removed above may have pointed at old
  // copies in .gourd/skills, and the skills CLI writes the new ones.
  installOutsideSkills(root, manifest.agents || [], log);
  // The lock pins humanizer for everyone; a project that ignores *.json would
  // never commit it.
  if (spawnSync("git", ["check-ignore", "-q", "skills-lock.json"], { cwd: root }).status === 0) ensureLine(join(root, ".gitignore"), "!skills-lock.json", log);
  return { problems };
}
