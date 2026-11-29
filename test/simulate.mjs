#!/usr/bin/env node
// End-to-end simulation of Bittergourd. Every scenario runs the real CLI in a
// throwaway folder and checks the result: the wizard (scripted and piped), the
// refusals, the gates, a full agent task loop, re-runs, `add`, drift repair and
// a CI-style fresh clone. No network: remotes are local bare repos.
//
//   node test/simulate.mjs            run everything
//   node test/simulate.mjs loop       run scenarios whose name contains "loop"

import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, lstatSync, unlinkSync, appendFileSync, rmSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { parseYaml, stringifyYaml } from "../catalog/core/bin/lib/yaml.mjs";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CLI = join(REPO, "bin/create-bittergourd.mjs");
const WORK = mkdtempSync(join(tmpdir(), "bittergourd-sim-"));
const ENV = {
  ...process.env,
  GIT_AUTHOR_NAME: "Sim User", GIT_AUTHOR_EMAIL: "sim@example.com",
  GIT_COMMITTER_NAME: "Sim User", GIT_COMMITTER_EMAIL: "sim@example.com",
  GIT_CONFIG_NOSYSTEM: "1", NO_COLOR: "1",
};
delete ENV.CI;
delete ENV.GOURD_BASE;
delete ENV.BITTERGOURD_HOME;
for (const k of Object.keys(ENV)) if (k.startsWith("BITTERGOURD_SKILL_SOURCE_")) delete ENV[k];

// ---- helpers ----

function sh(cmd, args, { cwd, input, env } = {}) {
  const r = spawnSync(cmd, args, { cwd, input, encoding: "utf8", env: { ...ENV, ...env } });
  return { code: r.status, out: `${r.stdout || ""}${r.stderr || ""}` };
}
const create = (args, opts) => sh(process.execPath, [CLI, ...args], opts);
const gourd = (dir, args, opts = {}) => sh(process.execPath, [join(dir, ".gourd/bin/gourd.mjs"), ...args], { cwd: dir, ...opts });
const git = (dir, ...args) => sh("git", args, { cwd: dir });
const read = (p) => readFileSync(p, "utf8");
const write = (p, s) => { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, s); };
const yaml = (obj) => stringifyYaml(obj);
const manifest = (dir) => parseYaml(read(join(dir, ".gourd/manifest.yaml")));
let n = 0;
const fresh = (name) => { const d = join(WORK, `${String(++n).padStart(2, "0")}-${name}`); mkdirSync(d); return d; };
function bare(name, withCommit = false) {
  const d = join(WORK, `${name}.git`);
  sh("git", ["init", "-q", "--bare", "-b", "main", d]);
  if (withCommit) {
    const w = fresh(`${name}-seed`);
    git(w, "init", "-q", "-b", "main"); write(join(w, "x.txt"), "x"); git(w, "add", "."); git(w, "commit", "-qm", "init");
    git(w, "push", "-q", d, "main");
  }
  return d;
}
// A stand-in for github.com/blader/humanizer, so "upstream releases" can be simulated.
const HUMANIZER_SKILL = (version) => `---\nname: humanizer\ndescription: |\n  Rewrite AI-sounding text so it reads like the writer.\n  Use when editing prose for AI tells.\nlicense: MIT\nmetadata:\n  version: "${version}"\n---\n\n# Humanizer ${version}\n`;
const UPSTREAM = join(WORK, "humanizer-upstream.git");
const UPSTREAM_WORK = join(WORK, "humanizer-upstream-work");
function upstreamRelease(version) {
  write(join(UPSTREAM_WORK, "SKILL.md"), HUMANIZER_SKILL(version));
  git(UPSTREAM_WORK, "add", "."); git(UPSTREAM_WORK, "commit", "-qm", `release ${version}`);
  git(UPSTREAM_WORK, "push", "-q", UPSTREAM, "main");
  return git(UPSTREAM_WORK, "rev-parse", "HEAD").out.trim();
}
sh("git", ["init", "-q", "--bare", "-b", "main", UPSTREAM]);
mkdirSync(UPSTREAM_WORK); git(UPSTREAM_WORK, "init", "-q", "-b", "main");
write(join(UPSTREAM_WORK, "LICENSE"), "MIT License\n\nCopyright (c) 2025 Siqi Chen\n");
write(join(UPSTREAM_WORK, "README.md"), "# Humanizer\n");
let UPSTREAM_V1 = upstreamRelease("1.0.0");
ENV.BITTERGOURD_SKILL_SOURCE_HUMANIZER = UPSTREAM;

function answers(dir, obj) { const p = join(dir, "..", `${n}-answers.yaml`); write(p, yaml(obj)); return p; }
const isLink = (p) => { try { return lstatSync(p).isSymbolicLink(); } catch { return false; } };
const failingChecks = (out) => [...out.matchAll(/^\s+FAIL\s+(.+)$/gm)].map((m) => m[1].trim());

// ---- reporting ----

const results = [];
let current;
function scenario(name, fn) {
  const filter = process.argv[2];
  if (filter && !name.includes(filter)) return;
  current = { name, checks: [] };
  results.push(current);
  try { fn(); } catch (e) { current.checks.push({ ok: false, what: `crashed: ${e.stack}` }); }
}
function check(what, ok, detail = "") {
  current.checks.push({ ok: !!ok, what, detail: ok ? "" : detail });
}

// ============ scenarios ============

scenario("yaml: manifest round-trips through the writer and parser", () => {
  const obj = { project: { name: "Acme: Notes", slug: "acme-notes" }, remote: null, modules: [{ name: "web", path: "engineering/src/web", platforms: ["android", "ios"] }], analytics: {}, flag: true, n: 3, quoted: "yes", empty: [] };
  const back = parseYaml(stringifyYaml(obj));
  check("parse(stringify(x)) equals x", JSON.stringify(back) === JSON.stringify(obj), JSON.stringify(back));
  const tricky = parseYaml("a: 1 # comment\nb: \"has # hash\"\nlist:\n  - x\n  - name: y\n    pii: false\n");
  const block = parseYaml("description: |\n  Line one: has a colon # and a hash\n  line two\n\n  para\nfolded: >-\n  a\n  b\nafter: 1\n");
  check("block scalars (| and >-) parse, keeping colons and hashes", block.description === "Line one: has a colon # and a hash\nline two\n\npara\n" && block.folded === "a b" && block.after === 1, JSON.stringify(block));
  const multi = { text: 'two\nlines with "quotes" and \\ slash' };
  check("multi-line strings round-trip", parseYaml(stringifyYaml(multi)).text === multi.text, stringifyYaml(multi));
  check("comments, quoted hashes and list-of-maps parse", tricky.a === 1 && tricky.b === "has # hash" && tricky.list[1].pii === false, JSON.stringify(tricky));
});

