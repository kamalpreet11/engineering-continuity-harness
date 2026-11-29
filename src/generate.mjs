// Writes a project from a manifest: the .gourd/ harness (managed, rewritten on
// every run) and the starting folders and docs (user-owned, written once).

import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync, readdirSync, readFileSync, statSync, mkdirSync, writeFileSync } from "node:fs";
import { copyTree, writeManaged, writeIfMissing, removeDir } from "../catalog/core/bin/lib/fsutil.mjs";
import { saveManifest, suitesFor } from "../catalog/core/bin/lib/manifest.mjs";
import { sync } from "../catalog/core/bin/lib/sync.mjs";
import * as t from "./skeleton.mjs";
import { parseYaml } from "../catalog/core/bin/lib/yaml.mjs";
import { fetchSkill, sourceFor } from "../catalog/core/bin/lib/external.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
export const CATALOG = join(HERE, "../catalog");
export const PACKAGE_ROOT = join(HERE, "..");
export const HOME_FILE = ".gourd/local/bittergourd-home";
// External skills every project gets (catalog/external-skills.yaml).
export function defaultExternalSkills() {
  return parseYaml(readFileSync(join(CATALOG, "external-skills.yaml"), "utf8")).skills.map(({ why, ...s }) => s);
}

// Merge the user's extra skills with the required ones; required can't be dropped.
export function mergeExternalSkills(existing = []) {
  const out = [...existing];
  for (const d of defaultExternalSkills()) if (!out.some((s) => s.name === d.name)) out.push(d);
  return out;
}

// Fetch every external skill the project doesn't have yet into .gourd/skills/,
// recording the commit in the manifest entry. Throws if a required one fails.
export function installExternalSkills(root, manifest, log = () => {}) {
  for (const skill of manifest.skills || []) {
    const dest = join(root, ".gourd/skills", skill.name);
    if (existsSync(join(dest, "SKILL.md")) && skill.commit) continue;
    const source = sourceFor(skill);
    const { commit, version } = fetchSkill({ ...skill, source }, dest, { commit: skill.commit });
    skill.commit = commit;
    if (version) skill.version = version;
    log(`fetched: ${skill.name} ${version ? `v${version} ` : ""}from ${skill.source} @ ${commit.slice(0, 7)}`);
  }
}

export const VERSION = JSON.parse(readFileSync(join(HERE, "../package.json"), "utf8")).version;

// The layered skill set for Kotlin mobile apps (native Android and KMP). Level 1 is
// the module kind's own skill (gourd-mobile-android / gourd-mobile-kmp); these are
// the topic skills (level 2) and the step-by-step workflows (level 3).
export const KOTLIN_MOBILE_KINDS = ["mobile-android", "mobile-kmp"];
export const KOTLIN_MOBILE_SKILLS = [
  "gourd-mobile-modules", "gourd-mobile-build-logic", "gourd-mobile-orbit-mvi", "gourd-mobile-domain", "gourd-mobile-testing",
  "gourd-mobile-coroutines", "gourd-mobile-compose-ui", "gourd-mobile-design-system", "gourd-mobile-navigation",
  "gourd-mobile-di", "gourd-mobile-data", "gourd-mobile-quality",
  "gourd-mobile-new-module", "gourd-mobile-new-screen", "gourd-mobile-new-component",
];

// Which managed skills a manifest gets. Core skills, plus one per module kind
// and provider. Anything named gourd-* that isn't wanted is removed on sync.
export function wantedSkills(manifest) {
  const comps = new Set(manifest.modules.map((m) => m.component));
  const skills = ["gourd-task", "gourd-plan", "gourd-tdd", "gourd-docs", "gourd-adr", "gourd-land", "gourd-release", "gourd-module", "gourd-analytics", "gourd-campaign"];
  if (comps.has("web") || comps.has("mobile")) skills.push("gourd-e2e");
  for (const kind of new Set(manifest.modules.map((m) => m.kind))) skills.push(`gourd-${kind}`);
  if (manifest.modules.some((m) => KOTLIN_MOBILE_KINDS.includes(m.kind))) skills.push(...KOTLIN_MOBILE_SKILLS);
  if (manifest.hosting !== "none") skills.push(`gourd-hosting-${manifest.hosting}`);
  return skills.sort();
}