scenario("wizard --config: web-only project, no remote, no commit", () => {
  const dir = fresh("web-only");
  const r = create([dir, "--config", answers(dir, { project: { name: "Acme Notes" }, components: ["web"], web: { framework: "react-vite" }, agents: ["claude"] })]);
  check("exits 0", r.code === 0, r.out);
  const m = manifest(dir);
  check("manifest has one web-react-vite module", m.modules.length === 1 && m.modules[0].kind === "web-react-vite", JSON.stringify(m.modules));
  check("slug derived from the name", m.project.slug === "acme-notes");
  check("harness version recorded", m.harness?.version === JSON.parse(read(join(REPO, "package.json"))).version);
  for (const s of ["gourd-task", "gourd-plan", "gourd-tdd", "gourd-docs", "gourd-adr", "gourd-land", "gourd-e2e", "gourd-web-react-vite", "gourd-hosting-caddy"]) check(`skill ${s} installed`, existsSync(join(dir, ".gourd/skills", s, "SKILL.md")));
  for (const s of ["gourd-backend-ts", "gourd-mobile-android", "gourd-mobile-kmp"]) check(`skill ${s} not installed`, !existsSync(join(dir, ".gourd/skills", s)));
  check("web-only project gets none of the Kotlin mobile skills", !existsSync(join(dir, ".gourd/skills/gourd-mobile-orbit-mvi")) && !existsSync(join(dir, ".gourd/skills/gourd-mobile-modules")));
  check("no backend or postgres guide", !existsSync(join(dir, ".gourd/guides/backend-ts.md")) && !existsSync(join(dir, ".gourd/guides/postgres.md")));
  check("Playwright suite folder, no Maestro", existsSync(join(dir, "engineering/e2e/playwright/README.md")) && !existsSync(join(dir, "engineering/e2e/maestro")));
  check("no store-listing for a web-only project", !existsSync(join(dir, "marketing/store-listing")));
  check("no analytics answer means analytics is off, and the docs say so", Object.keys(m.analytics).length === 0 && read(join(dir, "docs/adr/0002-initial-stack.md")).includes("Analytics: off") && read(join(dir, ".gourd/skills/gourd-analytics/SKILL.md")).includes("Check first whether analytics is on"));
  check("repo layout: docs/, engineering/, marketing/", ["docs/plans", "docs/adr", "docs/architecture", "docs/wiki", "docs/analytics/events.yaml", "engineering/src/web", "engineering/infra/staging", "marketing/campaigns"].every((p) => existsSync(join(dir, p))));
  const agents = read(join(dir, "AGENTS.md"));
  check("AGENTS.md has the managed block pointing at gourd-task", agents.includes("<!-- gourd:begin -->") && agents.includes(".gourd/skills/gourd-task/SKILL.md"));
  check("CLAUDE.md only points at AGENTS.md", read(join(dir, "CLAUDE.md")).includes("@AGENTS.md"));
  check("Claude skills are links into .gourd/skills", isLink(join(dir, ".claude/skills/gourd-task")) && read(join(dir, ".claude/skills/gourd-task/SKILL.md")).includes("name: gourd-task"));
  check("no codex/cursor/copilot wiring", !existsSync(join(dir, ".agents")) && !existsSync(join(dir, ".cursor")) && !existsSync(join(dir, ".github/skills")));
  check("git repo on main, no commits", git(dir, "symbolic-ref", "--short", "HEAD").out.trim() === "main" && git(dir, "rev-parse", "--verify", "-q", "HEAD").code !== 0);
  check("hooks active via core.hooksPath", git(dir, "config", "core.hooksPath").out.trim() === ".gourd/hooks");
  const env = read(join(dir, "engineering/infra/local/.env.example"));
  check("env example has BASE_URL and no DATABASE_URL", env.includes("BASE_URL=") && !env.includes("DATABASE_URL"));
  check("no app code generated", !existsSync(join(dir, "engineering/src/web/package.json")) && !existsSync(join(dir, "package.json")));
  const hz = join(dir, ".gourd/skills/humanizer");
  check("humanizer fetched from its repo at setup (SKILL.md and LICENSE only)", read(join(hz, "SKILL.md")) === HUMANIZER_SKILL("1.0.0") && read(join(hz, "LICENSE")).includes("MIT License") && !existsSync(join(hz, "README.md")));
  const hs = (m.skills || []).find((s) => s.name === "humanizer") || {};
  check("manifest pins humanizer: source, ref, commit, version, required", hs.source === "https://github.com/blader/humanizer" && hs.ref === "main" && hs.commit === UPSTREAM_V1 && hs.version === "1.0.0" && hs.required === true, JSON.stringify(hs));
  check("humanizer linked for Claude", isLink(join(dir, ".claude/skills/humanizer")) && read(join(dir, ".claude/skills/humanizer/SKILL.md")).includes("name: humanizer"));
  const idx = read(join(dir, ".gourd/skills/INDEX.md")).split("\n").find((l) => l.startsWith("| `humanizer`")) || "";
  check("INDEX.md lists humanizer on one row with its description", idx.includes("Rewrite AI-sounding text so it reads like the writer. Use when editing prose for AI tells."), idx);
  check("docs/AGENTS.md tells agents to humanize wiki and architecture pages", /humanizer/.test(read(join(dir, "docs/AGENTS.md"))) && read(join(dir, "docs/AGENTS.md")).includes("docs/wiki/"));
  check("gourd-docs ends with the humanizer step", read(join(dir, ".gourd/skills/gourd-docs/SKILL.md")).includes("Run the **humanizer** skill"));
  check("writing guide points at humanizer as the rule set", read(join(dir, ".gourd/guides/writing.md")).includes(".gourd/skills/humanizer/SKILL.md"));
  const doc = gourd(dir, ["doctor"]);
  check("doctor reports humanizer as current with upstream", /ok\s+skill humanizer: v1\.0\.0 @ \w{7}, current with https:\/\/github\.com\/blader\/humanizer/.test(doc.out), doc.out);
  const v = gourd(dir, ["verify"]);
  check("day-1 gourd verify passes", v.code === 0, v.out);
});

scenario("wizard --config: full stack, all agents, empty remote, commit and push", () => {
  const remote = bare("fullstack-remote");
  const dir = fresh("full-stack");
  const r = create([dir, "--config", answers(dir, {
    project: { name: "Acme Notes" }, remote,
    components: ["web", "backend", "mobile"],
    web: { framework: "nextjs" }, backend: { database: "postgres" }, mobile: { approach: "native", platforms: ["android", "ios"], app_id: "com.acme.notes" },
    analytics: { product_events: "posthog", crashes: "sentry" }, agents: ["claude", "codex", "cursor", "copilot"], commit: true, push: true,
  })]);
  check("exits 0", r.code === 0, r.out);
  const m = manifest(dir);
  check("modules: web, backend, android, ios", m.modules.map((x) => x.name).join() === "web,backend,android,ios", m.modules.map((x) => x.name).join());
  check("native mobile splits into mobile/android and mobile/ios", m.modules.find((x) => x.name === "ios")?.path === "engineering/src/mobile/ios");
  for (const s of ["gourd-web-nextjs", "gourd-backend-ts", "gourd-mobile-android", "gourd-mobile-ios"]) check(`skill ${s} installed`, existsSync(join(dir, ".gourd/skills", s, "SKILL.md")));
  const MOBILE = ["gourd-mobile-domain", "gourd-mobile-modules", "gourd-mobile-build-logic", "gourd-mobile-orbit-mvi", "gourd-mobile-testing", "gourd-mobile-coroutines", "gourd-mobile-compose-ui", "gourd-mobile-design-system", "gourd-mobile-navigation", "gourd-mobile-di", "gourd-mobile-data", "gourd-mobile-quality", "gourd-mobile-new-module", "gourd-mobile-new-screen", "gourd-mobile-new-component"];
  check("native Android gets the full Kotlin mobile skill set (15 skills)", MOBILE.every((s) => existsSync(join(dir, ".gourd/skills", s, "SKILL.md"))), MOBILE.filter((s) => !existsSync(join(dir, ".gourd/skills", s, "SKILL.md"))).join(", "));
  check("mobile skills ship their Android and KMP references", existsSync(join(dir, ".gourd/skills/gourd-mobile-orbit-mvi/references/android.md")) && existsSync(join(dir, ".gourd/skills/gourd-mobile-navigation/references/kmp.md")) && existsSync(join(dir, ".gourd/skills/gourd-mobile-testing/references/orbit-test.md")));
  check("mobile skills linked for every agent and listed in INDEX.md", [".claude", ".agents", ".cursor", ".github"].every((a) => isLink(join(dir, a, "skills/gourd-mobile-orbit-mvi"))) && read(join(dir, ".gourd/skills/INDEX.md")).includes("gourd-mobile-new-screen"));
  check("Android module runs the unitTests task and the module-graph rules", read(join(dir, ".gourd/modules/mobile-android/module.yaml")).includes("./gradlew unitTests assertModuleGraph"));
  check("postgres, playwright and maestro guides installed", ["postgres", "playwright", "maestro"].every((g) => existsSync(join(dir, `.gourd/guides/${g}.md`))));
  check("codex skills linked in .agents/skills", isLink(join(dir, ".agents/skills/gourd-task")));
  check("humanizer linked for all four agents", [".claude", ".agents", ".cursor", ".github"].every((a) => isLink(join(dir, a, "skills/humanizer"))));
  check("cursor rule and skills", existsSync(join(dir, ".cursor/rules/gourd.mdc")) && isLink(join(dir, ".cursor/skills/gourd-task")));
  check("copilot instructions and skills", read(join(dir, ".github/copilot-instructions.md")).includes("AGENTS.md") && isLink(join(dir, ".github/skills/gourd-task")));
  check("store listing and Maestro folders exist", existsSync(join(dir, "marketing/store-listing/README.md")) && existsSync(join(dir, "engineering/e2e/maestro/README.md")));
  check("ADR 0002 records the stack", read(join(dir, "docs/adr/0002-initial-stack.md")).includes("Next.js") && read(join(dir, "docs/adr/0002-initial-stack.md")).includes("product events → posthog"));
  const log = sh("git", ["--git-dir", remote, "log", "--format=%s", "main"]).out.trim();
  check("remote main has exactly the scaffold commit", /^chore: scaffold project \(bittergourd v[\d.]+\)$/.test(log), log);
  check("origin is set", git(dir, "remote", "get-url", "origin").out.trim() === remote);
  check("working tree clean after commit", git(dir, "status", "--porcelain").out.trim() === "");

  // A sneaky commit on main (bypassing pre-commit) still can't be pushed.
  write(join(dir, "docs/wiki/extra.md"), "# Extra\n");
  git(dir, "add", "."); git(dir, "commit", "-q", "--no-verify", "-m", "docs: extra");
  const push = git(dir, "push", "origin", "main");
  check("pre-push blocks pushing straight to main", push.code !== 0 && push.out.includes("blocked"), push.out);
  git(dir, "reset", "-q", "--hard", "HEAD~1");
  // A feature branch with docs only pushes fine, after verify --fast.
  git(dir, "switch", "-qc", "docs/extra");
  write(join(dir, "docs/wiki/extra.md"), "# Extra\n\nHow to do the extra thing.\n");
  git(dir, "add", "."); const c = git(dir, "commit", "-qm", "docs: add extra page");
  check("commit on a branch with a conventional message passes the hooks", c.code === 0, c.out);
  const p2 = git(dir, "push", "-q", "-u", "origin", "docs/extra");
  check("pushing a branch runs verify --fast and succeeds", p2.code === 0 && p2.out.includes("verify passed"), p2.out);
});

scenario("wizard piped: KMP mobile project through the interactive prompts", () => {
  const dir = fresh("kmp-interactive");
  const input = [
    "Pocket Garden", "",       // name, slug default
    "",                        // no remote
    "9", "3",                  // invalid component number, then mobile
    "1,3", "3", "",            // native Android + KMP is refused, then KMP; app id default
    "",                        // hosting default: None, since it's mobile only
    "",                        // CI default: No, since there's no GitHub remote
    "",                        // analytics: yes (default)
    "1,2",                     // claude, codex
    "y",                       // create
    "n",                       // no initial commit
  ].join("\n") + "\n";
  const r = create([dir], { input });
  check("exits 0", r.code === 0, r.out);
  check("re-prompts on an invalid choice", r.out.includes("Use the numbers above"), r.out);
  check("refuses KMP together with a native app", r.out.includes("Kotlin Multiplatform already covers Android and iOS"), r.out);
  const m = manifest(dir);
  const mod = m.modules[0] || {};
  check("one mobile-kmp module at engineering/src/mobile", m.modules.length === 1 && mod.kind === "mobile-kmp" && mod.path === "engineering/src/mobile", JSON.stringify(m.modules));
  check("KMP project gets the Kotlin mobile skill set and the KMP entry skill", ["gourd-mobile-kmp", "gourd-mobile-orbit-mvi", "gourd-mobile-new-module", "gourd-mobile-design-system"].every((s) => existsSync(join(dir, ".gourd/skills", s, "SKILL.md"))) && !existsSync(join(dir, ".gourd/skills/gourd-mobile-android")));
  check("both platforms and derived app id", mod.platforms?.join() === "android,ios" && mod.app_id === "com.pocket.garden", JSON.stringify(mod));
  check("CI is a question with a reason, and stays local by default", r.out.includes("Run the checks on GitHub Actions too?") && r.out.includes("If you'll use CI/CD on GitHub") && m.ci === "none" && r.out.includes("CI:        local only"), r.out);
  check("no GitHub workflow without CI, and the docs say the checks are local", !existsSync(join(dir, ".github/workflows")) && read(join(dir, "docs/wiki/running-tests.md")).includes("There is no CI") && read(join(dir, "docs/adr/0002-initial-stack.md")).includes("CI: none"));
  check("the land skill knows how to finish without CI", read(join(dir, ".gourd/skills/gourd-land/SKILL.md")).includes("the project has no CI and the checks are local"));
  check("mobile-only project defaults to no hosting target", m.hosting === "none" && r.out.includes("Hosting:   none for now"), JSON.stringify(m.hosting));
  check("no hosting skill, guide or provider without a hosting target", !existsSync(join(dir, ".gourd/skills/gourd-hosting-caddy")) && !existsSync(join(dir, ".gourd/guides/hosting-caddy.md")) && !existsSync(join(dir, ".gourd/providers/hosting")));
  check("starting docs say no hosting target is chosen yet", read(join(dir, "engineering/infra/staging/README.md")).includes("none chosen yet") && read(join(dir, "docs/adr/0002-initial-stack.md")).includes("Hosting: none chosen yet") && !read(join(dir, "engineering/infra/local/README.md")).includes("Docker Compose"));
  check("day-1 verify passes with no hosting target", r.out.includes("verify passed"), r.out);
  check("analytics is one question with a reason, not one per kind", r.out.includes("Set up analytics?") && r.out.includes("Analytics shows what people do") && !r.out.includes("Where should"), r.out);
  check("yes turns on every kind with the tool decided later", Object.keys(m.analytics).length === 5 && Object.values(m.analytics).every((v) => v === "later") && r.out.includes("Analytics: on for all kinds; tools chosen later"), JSON.stringify(m.analytics));
  check("agents claude and codex", m.agents.join() === "claude,codex");
  check("summary screen shown before generating", r.out.includes("Summary") && r.out.indexOf("Summary") < r.out.indexOf("Generated"));
  check("same result as the equivalent --config run", (() => {
    const d2 = fresh("kmp-config");
    create([d2, "--config", answers(d2, { project: { name: "Pocket Garden" }, components: ["mobile"], mobile: { approach: "kmp", platforms: ["android", "ios"] }, analytics: true, agents: ["claude", "codex"] })]);
    return JSON.stringify(manifest(d2)) === JSON.stringify(m);
  })());
  check("no commit made when declined", git(dir, "rev-parse", "--verify", "-q", "HEAD").code !== 0);
  // gourd upgrade finds Bittergourd without BITTERGOURD_HOME or npm: the
  // wizard recorded where it ran from, in a gitignored file.
  check("the project remembers where Bittergourd lives, outside git", read(join(dir, ".gourd/local/bittergourd-home")).trim() === REPO && git(dir, "check-ignore", "-q", ".gourd/local/bittergourd-home").code === 0);
  const up = gourd(dir, ["upgrade"]);
  check("gourd upgrade works with no BITTERGOURD_HOME and nothing on npm", up.code === 0 && up.out.includes("Harness refreshed"), up.out);
  const bad = gourd(dir, ["upgrade"], { env: { BITTERGOURD_HOME: join(WORK, "nowhere") } });
  check("a wrong BITTERGOURD_HOME is named, not sent to npm", bad.code === 1 && bad.out.includes("no bin/create-bittergourd.mjs there"), bad.out);
  // A hosting target can be added later and taken away again.
  const mf = join(dir, ".gourd/manifest.yaml");
  writeFileSync(mf, read(mf).replace(/^hosting: none$/m, "hosting: caddy"));
  gourd(dir, ["upgrade"]);
  check("hosting: caddy plus upgrade adds the Caddy skill, guide and provider", existsSync(join(dir, ".gourd/skills/gourd-hosting-caddy/SKILL.md")) && existsSync(join(dir, ".gourd/guides/hosting-caddy.md")) && existsSync(join(dir, ".gourd/providers/hosting/caddy/provider.yaml")));
  writeFileSync(mf, read(mf).replace(/^hosting: caddy$/m, "hosting: none"));
  gourd(dir, ["upgrade"]);
  writeFileSync(mf, read(mf).replace(/^ci: none$/m, "ci: github"));
  gourd(dir, ["upgrade"]);
  check("ci: github plus upgrade adds the workflow", existsSync(join(dir, ".github/workflows/gourd.yml")));
  writeFileSync(mf, read(mf).replace(/^ci: github$/m, "ci: none"));
  gourd(dir, ["upgrade"]);
  check("ci: none plus upgrade removes the workflow again", !existsSync(join(dir, ".github/workflows")));
  check("hosting back to none plus upgrade removes them again", !existsSync(join(dir, ".gourd/skills/gourd-hosting-caddy")) && !existsSync(join(dir, ".gourd/guides/hosting-caddy.md")) && !existsSync(join(dir, ".gourd/providers/hosting")));
});