export function wantedGuides(manifest) {
  const guides = ["writing", "testing", "git", "docs", "analytics", "marketing"];
  for (const kind of new Set(manifest.modules.map((m) => m.kind))) guides.push(kind);
  for (const s of suitesFor(manifest)) guides.push(s.name);
  if (manifest.modules.some((m) => m.database === "postgres")) guides.push("postgres");
  if (manifest.hosting !== "none") guides.push(`hosting-${manifest.hosting}`);
  return guides;
}

function catalogPath(...p) {
  return join(CATALOG, ...p);
}

function skillSource(name) {
  if (name.startsWith("gourd-hosting-")) return catalogPath("providers/hosting", name.slice("gourd-hosting-".length), "skill");
  const core = catalogPath("core/skills", name);
  if (existsSync(core)) return core;
  const mobile = catalogPath("mobile/skills", name);
  if (existsSync(mobile)) return mobile;
  return catalogPath("modules", name.slice("gourd-".length), "skill");
}

function guideSource(name) {
  for (const p of [
    catalogPath("core/guides", `${name}.md`),
    catalogPath("modules", name, "guide.md"),
    catalogPath("e2e", `${name}.md`),
    catalogPath("guides", `${name}.md`),
  ]) if (existsSync(p)) return p;
  if (name.startsWith("hosting-")) return catalogPath("providers/hosting", name.slice(8), "guide.md");
  return null;
}