scenario("keyboard prompts: arrows, space and enter in a terminal", () => {
  const r = spawnSync(process.execPath, [join(REPO, "test/keyboard-driver.mjs")], { encoding: "utf8", timeout: 20000 });
  let k = {};
  try { k = JSON.parse(r.stdout); } catch {}
  const detail = `${r.stdout}${r.stderr}`;
  check("space then enter picks native Android only", JSON.stringify(k.androidOnly) === JSON.stringify({ approach: "native", platforms: ["android"], app_id: "com.pocket.garden" }), detail);
  check("down arrow reaches native iOS, picked on its own", JSON.stringify(k.iosOnly?.platforms) === '["ios"]' && k.iosOnly?.approach === "native", detail);
  check("enter with nothing picked asks to press space", k.sawEmptyError === true, detail);
  check("KMP with a native app is refused, KMP alone covers both", k.sawKmpError === true && k.kmp?.approach === "kmp" && k.kmp?.platforms?.join() === "android,ios", detail);
  check("single choice moves with the arrows", k.select === "c", detail);
  check("a toggles all, a again clears, space picks one", JSON.stringify(k.agents) === '["claude"]', detail);
  check("rows are cut to the terminal width, so redraws never wrap", k.widest > 0 && k.widest <= 59, detail);
  check("the answer is shown next to the question once confirmed", k.summaryShown === true, detail);
});

scenario("refusals: the wizard stops instead of guessing", () => {
  const ok = { project: { name: "X App" }, components: ["web"] };
  let d = fresh("not-empty"); write(join(d, "notes.txt"), "hi");
  let r = create([d, "--config", answers(d, ok)]);
  check("non-empty folder is refused", r.code === 1 && r.out.includes("empty folder"), r.out);
  check("and nothing was written", !existsSync(join(d, ".gourd")) && !existsSync(join(d, ".git")));

  d = fresh("ds-store"); write(join(d, ".DS_Store"), "");
  r = create([d, "--config", answers(d, ok)]);
  check(".DS_Store alone doesn't count as content", r.code === 0, r.out);
  r = create([d, "--config", answers(d, ok)]);
  check("a folder with a harness points to gourd add", r.code === 1 && r.out.includes("gourd add"), r.out);

  d = fresh("repo-with-history"); git(d, "init", "-q", "-b", "main"); write(join(d, ".keep"), ""); git(d, "add", "."); git(d, "commit", "-qm", "x");
  unlinkSync(join(d, ".keep")); git(d, "add", "-A"); git(d, "commit", "-qm", "y");
  r = create([d, "--config", answers(d, ok)]);
  check("a repo with commits is refused", r.code === 1 && r.out.includes("commits already"), r.out);

  d = fresh("empty-repo-master"); git(d, "init", "-q", "-b", "master");
  r = create([d, "--config", answers(d, ok)]);
  check("an empty existing repo is accepted and switched to main", r.code === 0 && git(d, "symbolic-ref", "--short", "HEAD").out.trim() === "main", r.out);

  d = fresh("remote-has-refs");
  r = create([d, "--config", answers(d, { ...ok, remote: bare("non-empty", true) })]);
  check("a remote with commits is refused (no force-push)", r.code === 1 && r.out.includes("already has commits"), r.out);
  check("and no repo was initialised", !existsSync(join(d, ".git")));

  d = fresh("remote-unreachable");
  r = create([d, "--config", answers(d, { ...ok, remote: join(WORK, "does-not-exist.git") })]);
  check("an unreachable remote is refused with a hint", r.code === 1 && r.out.includes("Can't reach") && r.out.includes("check"), r.out);

  d = fresh("bad-answers");
  r = create([d, "--config", answers(d, { project: { name: "X" }, components: ["desktop", "mobile"], mobile: { approach: "native", app_id: "Not An Id" }, agents: ["vim"] })]);
  check("bad answers are all reported together", r.code === 1 && r.out.includes('unknown "desktop"') && r.out.includes("app_id") && r.out.includes('unknown "vim"'), r.out);

  d = fresh("interactive-bad-remote");
  const remote = bare("non-empty-2", true);
  r = create([d], { input: `Thing\n\n${join(WORK, "nope.git")}\n${remote}\n` });
  check("interactive: unreachable remote asks again, non-empty remote stops", r.code === 1 && r.out.includes("Can't reach") && r.out.includes("already has commits"), r.out);
});

scenario("agent loop: branch, plan, red, green, docs, analytics, commit", () => {
  const dir = fresh("loop");
  create([dir, "--config", answers(dir, { project: { name: "Notes" }, components: ["web", "backend"], backend: { database: "none" }, agents: ["claude"], commit: true })]);
  const payload = (tool, file) => JSON.stringify({ tool_name: tool, cwd: dir, tool_input: { file_path: file } });

  let g = gourd(dir, ["guard", "claude"], { input: payload("Write", join(dir, "engineering/src/backend/x.ts")) });
  check("Claude guard denies an edit on main", g.out.includes('"permissionDecision":"deny"'), g.out);
  g = gourd(dir, ["guard", "claude"], { input: payload("Write", "/tmp/elsewhere.txt") });
  check("Claude guard ignores files outside the repo", g.code === 0 && !g.out.trim(), g.out);
  g = gourd(dir, ["guard", "claude"], { input: JSON.stringify({ tool_name: "Bash", cwd: dir, tool_input: { command: "ls" } }) });
  check("Claude guard ignores non-edit tools", g.code === 0 && !g.out.trim());

  write(join(dir, "engineering/src/backend/draft.ts"), "x");
  let v = gourd(dir, ["verify"]);
  check("code changes on main fail the plan check", v.code === 1 && failingChecks(v.out).includes("plan"), v.out);
  git(dir, "add", "-A");
  const onMain = git(dir, "commit", "-m", "feat: sneak onto main");
  check("pre-commit blocks a commit on main", onMain.code !== 0 && onMain.out.includes("commits on main are blocked"), onMain.out);
  git(dir, "reset", "-q");
  unlinkSync(join(dir, "engineering/src/backend/draft.ts"));

  git(dir, "switch", "-qc", "feat/notes-api");
  g = gourd(dir, ["guard", "claude"], { input: payload("Edit", join(dir, "engineering/src/backend/x.ts")) });
  check("Claude guard allows edits on a branch", g.code === 0 && !g.out.trim(), g.out);

  // The agent creates the backend module (no dependencies: node's own runner).
  const be = join(dir, "engineering/src/backend");
  write(join(be, "package.json"), JSON.stringify({ name: "backend", type: "module", scripts: { build: "node --check src/notes.mjs", test: "node --test" } }, null, 2));
  write(join(be, "src/notes.mjs"), "export function createNote(title) { throw new Error('not implemented'); }\n");
  write(join(be, "src/notes.test.mjs"), "import { test } from 'node:test';\nimport assert from 'node:assert';\nimport { createNote } from './notes.mjs';\ntest('creates a note with a title', () => { assert.equal(createNote('Milk').title, 'Milk'); });\n");
  v = gourd(dir, ["verify"]);
  const red = failingChecks(v.out);
  check("red: test fails, plan missing, docs stale", v.code === 1 && red.includes("backend test") && red.includes("plan") && red.includes("docs"), v.out);
  check("web module is still skipped (no code)", v.out.includes("skip  module web"));

  write(join(dir, "docs/plans/notes-api.md"), "---\nbranch: feat/notes-api\ndocs: affected\n---\n\n# Notes API\n\n## Acceptance criteria\n\n- [ ] A note can be created with a title.\n");
  write(join(be, "src/notes.mjs"), "import { track } from './analytics.mjs';\nexport function createNote(title) { track('note_created', { length: title.length }); return { title }; }\n");
  write(join(be, "src/analytics.mjs"), "export function track(name, props) {}\n");
  v = gourd(dir, ["verify"]);
  const green = failingChecks(v.out);
  check("green: tests pass, plan found", !green.includes("backend test") && !green.includes("plan") && !green.includes("backend build"), v.out);
  check("docs gate still fails until docs change", green.includes("docs"), v.out);
  check("analytics gate catches an event missing from the plan", green.includes("analytics") && v.out.includes('tracks "note_created"'), v.out);

  appendFileSync(join(dir, "docs/architecture/overview.md"), "\nThe backend exposes note creation through `createNote`, which emits `note_created`.\n");
  write(join(dir, "docs/analytics/events.yaml"), "version: 1\nevents:\n  - name: note_created\n    purpose: Count notes created\n    owner: product\n    properties:\n      - name: length\n        type: integer\n        pii: false\n");
  v = gourd(dir, ["verify"]);
  check("verify passes once docs and the tracking plan are updated", v.code === 0, v.out);

  appendFileSync(join(dir, "docs/wiki/getting-started.md"), "\nWe used to deploy by hand.\n");
  v = gourd(dir, ["docs-check"]);
  check("history phrasing in the wiki fails docs-check", v.code === 1 && v.out.includes("reads as history"), v.out);
  write(join(dir, "docs/wiki/getting-started.md"), read(join(dir, "docs/wiki/getting-started.md")).replace("\nWe used to deploy by hand.\n", "\n"));
  write(join(dir, "docs/architecture/flow.md"), "# Flow\n\n```mermaid\nlist --> notes\n```\n");
  v = gourd(dir, ["docs-check"]);
  check("a Mermaid block without a diagram type fails", v.code === 1 && v.out.includes("mermaid block"), v.out);
  write(join(dir, "docs/architecture/flow.md"), "# Flow\n\n```mermaid\nflowchart LR\n    list --> notes\n```\n");

  write(join(dir, "docs/analytics/events.yaml"), read(join(dir, "docs/analytics/events.yaml")) + "      - name: email\n        type: string\n        pii: true\n");
  v = gourd(dir, ["analytics-check"]);
  check("a PII property fails the analytics gate", v.code === 1 && v.out.includes("PII"), v.out);
  write(join(dir, "docs/analytics/events.yaml"), read(join(dir, "docs/analytics/events.yaml")).replace(/      - name: email\n.*\n.*\n$/, ""));
  write(join(dir, "docs/analytics/events.yaml"), read(join(dir, "docs/analytics/events.yaml")).replace("note_created\n    purpose", "NoteCreated\n    purpose"));
  v = gourd(dir, ["analytics-check"]);
  check("a badly named event fails the analytics gate", v.code === 1 && v.out.includes("object_action"), v.out);
  write(join(dir, "docs/analytics/events.yaml"), read(join(dir, "docs/analytics/events.yaml")).replace("NoteCreated", "note_created"));

  v = gourd(dir, ["verify"]);
  check("everything green again", v.code === 0, v.out);
  git(dir, "add", "-A");
  const c = git(dir, "commit", "-qm", "feat(notes): create notes with a title");
  check("the user's commit on the branch passes the hooks", c.code === 0, c.out);
  v = gourd(dir, ["verify"]);
  check("verify still passes after commit (diff vs main)", v.code === 0, v.out);

  // Regression: a modified tracked file is the first line of `git status` (" M path"); it must still count as a code change.
  git(dir, "switch", "-qc", "fix/rename");
  write(join(be, "src/notes.mjs"), read(join(be, "src/notes.mjs")) + "// tweak\n");
  write(join(dir, "docs/plans/rename.md"), "---\nbranch: fix/rename\n---\n\n# Rename\n");
  git(dir, "add", "docs/plans/rename.md"); git(dir, "commit", "-qm", "docs: add plan");
  v = gourd(dir, ["docs-check"], { env: { GOURD_BASE: "HEAD" } });   // only the working tree counts
  check("docs-check sees a modified file even when it's the first git status line", v.code === 1 && v.out.includes("engineering/src/backend/src/notes.mjs"), v.out);
  git(dir, "checkout", "-q", "--", "."); git(dir, "switch", "-q", "feat/notes-api");
  git(dir, "branch", "-q", "-D", "fix/rename");

  // Tests first for every code change, not only UI work.
  git(dir, "switch", "-qc", "fix/title-trim");
  write(join(dir, "docs/plans/title-trim.md"), "---\nbranch: fix/title-trim\ndocs: not-affected\n---\n\n# Trim titles\n");
  git(dir, "add", "-A"); git(dir, "commit", "-qm", "docs: plan title trimming");
  const HEADONLY = { GOURD_BASE: "HEAD" };
  write(join(be, "src/notes.mjs"), read(join(be, "src/notes.mjs")).replace("return { title }", "return { title: title.trim() }"));
  let t = gourd(dir, ["tests-check"], { env: HEADONLY });
  check("tests gate: a non-UI code change with no test change fails", t.code === 1 && t.out.includes("no tests did") && t.out.includes("gourd-tdd"), t.out);
  v = gourd(dir, ["verify"], { env: HEADONLY });
  check("gourd verify fails on it as 'tests'", v.code === 1 && failingChecks(v.out).includes("tests"), v.out);
  write(join(be, "src/notes.test.mjs"), read(join(be, "src/notes.test.mjs")) + "test('trims the title', () => { assert.equal(createNote('  Milk ').title, 'Milk'); });\n");
  t = gourd(dir, ["tests-check"], { env: HEADONLY });
  check("tests gate: passes once a test changes with the code", t.code === 0 && t.out.includes("1 test file"), t.out);
  git(dir, "checkout", "-q", "--", "engineering/src/backend/src/notes.test.mjs");
  write(join(dir, "docs/plans/title-trim.md"), "---\nbranch: fix/title-trim\ndocs: not-affected\ntests: not-affected\n---\n\n# Trim titles\n");
  t = gourd(dir, ["tests-check"], { env: HEADONLY });
  check("tests gate: 'tests: not-affected' without a reason still fails", t.code === 1 && t.out.includes("tests_reason"), t.out);
  write(join(dir, "docs/plans/title-trim.md"), "---\nbranch: fix/title-trim\ndocs: not-affected\ntests: not-affected\ntests_reason: Only renames an internal variable; behaviour is unchanged.\n---\n\n# Trim titles\n");
  git(dir, "add", "docs/plans/title-trim.md"); git(dir, "commit", "-qm", "docs: mark tests not affected");
  t = gourd(dir, ["tests-check"], { env: HEADONLY });
  check("tests gate: an explained exemption passes and is shown", t.code === 0 && t.out.includes("renames an internal variable"), t.out);
  const tmp = git(dir, "stash", "-q"); git(dir, "checkout", "-q", "--detach"); git(dir, "stash", "pop", "-q");
  t = gourd(dir, ["tests-check"], { env: { ...HEADONLY, CI: "true" } });
  check("CI (detached): without the branch name the plan's exemption can't be found", t.code === 1, t.out);
  t = gourd(dir, ["tests-check"], { env: { ...HEADONLY, CI: "true", GOURD_BRANCH: "fix/title-trim" } });
  check("CI (detached): GOURD_BRANCH finds the plan and honours the exemption", t.code === 0, t.out);
  t = gourd(dir, ["docs-check"], { env: { ...HEADONLY, CI: "true", GITHUB_HEAD_REF: "fix/title-trim" } });
  check("CI (detached): GITHUB_HEAD_REF also works, for docs exemptions too", t.code === 0 && t.out.includes("not-affected"), t.out);
  git(dir, "checkout", "-q", "--", "."); git(dir, "switch", "-q", "feat/notes-api");

  // docs: not-affected escape hatch.
  git(dir, "switch", "-qc", "refactor/rename");
  write(join(be, "src/notes.mjs"), read(join(be, "src/notes.mjs")).replace("createNote(title)", "createNote(title /* trimmed */)"));
  v = gourd(dir, ["verify"]);
  check("a code-only change without a plan fails", v.code === 1 && failingChecks(v.out).includes("plan"), v.out);
  write(join(dir, "docs/plans/rename.md"), "---\nbranch: refactor/rename\ndocs: not-affected\n---\n\n# Rename\n\nInternal comment only; no behaviour changes.\n");
  v = gourd(dir, ["verify"]);
  check("plan with docs: not-affected lets a docs-free change pass", v.code === 0, v.out);
});