export function generate(root, manifest, { hooks = false, log = () => {} } = {}) {
  const missing = [];
  const report = (path, result) => { if (result !== "unchanged" && result !== "kept") log(`${result}: ${path.slice(root.length + 1)}`); };
  const managed = (rel, content, mode) => report(join(root, rel), writeManaged(join(root, rel), content, mode));
  const once = (rel, content, mode) => report(join(root, rel), writeIfMissing(join(root, rel), content, mode));

  manifest.harness = { name: "bittergourd", version: VERSION };
  manifest.skills = mergeExternalSkills(manifest.skills);
  installExternalSkills(root, manifest, log);
  saveManifest(root, manifest);

  // Engine.
  copyTree(catalogPath("core/bin"), join(root, ".gourd/bin"), report);
  for (const f of ["gourd", "gourd.mjs"]) managed(`.gourd/bin/${f}`, readFileSync(catalogPath("core/bin", f), "utf8"), 0o755);
  copyTree(catalogPath("core/hooks"), join(root, ".gourd/hooks"), report, { executable: true });
  copyTree(catalogPath("core/templates"), join(root, ".gourd/templates"), report);
  managed(".gourd/README.md", t.gourdReadme());

  // Skills: copy wanted, drop managed ones no longer wanted, never touch local/.
  const skills = wantedSkills(manifest);
  for (const name of skills) {
    const src = skillSource(name);
    if (!existsSync(join(src, "SKILL.md"))) { missing.push(`skill ${name}`); continue; }
    copyTree(src, join(root, ".gourd/skills", name), report);
  }
  const skillsDir = join(root, ".gourd/skills");
  for (const name of readdirSync(skillsDir)) {
    if (name.startsWith("gourd-") && !skills.includes(name) && statSync(join(skillsDir, name)).isDirectory()) {
      removeDir(join(skillsDir, name));
      log(`removed: .gourd/skills/${name}`);
    }
  }
  once(".gourd/skills/local/README.md", t.localSkillsReadme());

  // Guides.
  for (const name of wantedGuides(manifest)) {
    const src = guideSource(name);
    if (!src) { missing.push(`guide ${name}`); continue; }
    managed(`.gourd/guides/${name}.md`, readFileSync(src, "utf8"));
  }

  // Module kinds, E2E suites, providers.
  for (const kind of new Set(manifest.modules.map((m) => m.kind))) {
    const src = catalogPath("modules", kind, "module.yaml");
    if (!existsSync(src)) { missing.push(`module kind ${kind}`); continue; }
    managed(`.gourd/modules/${kind}/module.yaml`, readFileSync(src, "utf8"));
  }
  for (const s of suitesFor(manifest)) managed(`.gourd/e2e/${s.name}.yaml`, readFileSync(catalogPath("e2e", `${s.name}.yaml`), "utf8"));
  if (manifest.hosting !== "none") managed(`.gourd/providers/hosting/${manifest.hosting}/provider.yaml`, readFileSync(catalogPath("providers/hosting", manifest.hosting, "provider.yaml"), "utf8"));
  managed(".gourd/providers/analytics/destinations.yaml", t.analyticsDestinations(manifest));

  // Remember where this copy of Bittergourd lives, so gourd add and gourd
  // upgrade can run it again before (or without) the npm package. It's
  // machine-local: .gourd/local/ is gitignored. A run from the npx cache is
  // not recorded, since that folder can disappear.
  if (!/[\\/]_npx[\\/]/.test(PACKAGE_ROOT)) {
    mkdirSync(join(root, ".gourd/local"), { recursive: true });
    writeFileSync(join(root, HOME_FILE), PACKAGE_ROOT + "\n");
  }

  // A hosting target that was switched off or changed leaves nothing behind.
  const guidesDir = join(root, ".gourd/guides");
  const hostingDir = join(root, ".gourd/providers/hosting");
  for (const f of existsSync(guidesDir) ? readdirSync(guidesDir) : []) {
    if (f.startsWith("hosting-") && f.endsWith(".md") && f !== `hosting-${manifest.hosting}.md`) { removeDir(join(guidesDir, f)); log(`removed: .gourd/guides/${f}`); }
  }
  for (const d of existsSync(hostingDir) ? readdirSync(hostingDir) : []) {
    if (d !== manifest.hosting) { removeDir(join(hostingDir, d)); log(`removed: .gourd/providers/hosting/${d}`); }
  }
  if (existsSync(hostingDir) && !readdirSync(hostingDir).length) removeDir(hostingDir);

  // CI is a gate, so it is managed too.
  const workflow = join(root, ".github/workflows/gourd.yml");
  if (manifest.ci === "github") managed(".github/workflows/gourd.yml", t.ciWorkflow());
  else if (existsSync(workflow)) {
    removeDir(workflow);
    log("removed: .github/workflows/gourd.yml");
    const dir = join(root, ".github/workflows");
    if (!readdirSync(dir).length) removeDir(dir);
  }

  // User-owned starting files.
  once("README.md", t.rootReadme(manifest));
  once(".gitignore", t.gitignore(manifest));
  once("docs/plans/README.md", t.plansReadme());
  once("docs/adr/0001-record-architecture-decisions.md", t.adr0001());
  once("docs/adr/0002-initial-stack.md", t.adr0002(manifest));
  once("docs/architecture/overview.md", t.architecture(manifest));
  once("docs/wiki/getting-started.md", t.wikiGettingStarted(manifest));
  once("docs/wiki/environments.md", t.wikiEnvironments(manifest));
  once("docs/wiki/running-tests.md", t.wikiRunningTests(manifest));
  once("docs/analytics/events.yaml", t.trackingPlan(manifest));

  for (const m of manifest.modules) once(`${m.path}/README.md`, t.moduleReadme(m));
  for (const s of suitesFor(manifest)) once(`${s.path}/README.md`, t.suiteReadme(s));
  for (const env of manifest.envs) {
    once(`engineering/infra/${env}/README.md`, t.infraReadme(env, manifest));
    once(`engineering/infra/${env}/.env.example`, t.envExample(env, manifest));
  }

  once("marketing/brand/voice.md", t.brandVoice(manifest));
  once("marketing/brand/README.md", t.brandReadme());
  once("marketing/social/README.md", t.socialReadme());
  once("marketing/campaigns/README.md", t.campaignsReadme());
  if (manifest.modules.some((m) => m.component === "mobile")) once("marketing/store-listing/README.md", t.storeListingReadme());

  const { problems, changes } = sync(root, { hooks });
  changes.forEach((c) => log(c));
  if (missing.length) throw new Error(`catalog is missing: ${missing.join(", ")}`);
  return { problems };
}