scenario("re-run: upgrade, add, drift repair, user content preserved", () => {
  const dir = fresh("rerun");
  create([dir, "--config", answers(dir, { project: { name: "Acme Notes" }, components: ["web"], agents: ["claude"] })]);
  write(join(dir, "AGENTS.md"), read(join(dir, "AGENTS.md")) + "\n## Team notes\n\nOur own rule: keep PRs small.\n");
  write(join(dir, ".gourd/skills/local/release-checklist/SKILL.md"), "---\nname: release-checklist\ndescription: \"Use before tagging a release.\"\n---\n\n# Release checklist\n");
  write(join(dir, "docs/wiki/getting-started.md"), "# Getting started\n\nOur own words.\n");
  write(join(dir, ".gourd/guides/git.md"), "tampered");

  let r = create(["upgrade"], { cwd: dir });
  check("upgrade exits 0", r.code === 0, r.out);
  const agents = read(join(dir, "AGENTS.md"));
  check("AGENTS.md keeps the user's section and the managed block", agents.includes("Our own rule: keep PRs small.") && agents.includes("gourd-task/SKILL.md") && agents.split("<!-- gourd:begin -->").length === 2);
  check("managed guide restored", read(join(dir, ".gourd/guides/git.md")).includes("# Git"));
  check("user wiki page untouched", read(join(dir, "docs/wiki/getting-started.md")).includes("Our own words."));
  check("local skill kept and linked for Claude", existsSync(join(dir, ".gourd/skills/local/release-checklist/SKILL.md")) && isLink(join(dir, ".claude/skills/release-checklist")));
  check("local skill listed in INDEX.md", read(join(dir, ".gourd/skills/INDEX.md")).includes("release-checklist"));

  r = gourd(dir, ["add", "mobile", "--config", answers(dir, { mobile: { approach: "kmp", platforms: ["android"] } })], { env: { BITTERGOURD_HOME: REPO } });
  const m = manifest(dir);
  check("gourd add mobile adds only a KMP module", r.code === 0 && m.modules.map((x) => x.kind).join() === "web-react-vite,mobile-kmp", r.out);
  check("mobile skill, guide and Maestro suite appear", existsSync(join(dir, ".gourd/skills/gourd-mobile-kmp/SKILL.md")) && existsSync(join(dir, ".gourd/guides/maestro.md")) && existsSync(join(dir, "engineering/e2e/maestro/README.md")));
  check("engineering/AGENTS.md now lists the mobile module", read(join(dir, "engineering/AGENTS.md")).includes("mobile-kmp"));
  check("new mobile skill linked for Claude", isLink(join(dir, ".claude/skills/gourd-mobile-kmp")));
  r = gourd(dir, ["add", "web"], { env: { BITTERGOURD_HOME: REPO } });
  check("adding a second web without a name is refused", r.code === 1 && r.out.includes("give it a name"), r.out);
  r = gourd(dir, ["add", "backend", "payments", "--config", answers(dir, { backend: { database: "postgres" } })], { env: { BITTERGOURD_HOME: REPO } });
  const pay = manifest(dir).modules.find((x) => x.name === "payments");
  check("a named second backend gets its own folder", r.code === 0 && pay?.path === "engineering/src/payments" && existsSync(join(dir, "engineering/src/payments/README.md")), r.out);
  check("postgres guide installed with it", existsSync(join(dir, ".gourd/guides/postgres.md")));

  unlinkSync(join(dir, ".claude/skills/gourd-task"));
  unlinkSync(join(dir, ".claude/skills/humanizer"));
  write(join(dir, "AGENTS.md"), read(join(dir, "AGENTS.md")).replace("Before any task", "Whenever"));
  r = gourd(dir, ["sync", "--check"]);
  check("sync --check reports a missing link and an edited block", r.code === 1 && r.out.includes("gourd-task") && r.out.includes("humanizer") && r.out.includes("AGENTS.md"), r.out);
  const v = gourd(dir, ["verify"]);
  check("verify fails on drift", v.code === 1 && failingChecks(v.out).includes("wiring"), v.out);
  r = gourd(dir, ["sync"]);
  check("sync repairs both", r.code === 0 && gourd(dir, ["sync", "--check"]).code === 0, r.out);
  check("a second sync changes nothing", gourd(dir, ["sync"]).out.includes("already in sync"));

  write(join(dir, ".claude/settings.json"), "{ not json");
  r = gourd(dir, ["sync"]);
  check("invalid .claude/settings.json is reported and left alone", r.code === 1 && read(join(dir, ".claude/settings.json")) === "{ not json", r.out);
  write(join(dir, ".claude/settings.json"), JSON.stringify({ model: "opus", hooks: { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "other-tool" }] }] } }));
  gourd(dir, ["sync"]);
  const s = JSON.parse(read(join(dir, ".claude/settings.json")));
  check("existing Claude settings are merged, not replaced", s.model === "opus" && s.hooks.PreToolUse.length === 2 && s.hooks.PreToolUse[0].hooks[0].command === "other-tool");
});

scenario("upgrade: the wizard again, answers kept, settings filled from the project", () => {
  const dir = fresh("upgrade-wizard");
  create([dir, "--config", answers(dir, { project: { name: "Upgrade Me" }, components: ["web"], ci: "github", analytics: true, agents: ["claude", "codex"] })]);
  check("starts with the GitHub workflow and Codex links", existsSync(join(dir, ".github/workflows/gourd.yml")) && isLink(join(dir, ".agents/skills/gourd-task")));

  // A project set up before the CI question existed has no ci line. Upgrade
  // must keep its workflow, not read the gap as "no CI".
  const mf = join(dir, ".gourd/manifest.yaml");
  writeFileSync(mf, read(mf).replace(/^ci: github\n/m, ""));
  let r = gourd(dir, ["upgrade"]);
  check("a manifest from before the CI question keeps its workflow on upgrade", r.code === 0 && existsSync(join(dir, ".github/workflows/gourd.yml")) && manifest(dir).ci === "github", r.out);
  check("and says it filled the setting in from the project", r.out.includes("Filled in from the project") && r.out.includes("your GitHub workflow is kept"), r.out);
  check("no terminal: every answer kept, and it says nothing changed", r.out.includes("None. The harness files are refreshed"), r.out);

  // The wizard again: keep parts and hosting, turn CI off, keep analytics,
  // swap Codex for Cursor, then decline.
  const answersIn = (lines) => lines.join("\n") + "\n";
  r = gourd(dir, ["upgrade", "--ask"], { input: answersIn(["", "", "2", "", "1,3", "n"]) });
  check("declining at Apply changes nothing", r.code === 1 && r.out.includes("Nothing was changed") && existsSync(join(dir, ".github/workflows/gourd.yml")) && manifest(dir).ci === "github", r.out);
  check("current answers are the defaults", r.out.includes("Your current answers are selected") && r.out.includes("Choose 1-2 (1)") && r.out.includes("(1,2)"), r.out);
  check("changes are listed before anything is written", /CI\s+GitHub Actions\s+→\s+local only/.test(r.out) && /Agents\s+claude, codex\s+→\s+claude, cursor/.test(r.out), r.out);

  r = gourd(dir, ["upgrade", "--ask"], { input: answersIn(["", "", "2", "", "1,3", "y"]) });
  const m = manifest(dir);
  check("applying turns CI off and removes the workflow", r.code === 0 && m.ci === "none" && !existsSync(join(dir, ".github/workflows")), r.out);
  check("Cursor gets its links and rule; Codex's links are removed", isLink(join(dir, ".cursor/skills/gourd-task")) && existsSync(join(dir, ".cursor/rules/gourd.mdc")) && !existsSync(join(dir, ".agents")), r.out);
  check("unchanged answers stay as they were", m.hosting === "caddy" && Object.keys(m.analytics).length === 5 && m.modules.length === 1);
  check("the project still verifies", gourd(dir, ["verify", "--fast"]).code === 0);

  // Parts can be added, not removed.
  r = gourd(dir, ["upgrade", "--ask"], { input: answersIn(["3", "1,3", "1", "", "", "", "", "1,3", "y"]) });
  const m2 = manifest(dir);
  check("dropping an existing part is refused and asked again", r.out.includes("Upgrade adds parts but doesn't remove them"), r.out);
  check("adding mobile asks only its questions and adds the module", r.code === 0 && m2.modules.some((x) => x.kind === "mobile-android") && m2.modules.some((x) => x.kind === "web-react-vite") && existsSync(join(dir, ".gourd/skills/gourd-mobile-android/SKILL.md")), r.out);
  check("and points to the ADR and architecture docs", r.out.includes("gourd-adr"), r.out);
});

scenario("remote: gourd remote adds only an empty remote", () => {
  const dir = fresh("remote-later");
  create([dir, "--config", answers(dir, { project: { name: "Later" }, components: ["backend"] })]);
  let r = gourd(dir, ["remote", bare("later-full", true)]);
  check("refuses a non-empty remote", r.code === 1 && r.out.includes("not empty"), r.out);
  const empty = bare("later-empty");
  r = gourd(dir, ["remote", empty]);
  check("adds an empty one as origin", r.code === 0 && git(dir, "remote", "get-url", "origin").out.trim() === empty, r.out);
  r = gourd(dir, ["remote", empty]);
  check("refuses when origin already exists", r.code === 1 && r.out.includes("already set"), r.out);
});

scenario("fresh clone and CI: links survive, hooks need one sync, CI gates run", () => {
  const remote = bare("ci-remote");
  const dir = fresh("ci-origin");
  create([dir, "--config", answers(dir, { project: { name: "CI App" }, remote, components: ["backend"], ci: "github", agents: ["claude", "codex"], commit: true, push: true })]);
  const base = git(dir, "rev-parse", "HEAD").out.trim();
  git(dir, "switch", "-qc", "feat/health");
  const be = join(dir, "engineering/src/backend");
  write(join(be, "package.json"), JSON.stringify({ name: "b", type: "module", scripts: { build: "node --check src/a.mjs", test: "node --test" } }));
  write(join(be, "src/a.mjs"), "export const ok = () => true;\n");
  write(join(be, "src/a.test.mjs"), "import { test } from 'node:test';\nimport assert from 'node:assert';\nimport { ok } from './a.mjs';\ntest('ok', () => assert.ok(ok()));\n");
  write(join(dir, "docs/plans/health.md"), "---\nbranch: feat/health\n---\n\n# Health\n");
  appendFileSync(join(dir, "docs/architecture/overview.md"), "\nThe backend answers `ok()`.\n");
  git(dir, "add", "-A"); git(dir, "commit", "-qm", "feat: add health check");
  const pushed = git(dir, "push", "-q", "-u", "origin", "feat/health");
  check("feature branch pushes (pre-push verify passes)", pushed.code === 0, pushed.out);

  const clone = join(WORK, "ci-clone");
  sh("git", ["clone", "-q", "-b", "feat/health", remote, clone]);
  check("humanizer is committed with the project (no submodule needed)", existsSync(join(clone, ".gourd/skills/humanizer/SKILL.md")) && !existsSync(join(clone, ".gitmodules")));
  check("skill links survive a clone", isLink(join(clone, ".claude/skills/gourd-task")) && existsSync(join(clone, ".agents/skills/gourd-task/SKILL.md")));
  let v = gourd(clone, ["verify"]);
  check("a fresh clone flags that hooks aren't on yet", v.code === 1 && v.out.includes("core.hooksPath"), v.out);
  gourd(clone, ["sync"]);
  v = gourd(clone, ["verify"]);
  check("after gourd sync the clone verifies", v.code === 0, v.out);

  const ci = join(WORK, "ci-checkout");
  sh("git", ["clone", "-q", remote, ci]); git(ci, "checkout", "-q", "--detach", "origin/feat/health");
  v = gourd(ci, ["verify"], { env: { CI: "true", GOURD_BASE: base } });
  check("CI run (detached, GOURD_BASE set) passes", v.code === 0, v.out);
  check("CI ran the backend build and tests", v.out.includes("pass  backend build") && v.out.includes("pass  backend test"), v.out);
  writeFileSync(join(ci, "engineering/src/backend/src/a.mjs"), "export const ok = () => false;\n");
  v = gourd(ci, ["verify"], { env: { CI: "true", GOURD_BASE: base } });
  check("CI fails when a test breaks", v.code === 1 && failingChecks(v.out).includes("backend test"), v.out);
  const wf = read(join(dir, ".github/workflows/gourd.yml"));
  check("workflow runs gourd verify with the PR base and branch", wf.includes(".gourd/bin/gourd verify") && wf.includes("GOURD_BASE") && wf.includes("GOURD_BRANCH: ${{ github.head_ref }}"));
});

scenario("humanizer: linked to its repo, required, updated from upstream", () => {
  let found = [];
  const walk = (d) => { for (const f of sh("find", [d, "-name", "SKILL.md"]).out.trim().split("\n").filter(Boolean)) found.push(f); };
  walk(join(REPO, "catalog"));
  check("the Bittergourd package ships no copy of humanizer", !found.some((f) => read(f).includes("name: humanizer")) && read(join(REPO, "catalog/external-skills.yaml")).includes("https://github.com/blader/humanizer"));

  const dir = fresh("humanizer");
  create([dir, "--config", answers(dir, { project: { name: "Docs App" }, components: ["web"], agents: ["claude", "codex"], skills: [], commit: true })]);
  check("an empty skills list in the answers still installs humanizer (required)", existsSync(join(dir, ".gourd/skills/humanizer/SKILL.md")));
  let r = gourd(dir, ["skills"]);
  check("gourd skills: up to date", r.code === 0 && r.out.includes("humanizer") && r.out.includes("up to date"), r.out);

  const v2 = upstreamRelease("1.1.0");
  r = gourd(dir, ["skills"]);
  check("after an upstream release, gourd skills reports the update", r.out.includes(`update available → ${v2.slice(0, 7)}`), r.out);
  r = gourd(dir, ["doctor"]);
  check("doctor warns about the update", r.out.includes("update available") && r.out.includes("gourd skills update humanizer"), r.out);
  check("upgrade alone doesn't change the pinned skill", create(["upgrade"], { cwd: dir }).code === 0 && read(join(dir, ".gourd/skills/humanizer/SKILL.md")).includes("1.0.0"));

  git(dir, "switch", "-qc", "chore/skills");
  r = gourd(dir, ["skills", "update", "humanizer"]);
  check("gourd skills update pulls the new version", r.code === 0 && read(join(dir, ".gourd/skills/humanizer/SKILL.md")) === HUMANIZER_SKILL("1.1.0"), r.out);
  const hs = manifest(dir).skills.find((s) => s.name === "humanizer");
  check("manifest now pins the new commit and version", hs.commit === v2 && hs.version === "1.1.0", JSON.stringify(hs));
  const changed = git(dir, "status", "--porcelain").out;
  check("the update is a reviewable diff of the skill and the manifest", changed.includes(".gourd/skills/humanizer/SKILL.md") && changed.includes(".gourd/manifest.yaml"), changed);
  check("verify passes after the update", gourd(dir, ["verify"]).code === 0);
  git(dir, "add", "-A");
  check("the user can commit it on the branch", git(dir, "commit", "-qm", "chore(skills): update humanizer").code === 0);
  check("a second update is a no-op", gourd(dir, ["skills", "update"]).out.includes("already current"));

  write(join(dir, ".gourd/skills/humanizer/SKILL.md"), "edited by hand");
  r = gourd(dir, ["skills", "restore", "humanizer"]);
  check("gourd skills restore puts back the pinned commit", r.code === 0 && read(join(dir, ".gourd/skills/humanizer/SKILL.md")) === HUMANIZER_SKILL("1.1.0"), r.out);
  rmSync(join(dir, ".gourd/skills/humanizer"), { recursive: true });
  const v = gourd(dir, ["verify"]);
  check("verify fails when humanizer is missing, and says how to fix it", v.code === 1 && failingChecks(v.out).includes("wiring") && v.out.includes("skills restore"), v.out);
  gourd(dir, ["skills", "restore"]);
  check("restore brings it back and verify passes", gourd(dir, ["verify"]).code === 0);

  const extra = join(WORK, "brand-voice.git");
  sh("git", ["init", "-q", "--bare", "-b", "main", extra]);
  const ew = join(WORK, "brand-voice-work"); mkdirSync(ew); git(ew, "init", "-q", "-b", "main");
  write(join(ew, "skills/brand-voice/SKILL.md"), "---\nname: brand-voice\ndescription: \"Use when writing marketing copy.\"\n---\n\n# Brand voice\n");
  git(ew, "add", "."); git(ew, "commit", "-qm", "init"); git(ew, "push", "-q", extra, "main");
  const d2 = fresh("extra-skill");
  r = create([d2, "--config", answers(d2, { project: { name: "Extra" }, components: ["web"], skills: [{ name: "brand-voice", source: extra, path: "skills/brand-voice", files: ["SKILL.md"] }] })]);
  check("answers can add more skills from other repos (with a subfolder path)", r.code === 0 && existsSync(join(d2, ".gourd/skills/brand-voice/SKILL.md")) && isLink(join(d2, ".claude/skills/brand-voice")) && existsSync(join(d2, ".gourd/skills/humanizer/SKILL.md")), r.out);

  const d3 = fresh("upstream-down");
  r = create([d3, "--config", answers(d3, { project: { name: "Offline" }, components: ["web"] })], { env: { BITTERGOURD_SKILL_SOURCE_HUMANIZER: join(WORK, "gone.git") } });
  check("if humanizer's repo can't be reached, the wizard stops and writes nothing", r.code === 1 && r.out.includes("humanizer") && !existsSync(join(d3, ".gourd")) && !existsSync(join(d3, ".git")), r.out);
});

scenario("architecture: ViewModels depend on use cases, never repositories", () => {
  for (const [label, mobile, path] of [
    ["Android", { approach: "native", platforms: ["android"] }, "engineering/src/mobile/android/feature/profile/src/main/kotlin/com/acme/profile"],
    ["KMP", { approach: "kmp", platforms: ["android", "ios"] }, "engineering/src/mobile/feature/profile/src/commonMain/kotlin/com/acme/profile"],
  ]) {
    const dir = fresh(`arch-${label.toLowerCase()}`);
    create([dir, "--config", answers(dir, { project: { name: `Arch ${label}` }, components: ["mobile"], mobile, commit: true })]);
    check(`${label}: projects get the gourd-mobile-domain skill`, existsSync(join(dir, ".gourd/skills/gourd-mobile-domain/SKILL.md")));
    let r = gourd(dir, ["architecture-check"]);
    check(`${label}: passes with no code yet`, r.code === 0, r.out);

    const vm = join(dir, path, "ProfileViewModel.kt");
    write(vm, "package com.acme.profile\n\nimport com.acme.middleware.user.api.UserRepository\n\n@HiltViewModel\ninternal class ProfileViewModel @Inject constructor(\n    private val users: UserRepository,\n) : ViewModel()\n");
    r = gourd(dir, ["architecture-check"]);
    check(`${label}: a ViewModel taking a repository fails, naming the file, line and fix`, r.code === 1 && r.out.includes("ProfileViewModel.kt:6") && r.out.includes("takes UserRepository") && r.out.includes("imports UserRepository") && r.out.includes("gourd-mobile-domain"), r.out);
    const v = gourd(dir, ["verify"]);
    check(`${label}: gourd verify fails on it too`, v.code === 1 && failingChecks(v.out).includes("architecture"), v.out);

    write(vm, "package com.acme.profile\n\nimport com.acme.profile.domain.ObserveCurrentUserUseCase\n\n// Takes use cases only; never a UserRepository.\ninternal class ProfileViewModel(\n    private val observeCurrentUser: ObserveCurrentUserUseCase,\n) : ViewModel()\n");
    write(join(dir, path, "domain/ObserveCurrentUserUseCase.kt"), "package com.acme.profile.domain\n\ninternal class ObserveCurrentUserUseCase(private val users: UserRepository) {\n    operator fun invoke() = users.observeCurrentUser()\n}\n");
    r = gourd(dir, ["architecture-check"]);
    check(`${label}: use cases may take repositories; the ViewModel passes once it takes use cases`, r.code === 0 && r.out.includes("1 ViewModel file"), r.out);

    const testDir = path.replace(/src\/(main|commonMain)/, label === "KMP" ? "src/commonTest" : "src/test");
    write(join(dir, testDir, "ProfileViewModelTest.kt"), "import com.acme.middleware.user.api.FakeUserRepository\nclass ProfileViewModelTest { val vm = ProfileViewModel(ObserveCurrentUserUseCase(FakeUserRepository())) }\n");
    check(`${label}: tests may use repository fakes`, gourd(dir, ["architecture-check"]).code === 0);

    write(join(dir, path, "SearchViewModel.kt"), "internal class SearchViewModel(private val dao: SearchDao) : ViewModel()\n");
    r = gourd(dir, ["architecture-check"]);
    check(`${label}: DAOs and data sources are blocked too`, r.code === 1 && r.out.includes("takes SearchDao"), r.out);
  }
  const web = fresh("arch-web");
  create([web, "--config", answers(web, { project: { name: "Arch Web" }, components: ["web"] })]);
  write(join(web, "engineering/src/web/src/ProfileViewModel.kt"), "class ProfileViewModel(private val r: UserRepository)\n");
  check("projects without Kotlin mobile modules skip the check", gourd(web, ["architecture-check"]).out.includes("skip"));
});

scenario("humanizer: real fetch from github.com/blader/humanizer", () => {
  const live = sh("git", ["ls-remote", "https://github.com/blader/humanizer", "main"], { env: { GIT_TERMINAL_PROMPT: "0" } });
  if (live.code !== 0) { check("skipped: github.com not reachable from this machine", true); return; }
  const head = live.out.split(/\s+/)[0];
  const dir = fresh("humanizer-live");
  const env = { ...ENV }; delete env.BITTERGOURD_SKILL_SOURCE_HUMANIZER;
  const r = spawnSync(process.execPath, [CLI, dir, "--config", answers(dir, { project: { name: "Live" }, components: ["web"] })], { encoding: "utf8", env });
  check("wizard fetches the real humanizer", r.status === 0 && read(join(dir, ".gourd/skills/humanizer/SKILL.md")).includes("name: humanizer"), `${r.stdout}${r.stderr}`);
  check("pinned at upstream main's current commit", manifest(dir).skills[0].commit === head);
  check("its MIT license comes with it", read(join(dir, ".gourd/skills/humanizer/LICENSE")).includes("MIT License"));
});

// ============ report ============

let passed = 0, failed = 0;
for (const s of results) {
  const bad = s.checks.filter((c) => !c.ok);
  console.log(`\n${bad.length ? "✗" : "✓"} ${s.name}`);
  for (const c of s.checks) {
    if (c.ok) passed++; else failed++;
    console.log(`  ${c.ok ? "✓" : "✗"} ${c.what}`);
    if (!c.ok && c.detail) console.log(c.detail.split("\n").slice(-25).map((l) => `      ${l}`).join("\n"));
  }
}
console.log(`\n${passed} checks passed, ${failed} failed, ${results.length} scenarios. Work folder: ${WORK}`);
if (!failed) rmSync(WORK, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
