#!/usr/bin/env node
// End-to-end simulation of Bittergourd. Every scenario runs the real CLI in a
// throwaway folder and checks the result: the wizard (scripted and piped), the
// refusals, the gates, a full agent task loop, re-runs, `add`, drift repair and
// a CI-style fresh clone. Remotes and the humanizer "upstream" are local bare
// repos; the one network need is the skills CLI from npm (cached after one run),
// plus the live humanizer check, which skips itself when GitHub is unreachable.
//
//   node test/simulate.mjs            run everything
//   node test/simulate.mjs loop       run scenarios whose name contains "loop"

import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, lstatSync, unlinkSync, appendFileSync, rmSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { parseYaml, stringifyYaml } from "../catalog/core/bin/lib/yaml.mjs";
import { matchesPattern } from "../catalog/core/bin/lib/glob.mjs";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CLI = join(REPO, "bin/create-bittergourd.mjs");
const WORK = mkdtempSync(join(tmpdir(), "bittergourd-sim-"));
const ENV = {
  ...process.env,
  GIT_AUTHOR_NAME: "Sim User", GIT_AUTHOR_EMAIL: "sim@example.com",
  GIT_COMMITTER_NAME: "Sim User", GIT_COMMITTER_EMAIL: "sim@example.com",
  GIT_CONFIG_NOSYSTEM: "1", NO_COLOR: "1", DO_NOT_TRACK: "1",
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
ENV.BITTERGOURD_SKILL_SOURCE_HUMANIZER = `file://${UPSTREAM}`;
const SKILLS_CLI = "skills@1.10.1";
const skillsCli = (dir, ...args) => sh("npx", ["--yes", SKILLS_CLI, ...args], { cwd: dir });
const lock = (dir) => JSON.parse(read(join(dir, "skills-lock.json")));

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
  const obj = { project: { name: "Acme: Notes", slug: "acme-notes" }, remote: null, ci: "none", agents: ["claude", "codex"], commands: {}, flag: true, n: 3, quoted: "yes", empty: [] };
  const back = parseYaml(stringifyYaml(obj));
  check("parse(stringify(x)) equals x", JSON.stringify(back) === JSON.stringify(obj), JSON.stringify(back));
  const tricky = parseYaml("a: 1 # comment\nb: \"has # hash\"\nlist:\n  - x\n  - name: y\n    pii: false\n");
  const block = parseYaml("description: |\n  Line one: has a colon # and a hash\n  line two\n\n  para\nfolded: >-\n  a\n  b\nafter: 1\n");
  check("block scalars (| and >-) parse, keeping colons and hashes", block.description === "Line one: has a colon # and a hash\nline two\n\npara\n" && block.folded === "a b" && block.after === 1, JSON.stringify(block));
  const multi = { text: 'two\nlines with "quotes" and \\ slash' };
  check("multi-line strings round-trip", parseYaml(stringifyYaml(multi)).text === multi.text, stringifyYaml(multi));
  check("comments, quoted hashes and list-of-maps parse", tricky.a === 1 && tricky.b === "has # hash" && tricky.list[1].pii === false, JSON.stringify(tricky));
});

scenario("glob: covers patterns", () => {
  const m = matchesPattern;
  check("** crosses folders", m("src/weather/api/fetch.mjs", "src/weather/**") && m("src/weather/x.mjs", "src/weather/**"));
  check("**/ matches zero folders", m("src/a.mjs", "src/**/a.mjs") && m("src/x/y/a.mjs", "src/**/a.mjs"));
  check("* stays in one segment", m("src/a.mjs", "src/*.mjs") && !m("src/x/a.mjs", "src/*.mjs"));
  check("? is one character", m("v1.txt", "v?.txt") && !m("v10.txt", "v?.txt"));
  check("a plain path is that file", m("platformio.ini", "platformio.ini") && !m("platformio.ini.bak", "platformio.ini"));
  check("a plain folder covers what's inside", m("src/weather/x.mjs", "src/weather") && m("src/weather/x.mjs", "src/weather/") && !m("src/weatherman.mjs", "src/weather"));
  check("dots and brackets are literal", m("a.b", "a.b") && !m("axb", "a.b") && m("[x].md", "[x].md") && m("a.b/c", "a.b/*"));
  check("./ prefix is ignored", m("src/a.mjs", "./src/*.mjs"));
});

const SKILLS = ["gourd-adr", "gourd-docs", "gourd-land", "gourd-plan", "gourd-task", "gourd-tdd"];
const ls = (d) => sh("ls", [d]).out.trim().split("\n").filter(Boolean);

scenario("setup --config: one agent, no remote, no commit", () => {
  const dir = fresh("basic");
  const r = create([dir, "--config", answers(dir, { project: { name: "Acme Notes" }, agents: ["claude"] })]);
  check("exits 0", r.code === 0, r.out);
  const m = manifest(dir);
  check("manifest: project, CI off, one agent, no commands yet, harness version", m.project.slug === "acme-notes" && m.ci === "none" && m.agents.join() === "claude" && Object.keys(m.commands || {}).length === 0 && m.harness?.version === JSON.parse(read(join(REPO, "package.json"))).version, JSON.stringify(m));
  check("the manifest has no stack settings", ["modules", "components", "hosting", "analytics", "envs", "skills"].every((k) => m[k] === undefined), JSON.stringify(m));
  check(".gourd/skills holds exactly the six process skills and the index", ls(join(dir, ".gourd/skills")).join() === ["INDEX.md", ...SKILLS].join(), ls(join(dir, ".gourd/skills")).join());
  check("guides: docs, git, testing, writing", ls(join(dir, ".gourd/guides")).join() === "docs.md,git.md,testing.md,writing.md", ls(join(dir, ".gourd/guides")).join());
  check("no stack folders: no modules, e2e, providers, engineering, marketing or analytics", [".gourd/modules", ".gourd/e2e", ".gourd/providers", "engineering", "marketing", "docs/analytics"].every((p) => !existsSync(join(dir, p))));
  check("docs folders and starting docs", ["docs/plans/README.md", "docs/adr/0001-record-architecture-decisions.md", "docs/adr/0002-engineering-process.md", "docs/architecture/overview.md", "docs/wiki/README.md", "docs/wiki/getting-started.md", "docs/wiki/running-tests.md"].every((p) => existsSync(join(dir, p))));
  const planTpl = read(join(dir, ".gourd/templates/plan.md"));
  check("the plan template has a ## Wiki section and no docs: key", planTpl.includes("## Wiki") && !/^docs:/m.test(planTpl) && !planTpl.includes("Docs affected"), planTpl);
  check("gourd-docs carries the audit procedure, and the guide explains coverage", read(join(dir, ".gourd/skills/gourd-docs/SKILL.md")).includes("gourd docs-audit") && read(join(dir, ".gourd/guides/docs.md")).includes("covers:"));
  check("the wiki front page passes the audit on a new project", gourd(dir, ["docs-audit"]).code === 0);
  const agents = read(join(dir, "AGENTS.md"));
  check("AGENTS.md has the managed block pointing at gourd-task", agents.includes("<!-- gourd:begin -->") && agents.includes(".gourd/skills/gourd-task/SKILL.md"));
  check("CLAUDE.md only points at AGENTS.md", read(join(dir, "CLAUDE.md")).includes("@AGENTS.md"));
  check("Claude skills are links into .gourd/skills", isLink(join(dir, ".claude/skills/gourd-task")) && read(join(dir, ".claude/skills/gourd-task/SKILL.md")).includes("name: gourd-task"));
  const settings = JSON.parse(read(join(dir, ".claude/settings.json")));
  check("Claude settings: guard hook and ask rules for commit and push", JSON.stringify(settings).includes("guard claude") && settings.permissions.ask.includes("Bash(git commit:*)"));
  check("no codex/cursor/copilot wiring", !existsSync(join(dir, ".agents/skills/gourd-task")) && !existsSync(join(dir, ".cursor")) && !existsSync(join(dir, ".github/skills")));
  check("git repo on main, no commits", git(dir, "symbolic-ref", "--short", "HEAD").out.trim() === "main" && git(dir, "rev-parse", "--verify", "-q", "HEAD").code !== 0);
  check("hooks active via core.hooksPath", git(dir, "config", "core.hooksPath").out.trim() === ".gourd/hooks");
  check("no app code generated", !existsSync(join(dir, "package.json")) && !existsSync(join(dir, "src")));

  const hz = join(dir, ".agents/skills/humanizer");
  check("humanizer installed from its repo with the skills CLI into .agents/skills", read(join(hz, "SKILL.md")) === HUMANIZER_SKILL("1.0.0") && read(join(hz, "LICENSE")).includes("MIT License"));
  check("no copy of humanizer in .gourd/skills", !existsSync(join(dir, ".gourd/skills/humanizer")));
  const hl = lock(dir).skills?.humanizer || {};
  check("skills-lock.json pins humanizer to the upstream commit", hl.commit === UPSTREAM_V1 && String(hl.source).includes("humanizer-upstream"), JSON.stringify(hl));
  check("humanizer linked for Claude by the skills CLI", isLink(join(dir, ".claude/skills/humanizer")) && read(join(dir, ".claude/skills/humanizer/SKILL.md")).includes("name: humanizer"));
  check("docs/AGENTS.md tells agents to humanize wiki and architecture pages", read(join(dir, "docs/AGENTS.md")).includes(".agents/skills/humanizer/SKILL.md"));
  check("gourd-docs ends with the humanizer step", read(join(dir, ".gourd/skills/gourd-docs/SKILL.md")).includes("Run the **humanizer** skill"));
  check("the skills mention no stack, E2E or analytics skill", SKILLS.every((s) => !/gourd-(e2e|analytics|release|campaign|module|mobile|web|backend|hosting)/.test(read(join(dir, ".gourd/skills", s, "SKILL.md")))));

  const doc = gourd(dir, ["doctor"]);
  check("doctor reports humanizer as current with upstream", /ok\s+skill humanizer: @ \w{7}, current with/.test(doc.out), doc.out);
  const v = gourd(dir, ["verify"]);
  check("day-1 gourd verify passes", v.code === 0, v.out);
  check("build and tests are skipped until the manifest has commands", v.out.includes("skip  build and tests") && v.out.includes("commands.test"), v.out);
});

scenario("setup --config: all agents, empty remote, commit and push", () => {
  const remote = bare("full-remote");
  const dir = fresh("all-agents");
  const r = create([dir, "--config", answers(dir, { project: { name: "Acme Notes" }, remote, agents: ["claude", "codex", "cursor", "copilot"], commit: true, push: true })]);
  check("exits 0", r.code === 0, r.out);
  check("codex skills linked in .agents/skills", isLink(join(dir, ".agents/skills/gourd-task")));
  check("cursor rule and skills", existsSync(join(dir, ".cursor/rules/gourd.mdc")) && isLink(join(dir, ".cursor/skills/gourd-task")));
  check("copilot instructions and skills", read(join(dir, ".github/copilot-instructions.md")).includes("AGENTS.md") && isLink(join(dir, ".github/skills/gourd-task")));
  check("humanizer visible to all four agents: .agents/skills for Codex, Cursor and Copilot, a link for Claude", existsSync(join(dir, ".agents/skills/humanizer/SKILL.md")) && isLink(join(dir, ".claude/skills/humanizer")) && !existsSync(join(dir, ".cursor/skills/humanizer")) && !existsSync(join(dir, ".github/skills/humanizer")));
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
  git(dir, "switch", "-qc", "docs/extra");
  write(join(dir, "docs/wiki/extra.md"), "# Extra\n\nHow to do the extra thing.\n");
  appendFileSync(join(dir, "docs/wiki/README.md"), "\n- [Extra](extra.md): the extra thing.\n");
  git(dir, "add", "."); const c = git(dir, "commit", "-qm", "docs: add extra page");
  check("commit on a branch with a conventional message passes the hooks", c.code === 0, c.out);
  const bad = git(dir, "commit", "--allow-empty", "-qm", "added stuff");
  check("commit-msg hook rejects a non-conventional message", bad.code !== 0, bad.out);
  const p2 = git(dir, "push", "-q", "-u", "origin", "docs/extra");
  check("pushing a branch runs verify and succeeds", p2.code === 0 && p2.out.includes("verify passed"), p2.out);
});

scenario("wizard piped: four questions", () => {
  const dir = fresh("piped");
  const input = [
    "Pocket Garden", "",       // name, slug default
    "",                        // no remote
    "",                        // CI default: No, since there's no GitHub remote
    "9", "1,2",                // invalid agent number, then claude and codex
    "y",                       // create
    "n",                       // no initial commit
  ].join("\n") + "\n";
  const r = create([dir], { input });
  check("exits 0", r.code === 0, r.out);
  check("re-prompts on an invalid choice", r.out.includes("Use the numbers above"), r.out);
  check("no stack questions are asked", !/What are you building|Hosting target|Set up analytics/.test(r.out), r.out);
  const m = manifest(dir);
  check("CI is a question with a reason, and stays local by default", r.out.includes("Run the checks on GitHub Actions too?") && r.out.includes("If you'll use CI/CD on GitHub") && m.ci === "none" && r.out.includes("CI:        local only"), r.out);
  check("no GitHub workflow without CI, and the docs say the checks are local", !existsSync(join(dir, ".github/workflows")) && read(join(dir, "docs/wiki/running-tests.md")).includes("There is no CI") && read(join(dir, "docs/adr/0002-engineering-process.md")).includes("CI: none"));
  check("the land skill knows how to finish without CI", read(join(dir, ".gourd/skills/gourd-land/SKILL.md")).includes("the project has no CI and the checks are local"));
  check("agents claude and codex", m.agents.join() === "claude,codex");
  check("summary screen shown before generating", r.out.includes("Summary") && r.out.indexOf("Summary") < r.out.indexOf("Generated"));
  check("same result as the equivalent --config run", (() => {
    const d2 = fresh("piped-config");
    create([d2, "--config", answers(d2, { project: { name: "Pocket Garden" }, agents: ["claude", "codex"] })]);
    return JSON.stringify(manifest(d2)) === JSON.stringify(m);
  })());
  check("no commit made when declined", git(dir, "rev-parse", "--verify", "-q", "HEAD").code !== 0);
  check("the project remembers where Bittergourd lives, outside git", read(join(dir, ".gourd/local/bittergourd-home")).trim() === REPO && git(dir, "check-ignore", "-q", ".gourd/local/bittergourd-home").code === 0);
  const up = gourd(dir, ["upgrade"]);
  check("gourd upgrade works with no BITTERGOURD_HOME and nothing on npm", up.code === 0 && up.out.includes("Harness refreshed"), up.out);
  const badHome = gourd(dir, ["upgrade"], { env: { BITTERGOURD_HOME: join(WORK, "nowhere") } });
  check("a wrong BITTERGOURD_HOME is named, not sent to npm", badHome.code === 1 && badHome.out.includes("no bin/create-bittergourd.mjs there"), badHome.out);
  const mf = join(dir, ".gourd/manifest.yaml");
  writeFileSync(mf, read(mf).replace(/^ci: none$/m, "ci: github"));
  gourd(dir, ["upgrade"]);
  check("ci: github plus upgrade adds the workflow", existsSync(join(dir, ".github/workflows/gourd.yml")));
  writeFileSync(mf, read(mf).replace(/^ci: github$/m, "ci: none"));
  gourd(dir, ["upgrade"]);
  check("ci: none plus upgrade removes the workflow again", !existsSync(join(dir, ".github/workflows")));
});

scenario("keyboard prompts: arrows, space and enter in a terminal", () => {
  const r = spawnSync(process.execPath, [join(REPO, "test/keyboard-driver.mjs")], { encoding: "utf8", timeout: 20000 });
  let k = {};
  try { k = JSON.parse(r.stdout); } catch {}
  const detail = `${r.stdout}${r.stderr}`;
  check("down and space add Codex to the default Claude", JSON.stringify(k.agentsAdded) === '["claude","codex"]', detail);
  check("enter with nothing picked asks to press space, then Cursor alone", k.sawEmptyError === true && JSON.stringify(k.cursorOnly) === '["cursor"]', detail);
  check("up arrow moves the CI answer to Yes", k.ci === "github", detail);
  check("single choice moves with the arrows", k.select === "c", detail);
  check("a toggles all, a again clears, space picks one", JSON.stringify(k.agents) === '["claude"]', detail);
  check("rows are cut to the terminal width, so redraws never wrap", k.widest > 0 && k.widest <= 59, detail);
  check("the answer is shown next to the question once confirmed", k.summaryShown === true, detail);
});

scenario("refusals: the wizard stops instead of guessing", () => {
  const ok = { project: { name: "X App" } };
  let d = fresh("not-empty"); write(join(d, "notes.txt"), "hi");
  let r = create([d, "--config", answers(d, ok)]);
  check("non-empty folder is refused", r.code === 1 && r.out.includes("empty folder"), r.out);
  check("and nothing was written", !existsSync(join(d, ".gourd")) && !existsSync(join(d, ".git")));

  d = fresh("ds-store"); write(join(d, ".DS_Store"), "");
  r = create([d, "--config", answers(d, ok)]);
  check(".DS_Store alone doesn't count as content", r.code === 0, r.out);
  r = create([d, "--config", answers(d, ok)]);
  check("a folder with a harness points to gourd upgrade", r.code === 1 && r.out.includes("gourd upgrade"), r.out);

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
  r = create([d, "--config", answers(d, { project: { name: "X" }, ci: "jenkins", agents: ["vim"] })]);
  check("bad answers are all reported together", r.code === 1 && r.out.includes("ci must be one of") && r.out.includes('unknown "vim"'), r.out);

  d = fresh("interactive-bad-remote");
  const remote = bare("non-empty-2", true);
  r = create([d], { input: `Thing\n\n${join(WORK, "nope.git")}\n${remote}\n` });
  check("interactive: unreachable remote asks again, non-empty remote stops", r.code === 1 && r.out.includes("Can't reach") && r.out.includes("already has commits"), r.out);
});

function setCommands(dir, commands) {
  const mf = join(dir, ".gourd/manifest.yaml");
  const m = parseYaml(read(mf));
  m.commands = commands;
  writeFileSync(mf, "# Bittergourd manifest.\n" + stringifyYaml(m));
}

scenario("agent loop: branch, plan, red, green, docs, commit", () => {
  const dir = fresh("loop");
  create([dir, "--config", answers(dir, { project: { name: "Notes" }, agents: ["claude"], commit: true })]);
  const payload = (tool, file) => JSON.stringify({ tool_name: tool, cwd: dir, tool_input: { file_path: file } });

  let g = gourd(dir, ["guard", "claude"], { input: payload("Write", join(dir, "src/x.mjs")) });
  check("Claude guard denies an edit on main", g.out.includes('"permissionDecision":"deny"'), g.out);
  g = gourd(dir, ["guard", "claude"], { input: payload("Write", "/tmp/elsewhere.txt") });
  check("Claude guard ignores files outside the repo", g.code === 0 && !g.out.trim(), g.out);
  g = gourd(dir, ["guard", "claude"], { input: JSON.stringify({ tool_name: "Bash", cwd: dir, tool_input: { command: "ls" } }) });
  check("Claude guard ignores non-edit tools", g.code === 0 && !g.out.trim());

  write(join(dir, "src/draft.mjs"), "x");
  let v = gourd(dir, ["verify"]);
  check("code changes on main fail the plan check", v.code === 1 && failingChecks(v.out).includes("plan"), v.out);
  git(dir, "add", "-A");
  const onMain = git(dir, "commit", "-m", "feat: sneak onto main");
  check("pre-commit blocks a commit on main", onMain.code !== 0 && onMain.out.includes("commits on main are blocked"), onMain.out);
  git(dir, "reset", "-q");
  unlinkSync(join(dir, "src/draft.mjs"));

  git(dir, "switch", "-qc", "feat/notes-api");
  g = gourd(dir, ["guard", "claude"], { input: payload("Edit", join(dir, "src/x.mjs")) });
  check("Claude guard allows edits on a branch", g.code === 0 && !g.out.trim(), g.out);

  // The agent adds the first code, test first, and sets the commands verify runs.
  write(join(dir, "src/notes.mjs"), "export function createNote(title) { throw new Error('not implemented'); }\n");
  write(join(dir, "src/notes.test.mjs"), "import { test } from 'node:test';\nimport assert from 'node:assert';\nimport { createNote } from './notes.mjs';\ntest('creates a note with a title', () => { assert.equal(createNote('Milk').title, 'Milk'); });\n");
  setCommands(dir, { build: "node --check src/notes.mjs", test: "node --test src/*.test.mjs" });
  v = gourd(dir, ["verify"]);
  const red = failingChecks(v.out);
  check("red: test fails, plan missing, docs stale", v.code === 1 && red.includes("test") && red.includes("plan") && red.includes("docs"), v.out);
  check("verify runs the manifest's build and test commands", v.out.includes("pass  build") && v.out.includes("node --test src/*.test.mjs"), v.out);

  const notesPlan = (wiki) => write(join(dir, "docs/plans/notes-api.md"), `---\nstatus: created\nbranch: feat/notes-api\n---\n\n# Notes API\n\n## Acceptance criteria\n\n- [ ] A note can be created with a title.\n\n## Wiki\n\n${wiki.join("\n")}\n`);
  notesPlan(["- update `docs/architecture/overview.md`: how notes are created."]);
  write(join(dir, "src/notes.mjs"), "export function createNote(title) { return { title }; }\n");
  v = gourd(dir, ["verify"]);
  const green = failingChecks(v.out);
  check("green: tests pass, plan found", !green.includes("test") && !green.includes("plan") && !green.includes("build"), v.out);
  check("docs gate still fails until docs change", green.includes("docs"), v.out);

  write(join(dir, "docs/architecture/overview.md"), "# Architecture overview\n\nNotes are created through `createNote` in `src/notes.mjs`.\n");
  v = gourd(dir, ["verify"]);
  check("verify passes once the docs are updated", v.code === 0, v.out);

  appendFileSync(join(dir, "docs/wiki/getting-started.md"), "\nWe used to deploy by hand.\n");
  v = gourd(dir, ["docs-check"]);
  check("history phrasing in the wiki fails docs-check", v.code === 1 && v.out.includes("reads as history"), v.out);
  git(dir, "checkout", "-q", "--", "docs/wiki/getting-started.md");
  write(join(dir, "docs/architecture/flow.md"), "# Flow\n\n```mermaid\nlist --> notes\n```\n");
  notesPlan(["- update `docs/architecture/overview.md`: how notes are created.", "- create `docs/architecture/flow.md`: the flow from lists to notes."]);
  v = gourd(dir, ["docs-check"]);
  check("a Mermaid block without a diagram type fails", v.code === 1 && v.out.includes("mermaid block"), v.out);
  write(join(dir, "docs/architecture/flow.md"), "# Flow\n\n```mermaid\nflowchart LR\n    list --> notes\n```\n");

  v = gourd(dir, ["verify"]);
  check("everything green again", v.code === 0, v.out);
  git(dir, "add", "-A");
  const c = git(dir, "commit", "-qm", "feat(notes): create notes with a title");
  check("the user's commit on the branch passes the hooks", c.code === 0, c.out);
  v = gourd(dir, ["verify"]);
  check("verify still passes after commit (diff vs main)", v.code === 0, v.out);

  // Regression: a modified tracked file is the first line of `git status` (" M path"); it must still count as a code change.
  git(dir, "switch", "-qc", "fix/rename");
  write(join(dir, "src/notes.mjs"), read(join(dir, "src/notes.mjs")) + "// tweak\n");
  write(join(dir, "docs/plans/rename.md"), "---\nstatus: created\nbranch: fix/rename\n---\n\n# Rename\n");
  git(dir, "add", "docs/plans/rename.md"); git(dir, "commit", "-qm", "docs: add plan");
  v = gourd(dir, ["docs-check"], { env: { GOURD_BASE: "HEAD" } });
  check("docs-check sees a modified file even when it's the first git status line", v.code === 1 && v.out.includes("src/notes.mjs"), v.out);
  git(dir, "checkout", "-q", "--", "."); git(dir, "switch", "-q", "feat/notes-api");
  git(dir, "branch", "-q", "-D", "fix/rename");

  // Tests first for every code change.
  git(dir, "switch", "-qc", "fix/title-trim");
  write(join(dir, "docs/plans/title-trim.md"), "---\nstatus: created\nbranch: fix/title-trim\n---\n\n# Trim titles\n\n## Wiki\n\n- none: trims whitespace in titles; no page describes it.\n");
  git(dir, "add", "-A"); git(dir, "commit", "-qm", "docs: plan title trimming");
  const HEADONLY = { GOURD_BASE: "HEAD" };
  write(join(dir, "src/notes.mjs"), read(join(dir, "src/notes.mjs")).replace("return { title }", "return { title: title.trim() }"));
  let t = gourd(dir, ["tests-check"], { env: HEADONLY });
  check("tests gate: a code change with no test change fails", t.code === 1 && t.out.includes("no tests did") && t.out.includes("gourd-tdd"), t.out);
  v = gourd(dir, ["verify"], { env: HEADONLY });
  check("gourd verify fails on it as 'tests'", v.code === 1 && failingChecks(v.out).includes("tests"), v.out);
  write(join(dir, "src/notes.test.mjs"), read(join(dir, "src/notes.test.mjs")) + "test('trims the title', () => { assert.equal(createNote('  Milk ').title, 'Milk'); });\n");
  t = gourd(dir, ["tests-check"], { env: HEADONLY });
  check("tests gate: passes once a test changes with the code", t.code === 0 && t.out.includes("1 test file"), t.out);
  git(dir, "checkout", "-q", "--", "src/notes.test.mjs");
  write(join(dir, "docs/plans/title-trim.md"), "---\nstatus: created\nbranch: fix/title-trim\ntests: not-affected\n---\n\n# Trim titles\n\n## Wiki\n\n- none: trims whitespace in titles; no page describes it.\n");
  t = gourd(dir, ["tests-check"], { env: HEADONLY });
  check("tests gate: 'tests: not-affected' without a reason still fails", t.code === 1 && t.out.includes("tests_reason"), t.out);
  write(join(dir, "docs/plans/title-trim.md"), "---\nstatus: created\nbranch: fix/title-trim\ntests: not-affected\ntests_reason: Only renames an internal variable; behaviour is unchanged.\n---\n\n# Trim titles\n\n## Wiki\n\n- none: trims whitespace in titles; no page describes it.\n");
  git(dir, "add", "docs/plans/title-trim.md"); git(dir, "commit", "-qm", "docs: mark tests not affected");
  t = gourd(dir, ["tests-check"], { env: HEADONLY });
  check("tests gate: an explained exemption passes and is shown", t.code === 0 && t.out.includes("renames an internal variable"), t.out);
  git(dir, "stash", "-q"); git(dir, "checkout", "-q", "--detach"); git(dir, "stash", "pop", "-q");
  t = gourd(dir, ["tests-check"], { env: { ...HEADONLY, CI: "true" } });
  check("CI (detached): without the branch name the plan's exemption can't be found", t.code === 1, t.out);
  t = gourd(dir, ["tests-check"], { env: { ...HEADONLY, CI: "true", GOURD_BRANCH: "fix/title-trim" } });
  check("CI (detached): GOURD_BRANCH finds the plan and honours the exemption", t.code === 0, t.out);
  t = gourd(dir, ["docs-check"], { env: { ...HEADONLY, CI: "true", GITHUB_HEAD_REF: "fix/title-trim" } });
  check("CI (detached): GITHUB_HEAD_REF also works, for the plan's ## Wiki section too", t.code === 0, t.out);
  git(dir, "checkout", "-q", "--", "."); git(dir, "switch", "-q", "feat/notes-api");

  // Docs and plan changes alone are not code.
  git(dir, "switch", "-qc", "docs/wiki-only", "main");
  appendFileSync(join(dir, "docs/wiki/running-tests.md"), "\nRun `node --test src/*.test.mjs` for the unit tests alone.\n");
  v = gourd(dir, ["verify"]);
  check("a docs-only branch needs no plan or tests", v.code === 0, v.out);
  git(dir, "checkout", "-q", "--", "."); git(dir, "switch", "-q", "feat/notes-api");

  // "none: <why>" for a change no page describes.
  git(dir, "switch", "-qc", "refactor/rename");
  write(join(dir, "src/notes.mjs"), read(join(dir, "src/notes.mjs")).replace("createNote(title)", "createNote(title /* trimmed */)"));
  v = gourd(dir, ["verify"]);
  check("a code-only change without a plan fails", v.code === 1 && failingChecks(v.out).includes("plan"), v.out);
  write(join(dir, "docs/plans/rename.md"), "---\nstatus: created\nbranch: refactor/rename\ntests: not-affected\ntests_reason: Adds a comment only.\n---\n\n# Rename\n\nInternal comment only; no behaviour changes.\n\n## Wiki\n\n- none: an internal comment; no page describes it.\n");
  v = gourd(dir, ["verify"], { env: { GOURD_BASE: "HEAD" } });   // stacked on feat/notes-api: compare with the branch it grew from
  check('a plan with "none: <why>" lets a docs-free change pass', v.code === 0, v.out);
});

scenario("plan status: lifecycle, criteria, land and lock", () => {
  const dir = fresh("plan-status");
  create([dir, "--config", answers(dir, { project: { name: "Lists" }, agents: ["claude"], commit: true })]);
  const tpl = read(join(dir, ".gourd/templates/plan.md"));
  check("the plan template starts as created", /^---\n(?:.*\n)*?status: created\n(?:.*\n)*?---\n/.test(tpl), tpl);

  git(dir, "switch", "-qc", "feat/share");
  write(join(dir, "src/share.mjs"), "export const shareLink = (id) => `/l/${id}`;\n");
  write(join(dir, "src/share.test.mjs"), "import { test } from 'node:test';\nimport assert from 'node:assert';\nimport { shareLink } from './share.mjs';\ntest('shares by link', () => assert.equal(shareLink(7), '/l/7'));\n");
  setCommands(dir, { build: "node --check src/share.mjs", test: "node --test src/*.test.mjs" });
  appendFileSync(join(dir, "docs/architecture/overview.md"), "\nLists are shared by link through `shareLink`.\n");
  const UNTICKED = "- [ ] A list can be shared by link.\n";
  const TICKED = "- [x] A list can be shared by link.\n";
  const plan = (fm, criteria = UNTICKED, name = "share", branch = "feat/share") =>
    write(join(dir, `docs/plans/${name}.md`), `---\nbranch: ${branch}\n${fm}---\n\n# Share\n\n## Acceptance criteria\n\n${criteria}\n## Test list\n\n- [ ] A box outside the criteria doesn't count.\n\n## Wiki\n\n- update \`docs/architecture/overview.md\`: sharing by link.\n`);
  const planFails = (r, text) => r.code === 1 && failingChecks(r.out).includes("plan") && r.out.includes(text);

  plan("");
  let v = gourd(dir, ["verify"]);
  check("a plan without a status fails", planFails(v, "no status"), v.out);
  plan("status: done\n");
  v = gourd(dir, ["verify"]);
  check("an unknown status fails", planFails(v, 'unknown status "done"'), v.out);
  plan("status: created\n");
  v = gourd(dir, ["verify"]);
  check("a created plan passes plain verify (work in progress pushes)", v.code === 0, v.out);
  v = gourd(dir, ["plan-check", "--land"]);
  check("--land fails while the plan is still created", v.code === 1 && v.out.includes("still created"), v.out);
  v = gourd(dir, ["verify", "--land"]);
  check("verify --land fails on it as 'plan'", planFails(v, "still created"), v.out);

  plan("status: implemented\n");
  v = gourd(dir, ["verify"]);
  check("implemented with an unticked criterion fails", planFails(v, "1 acceptance criterion unticked"), v.out);
  plan("status: implemented\n", "Sharing works.\n");
  v = gourd(dir, ["verify"]);
  check("implemented with no acceptance criteria boxes fails", planFails(v, "no acceptance criteria"), v.out);
  plan("status: implemented\n", TICKED);
  v = gourd(dir, ["verify", "--land"]);
  check("implemented with every criterion ticked lands (boxes outside the section ignored)", v.code === 0, v.out);

  plan("status: superseded\n");
  v = gourd(dir, ["plan-check"]);
  check("superseded without superseded_by fails", v.code === 1 && v.out.includes("superseded_by"), v.out);
  plan("status: superseded\nsuperseded_by: share-v9\n");
  v = gourd(dir, ["plan-check"]);
  check("superseded_by naming a missing plan fails", v.code === 1 && v.out.includes("share-v9") && v.out.includes("doesn't exist"), v.out);
  plan("status: created\n", UNTICKED, "share-v2", "feat/share-v2");
  plan("status: superseded\nsuperseded_by: share-v2\n");
  v = gourd(dir, ["plan-check"]);
  check("code changes on a superseded plan fail", v.code === 1 && v.out.includes("needs a live plan") && !v.out.includes("superseded_by"), v.out);
  unlinkSync(join(dir, "docs/plans/share-v2.md"));
  plan("status: rejected\n");
  v = gourd(dir, ["plan-check"]);
  check("rejected without rejected_reason fails", v.code === 1 && v.out.includes("rejected_reason"), v.out);
  plan("status: rejected\nrejected_reason: Links leak private lists.\n");
  v = gourd(dir, ["plan-check"]);
  check("code changes on a rejected plan fail", v.code === 1 && v.out.includes("needs a live plan"), v.out);

  plan("status: implemented\n", TICKED);
  git(dir, "add", "-A");
  const c = git(dir, "commit", "-qm", "feat(lists): share a list by link");
  check("the implemented plan commits", c.code === 0, c.out);

  // A rejected plan with no code can still land, to record the decision.
  git(dir, "switch", "-qc", "docs/reject-export", "main");
  plan("status: rejected\nrejected_reason: Export moves to the reporting service.\n", UNTICKED, "reject-export", "docs/reject-export");
  v = gourd(dir, ["verify", "--land"]);
  check("a docs-only branch can land a rejected plan", v.code === 0, v.out);
  git(dir, "switch", "-q", "feat/share");
  sh("rm", ["-f", join(dir, "docs/plans/reject-export.md")]);

  // Landed: the plan is resolved on main and locked from here on.
  git(dir, "switch", "-q", "main"); git(dir, "merge", "-q", "--ff-only", "feat/share");
  git(dir, "switch", "-qc", "fix/share-wording");
  const payload = (file) => JSON.stringify({ tool_name: "Edit", cwd: dir, tool_input: { file_path: file } });
  let g = gourd(dir, ["guard", "claude"], { input: payload(join(dir, "docs/plans/share.md")) });
  check("the guard denies edits to an implemented plan", g.out.includes('"permissionDecision":"deny"') && g.out.includes("implemented"), g.out);
  g = gourd(dir, ["guard", "claude"], { input: payload("docs/plans/share.md") });
  check("the guard resolves a relative plan path too", g.out.includes('"permissionDecision":"deny"'), g.out);
  g = gourd(dir, ["guard", "claude"], { input: payload(join(dir, "docs/plans/share-wording.md")) });
  check("the guard allows writing a new plan", g.code === 0 && !g.out.trim(), g.out);
  write(join(dir, "docs/plans/share.md"), read(join(dir, "docs/plans/share.md")).replace("# Share", "# Share lists"));
  v = gourd(dir, ["verify"]);
  check("verify fails when a plan resolved on main is changed", planFails(v, "locked"), v.out);
  git(dir, "checkout", "-q", "--", "docs/plans/share.md");

  // Every plan needs a status, including plans the branch never touched.
  git(dir, "switch", "-qc", "docs/old-plans", "main");
  write(join(dir, "docs/plans/old-idea.md"), "---\nbranch: feat/old-idea\n---\n\n# Old idea\n");
  write(join(dir, "docs/plans/odd-status.md"), "---\nstatus: done\n---\n\n# Odd status\n");
  write(join(dir, "docs/plans/legacy.md"), "---\nstatus: implemented\n---\n\n# Legacy work, written before criteria boxes\n");
  git(dir, "add", "-A"); git(dir, "commit", "-qm", "docs: add old plans");
  git(dir, "switch", "-q", "main"); git(dir, "merge", "-q", "--ff-only", "docs/old-plans");
  git(dir, "switch", "-qc", "chore/tidy");
  v = gourd(dir, ["plan-check"]);
  check("a plan the branch never touched still needs a status", v.code === 1 && v.out.includes("docs/plans/old-idea.md has no status"), v.out);
  check("an unknown status on an untouched plan fails too", v.out.includes('docs/plans/odd-status.md has unknown status "done"'), v.out);
  check("an untouched resolved plan isn't rechecked against the new format", !v.out.includes("legacy.md"), v.out);
  v = gourd(dir, ["verify"]);
  check("verify fails on it as 'plan'", planFails(v, "old-idea.md has no status"), v.out);
  write(join(dir, "docs/plans/old-idea.md"), "---\nstatus: created\nbranch: feat/old-idea\n---\n\n# Old idea\n");
  write(join(dir, "docs/plans/odd-status.md"), "---\nstatus: rejected\nrejected_reason: Folded into the share work.\n---\n\n# Odd status\n");
  v = gourd(dir, ["plan-check"]);
  check("giving them a status clears the check", v.code === 0, v.out);
});

scenario("wiki atlas: plan section, coverage and audit", () => {
  // A project with no commits has nothing to compare pages against; nothing crashes.
  const empty = fresh("atlas-empty");
  create([empty, "--config", answers(empty, { project: { name: "Empty" }, agents: ["claude"] })]);
  let v = gourd(empty, ["docs-check"]);
  check("docs-check runs on a project with no commits", v.code === 0, v.out);

  const dir = fresh("atlas");
  create([dir, "--config", answers(dir, { project: { name: "Weather" }, agents: ["claude"], commit: true })]);
  check("new projects get a wiki front page linking the starting pages", ["getting-started.md", "running-tests.md"].every((p) => read(join(dir, "docs/wiki/README.md")).includes(p)));
  const planFile = (slug, body) => write(join(dir, `docs/plans/${slug}.md`), body);
  const wikiPlan = (slug, branch, lines, status = "created") => planFile(slug,
    `---\nstatus: ${status}\nbranch: ${branch}\n---\n\n# ${slug}\n\n## Acceptance criteria\n\n- [${status === "implemented" ? "x" : " "}] It works.\n\n## Wiki\n\n${lines.join("\n")}\n`);
  const commitAll = (msg) => { git(dir, "add", "-A"); git(dir, "commit", "-q", "--no-verify", "-m", msg); };
  const drop = (branch) => { git(dir, "reset", "-q", "--hard"); git(dir, "clean", "-qfd"); git(dir, "switch", "-q", "main"); git(dir, "branch", "-q", "-D", branch); };
  const docsFail = (r, text) => r.code === 1 && r.out.includes(text);
  const WEATHER = "---\ncovers:\n  - src/weather/**\n---\n\n# Weather\n\nThe app asks the forecast service for a city's temperature.\n";

  git(dir, "switch", "-qc", "feat/weather");
  write(join(dir, "src/weather/fetch.mjs"), "export const forecast = (city) => ({ city, temp: 20 });\n");
  write(join(dir, "src/weather/fetch.test.mjs"), "import { test } from 'node:test';\nimport assert from 'node:assert';\nimport { forecast } from './fetch.mjs';\ntest('forecast', () => assert.equal(forecast('Oslo').temp, 20));\n");
  setCommands(dir, { build: "node --check src/weather/fetch.mjs", test: "node --test src/weather/*.test.mjs" });
  write(join(dir, "docs/wiki/weather.md"), WEATHER);
  appendFileSync(join(dir, "docs/wiki/README.md"), "\n## Features\n\n- [Weather](weather.md): how the forecast is fetched.\n");

  planFile("weather", "---\nstatus: created\nbranch: feat/weather\n---\n\n# Weather\n\n## Acceptance criteria\n\n- [ ] It works.\n");
  v = gourd(dir, ["docs-check"]);
  check("a code change whose plan has no ## Wiki section fails", docsFail(v, 'has no "## Wiki" section'), v.out);
  wikiPlan("weather", "feat/weather", ["- none:"]);
  v = gourd(dir, ["docs-check"]);
  check('"none" without a reason fails', docsFail(v, '"none" needs a reason'), v.out);
  wikiPlan("weather", "feat/weather", ["- none: nothing to say.", "- update `docs/wiki/README.md`: links the page."]);
  v = gourd(dir, ["docs-check"]);
  check('"none" next to other entries fails', docsFail(v, '"none" must be the only entry'), v.out);
  const GOOD = ["- create `docs/wiki/weather.md`: how the forecast is fetched.", "- update `docs/wiki/README.md`: links the page."];
  wikiPlan("weather", "feat/weather", [...GOOD, "- update `docs/wiki/running-tests.md`: nothing really."]);
  v = gourd(dir, ["docs-check"]);
  check("an update entry for a page the branch doesn't change fails", docsFail(v, "lists update `docs/wiki/running-tests.md` but the branch doesn't change it"), v.out);
  wikiPlan("weather", "feat/weather", ["- create `docs/wiki/README.md`: wrong verb.", "- create `docs/wiki/weather.md`: ok."]);
  v = gourd(dir, ["docs-check"]);
  check("a create entry for a page that already existed fails", docsFail(v, "lists create `docs/wiki/README.md` but the branch doesn't add it"), v.out);
  wikiPlan("weather", "feat/weather", [...GOOD, "- update `src/weather/fetch.mjs`: not a page."]);
  v = gourd(dir, ["docs-check"]);
  check("an entry outside docs/wiki and docs/architecture fails", docsFail(v, "only pages under docs/wiki and docs/architecture belong here"), v.out);
  wikiPlan("weather", "feat/weather", ["- create `docs/wiki/`: new pages.", "- update `docs/wiki/README.md`: links the page."]);
  v = gourd(dir, ["docs-check"]);
  check("a create folder entry fails when pages under it were changed, not added", docsFail(v, "lists create `docs/wiki/` but the branch doesn't add the pages under it"), v.out);
  wikiPlan("weather", "feat/weather", ["- update `docs/wiki/`: everything."]);
  v = gourd(dir, ["docs-check"]);
  check("update can't name a folder", docsFail(v, "update `docs/wiki/`: name a page, not a folder"), v.out);
  wikiPlan("weather", "feat/weather", GOOD);
  v = gourd(dir, ["verify"]);
  check("entries that match the branch pass", v.code === 0, v.out);

  appendFileSync(join(dir, "docs/wiki/getting-started.md"), "\nThe forecast needs no API key.\n");
  v = gourd(dir, ["docs-check"]);
  check("a page the branch changes but the section doesn't list fails", docsFail(v, `docs/wiki/getting-started.md changed on this branch but isn't in the plan's "## Wiki" section`), v.out);
  git(dir, "checkout", "-q", "--", "docs/wiki/getting-started.md");

  // Links and the index.
  write(join(dir, "docs/wiki/caching.md"), "# Caching\n\nSee [weather](weather.md#cache), [the site](https://example.com) and `[x](nowhere.md)`.\n\n```md\n[y](fenced.md)\n```\n");
  wikiPlan("weather", "feat/weather", [...GOOD, "- create `docs/wiki/caching.md`: caching."]);
  v = gourd(dir, ["docs-check"]);
  check("a new wiki page the index can't reach fails", docsFail(v, "docs/wiki/caching.md isn't reachable from docs/wiki/README.md"), v.out);
  check("anchors, URLs, code spans and fences aren't treated as broken links", !v.out.includes("points at nothing"), v.out);
  write(join(dir, "docs/wiki/weather.md"), WEATHER + "\nCaching has [its own page](caching.md).\n");
  v = gourd(dir, ["docs-check"]);
  check("a page reached through another page counts as reachable", v.code === 0, v.out);
  appendFileSync(join(dir, "docs/wiki/caching.md"), "\nBroken: [gone](gone.md).\n");
  v = gourd(dir, ["docs-check"]);
  check("a broken relative link on a touched page fails", docsFail(v, "link to docs/wiki/gone.md points at nothing"), v.out);
  unlinkSync(join(dir, "docs/wiki/caching.md"));
  write(join(dir, "docs/wiki/weather.md"), WEATHER);

  // The checks still hold once the plan is implemented, which is when CI and the pre-push hook run.
  wikiPlan("weather", "feat/weather", GOOD, "implemented");
  v = gourd(dir, ["verify", "--land"]);
  check("an implemented plan whose section matches lands", v.code === 0, v.out);
  appendFileSync(join(dir, "docs/wiki/getting-started.md"), "\nAn unlisted edit.\n");
  v = gourd(dir, ["verify", "--land"]);
  check("the section is still checked once the plan is implemented", v.code === 1 && failingChecks(v.out).includes("docs"), v.out);
  git(dir, "checkout", "-q", "--", "docs/wiki/getting-started.md");
  commitAll("feat(weather): fetch the forecast");
  git(dir, "switch", "-q", "main");
  git(dir, "merge", "-q", "--no-ff", "--no-verify", "-m", "Merge feat/weather", "feat/weather");

  // An ADR alone no longer keeps the docs current.
  git(dir, "switch", "-qc", "feat/units");
  write(join(dir, "src/units.mjs"), "export const c2f = (c) => c * 9 / 5 + 32;\n");
  write(join(dir, "src/units.test.mjs"), "import { test } from 'node:test';\nimport assert from 'node:assert';\nimport { c2f } from './units.mjs';\ntest('c2f', () => assert.equal(c2f(100), 212));\n");
  write(join(dir, "docs/adr/0003-fahrenheit.md"), "---\nstatus: accepted\n---\n\n# 0003. Show Fahrenheit\n");
  planFile("units", "---\nstatus: created\nbranch: feat/units\n---\n\n# Units\n\n## Acceptance criteria\n\n- [ ] Converts.\n");
  v = gourd(dir, ["docs-check"]);
  check("an ADR alone doesn't satisfy the docs check", docsFail(v, 'has no "## Wiki" section'), v.out);
  wikiPlan("units", "feat/units", ["- none: a conversion helper no page describes."]);
  v = gourd(dir, ["docs-check"]);
  check('"none" with a reason passes when no covered page is hit, and uncovered code is noted', v.code === 0 && v.out.includes("no page covers (e.g. src/units.mjs)"), v.out);
  drop("feat/units");

  // An old-format plan for live work.
  git(dir, "switch", "-qc", "feat/old");
  write(join(dir, "src/units.mjs"), "export const k = 1;\n");
  write(join(dir, "src/units.test.mjs"), "export {};\n");
  planFile("old", "---\nstatus: created\nbranch: feat/old\ndocs: affected\n---\n\n# Old\n\n## Docs affected\n\n- `docs/wiki/weather.md`: something.\n");
  v = gourd(dir, ["docs-check"]);
  check("a live plan in the old format is told to add ## Wiki, and the docs: key is ignored", docsFail(v, 'docs/plans/old.md has no "## Wiki" section') && !v.out.includes("docs:"), v.out);
  drop("feat/old");

  // Coverage: the tripwire for pages nobody remembered.
  git(dir, "switch", "-qc", "fix/timeout");
  write(join(dir, "src/weather/fetch.mjs"), "export const forecast = (city) => ({ city, temp: 21 });\n");
  write(join(dir, "src/weather/fetch.test.mjs"), read(join(dir, "src/weather/fetch.test.mjs")).replace("20", "21"));
  wikiPlan("timeout", "fix/timeout", ["- none: a timeout tweak."]);
  v = gourd(dir, ["docs-check"]);
  check('a covered page trips when its code changes, even with "none"', docsFail(v, "docs/wiki/weather.md covers src/weather/fetch.mjs, which changed"), v.out);
  wikiPlan("timeout", "fix/timeout", ["- keep `docs/wiki/weather.md`"]);
  v = gourd(dir, ["docs-check"]);
  check('"keep" without a reason fails', docsFail(v, '"keep" needs a reason'), v.out);
  const KEEP = ["- keep `docs/wiki/weather.md`: the temperature changed; the fetch flow the page describes didn't."];
  wikiPlan("timeout", "fix/timeout", KEEP);
  v = gourd(dir, ["verify"]);
  check('"keep" with a reason clears the tripwire', v.code === 0, v.out);
  appendFileSync(join(dir, "docs/wiki/weather.md"), "\nThe forecast is in Celsius.\n");
  v = gourd(dir, ["docs-check"]);
  check('a page listed "keep" that the branch changes fails', docsFail(v, "docs/wiki/weather.md changed on this branch but isn't in the plan"), v.out);
  wikiPlan("timeout", "fix/timeout", ["- update `docs/wiki/weather.md`: says the unit."]);
  v = gourd(dir, ["docs-check"]);
  check("updating the covered page clears the tripwire", v.code === 0, v.out);
  git(dir, "checkout", "-q", "--", "docs/wiki/weather.md");
  wikiPlan("timeout", "fix/timeout", KEEP);
  commitAll("fix(weather): temperature");
  const mainSha = git(dir, "rev-parse", "main").out.trim();
  git(dir, "checkout", "-q", "--detach");
  const CI_ENV = { CI: "true", GOURD_BASE: mainSha, GITHUB_HEAD_REF: "fix/timeout" };
  v = gourd(dir, ["docs-check"], { env: CI_ENV });
  check("CI (detached): the plan is found and the keep is honoured", v.code === 0 && v.out.includes("kept"), v.out);
  wikiPlan("timeout", "fix/timeout", ["- none: a timeout tweak."]);
  v = gourd(dir, ["docs-check"], { env: CI_ENV });
  check("CI (detached): the tripwire fires there too", docsFail(v, "docs/wiki/weather.md covers src/weather/fetch.mjs"), v.out);
  git(dir, "checkout", "-q", "--", "."); git(dir, "switch", "-q", "fix/timeout");
  drop("fix/timeout");

  git(dir, "switch", "-qc", "test/only");
  appendFileSync(join(dir, "src/weather/fetch.test.mjs"), "// more cases later\n");
  v = gourd(dir, ["docs-check"]);
  check("a test-only change needs no plan section and trips no page", v.code === 0, v.out);
  drop("test/only");

  // A rename trips the page through the old paths, and its pattern goes dead.
  git(dir, "switch", "-qc", "refactor/forecast");
  git(dir, "mv", "src/weather", "src/forecast");
  wikiPlan("forecast", "refactor/forecast", ["- none: moves files."]);
  v = gourd(dir, ["docs-check"]);
  check("moving covered code trips the page that covered it", docsFail(v, "docs/wiki/weather.md covers src/weather/fetch.mjs"), v.out);
  check("and its covers pattern, now matching nothing, fails", v.out.includes('docs/wiki/weather.md: covers pattern "src/weather/**" matches no file'), v.out);
  write(join(dir, "docs/wiki/weather.md"), WEATHER.replace("src/weather/**", "src/forecast/**"));
  wikiPlan("forecast", "refactor/forecast", ["- update `docs/wiki/weather.md`: covers the new folder."]);
  v = gourd(dir, ["docs-check"]);
  check("updating covers and the page clears both", v.code === 0, v.out);
  drop("refactor/forecast");

  // Dead coverage fails on any page, touched or not; ignored files don't count.
  write(join(dir, "docs/wiki/dead.md"), "---\ncovers:\n  - src/nothing/**\n---\n\n# Dead\n");
  commitAll("docs: a page with dead coverage");
  git(dir, "switch", "-qc", "docs/typo");
  appendFileSync(join(dir, "docs/wiki/getting-started.md"), "\nOne more line.\n");
  v = gourd(dir, ["docs-check"]);
  check("a dead covers pattern on an untouched page fails any branch", docsFail(v, 'docs/wiki/dead.md: covers pattern "src/nothing/**" matches no file'), v.out);
  let a = gourd(dir, ["docs-audit"]);
  check("docs-audit reports dead coverage and exits 1", a.code === 1 && a.out.includes('covers pattern "src/nothing/**"'), a.out);
  drop("docs/typo");
  git(dir, "reset", "-q", "--hard", "HEAD~1");

  git(dir, "switch", "-qc", "docs/build");
  appendFileSync(join(dir, ".gitignore"), "build/\n");
  write(join(dir, "build/out.js"), "x\n");
  write(join(dir, "docs/wiki/weather.md"), WEATHER.replace("  - src/weather/**\n", "  - src/weather/**\n  - build/**\n"));
  v = gourd(dir, ["docs-check"]);
  check("a covers pattern that matches only ignored files counts as dead", docsFail(v, 'covers pattern "build/**" matches no file'), v.out);
  write(join(dir, "docs/wiki/weather.md"), WEATHER.replace("covers:\n  - src/weather/**\n", "covers:\n  where: src\n"));
  v = gourd(dir, ["docs-check"]);
  check("covers that isn't a list of paths fails", docsFail(v, "docs/wiki/weather.md: covers must be a list of paths"), v.out);
  drop("docs/build");

  // Review fixes.
  git(dir, "switch", "-qc", "fix/review");
  write(join(dir, "src/weather/units.mjs"), "export const unit = 'C';\n");
  write(join(dir, "src/weather/fetch.mjs"), "export const forecast = (city) => ({ city, temp: 22 });\n");
  write(join(dir, "src/weather/fetch.test.mjs"), read(join(dir, "src/weather/fetch.test.mjs")).replace("20", "22"));
  wikiPlan("review", "fix/review", ["- keep `docs/wiki/weather.md`: the fetch flow the page describes is unchanged."]);
  v = gourd(dir, ["docs-check"]);
  check("one keep clears a page however many of its files changed", v.code === 0, v.out);
  write(join(dir, "docs/plans/review.md"), read(join(dir, "docs/plans/review.md")).replace(/\n/g, "\r\n"));
  v = gourd(dir, ["docs-check"]);
  check("a plan with Windows line endings is read the same", v.code === 0, v.out);
  wikiPlan("review", "fix/review", ["- keep `docs/wiki/weather.md`: unchanged.", "- keep `docs/wiki/nowhere.md`: unchanged."]);
  v = gourd(dir, ["docs-check"]);
  check("keep on a page that doesn't exist fails", docsFail(v, "keep `docs/wiki/nowhere.md`: there is no such page"), v.out);
  write(join(dir, "docs/wiki/billing/plans.md"), "# Plans\n\nHow billing plans work.\n");
  appendFileSync(join(dir, "docs/wiki/README.md"), "\n- [Billing plans](billing/plans.md)\n");
  wikiPlan("review", "fix/review", ["- keep `docs/wiki/weather.md`: unchanged.", "- update `docs/wiki/README.md`: billing.", "- create `docs/wiki/billing`: billing pages."]);
  v = gourd(dir, ["docs-check"]);
  check("a folder named without its slash gets a hint", docsFail(v, "`docs/wiki/billing` is a folder: write it as `docs/wiki/billing/`"), v.out);
  rmSync(join(dir, "docs/wiki/billing"), { recursive: true }); git(dir, "checkout", "-q", "--", "docs/wiki/README.md");

  // Accented file names: git quotes them unless asked not to.
  write(join(dir, "src/café.mjs"), "export const c = 1;\n");
  write(join(dir, "docs/wiki/café.md"), "---\ncovers:\n  - src/café.mjs\n---\n\n# Café\n\nThe café helper.\n");
  appendFileSync(join(dir, "docs/wiki/README.md"), "\n- [Café](café.md)\n");
  wikiPlan("review", "fix/review", ["- keep `docs/wiki/weather.md`: unchanged.", "- update `docs/wiki/README.md`: café."]);
  v = gourd(dir, ["docs-check"]);
  check("accented paths are read correctly: the new page must be listed and its covers match", docsFail(v, "docs/wiki/café.md changed on this branch") && !v.out.includes("matches no file") && !v.out.includes("\\303"), v.out);
  rmSync(join(dir, "src/café.mjs")); rmSync(join(dir, "docs/wiki/café.md")); git(dir, "checkout", "-q", "--", "docs/wiki/README.md");

  // Links: odd but valid forms, and a stray % doesn't crash anything.
  write(join(dir, "docs/wiki/odd page.md"), "# Odd\n");
  write(join(dir, "docs/wiki/a_(b).md"), "# Parens\n");
  write(join(dir, "docs/wiki/ref.md"), "# Ref\n");
  write(join(dir, "docs/wiki/links.md"), "# Links\n\n[odd](<odd page.md>), [parens](a_(b).md), [pct](100%.md) and [ref][r].\n\n[r]: ref.md\n");
  appendFileSync(join(dir, "docs/wiki/README.md"), "\n- [Links](links.md)\n");
  v = gourd(dir, ["docs-check"]);
  check("angle-bracket, parenthesised and reference links resolve; a stray % is a broken link, not a crash", !v.out.includes("odd page.md isn't reachable") && !v.out.includes("a_(b).md isn't reachable") && !v.out.includes("ref.md isn't reachable") && v.out.includes("link to docs/wiki/100%.md points at nothing") && !v.out.includes("URIError"), v.out);
  for (const f of ["odd page.md", "a_(b).md", "ref.md", "links.md"]) rmSync(join(dir, "docs/wiki", f));
  git(dir, "checkout", "-q", "--", "docs/wiki/README.md");

  // Removing a page catches the links to it on pages the branch didn't touch.
  git(dir, "rm", "-q", "docs/wiki/running-tests.md");
  wikiPlan("review", "fix/review", ["- keep `docs/wiki/weather.md`: unchanged.", "- remove `docs/wiki/running-tests.md`: gone."]);
  v = gourd(dir, ["docs-check"]);
  check("removing a page fails while other pages still link to it", docsFail(v, "docs/wiki/README.md") && v.out.includes("link to docs/wiki/running-tests.md points at nothing"), v.out);
  git(dir, "reset", "-q", "--", "docs/wiki/running-tests.md"); git(dir, "checkout", "-q", "--", "docs/wiki/running-tests.md");

  // Once the plan is implemented the agent can't edit it, so the message says who can.
  wikiPlan("review", "fix/review", ["- none: nothing."], "implemented");
  v = gourd(dir, ["docs-check"]);
  check("an implemented plan's fix is handed to the person", docsFail(v, "docs/plans/review.md is implemented, so agents can't edit it"), v.out);
  drop("fix/review");

  // The audit, over the whole wiki.
  a = gourd(dir, ["docs-audit"]);
  check("docs-audit passes on a consistent wiki", a.code === 0, a.out);
  write(join(dir, "docs/wiki/orphan.md"), "# Orphan\n\nNothing links here. [x](missing.md)\n");
  a = gourd(dir, ["docs-audit"]);
  check("docs-audit fails on an orphan page and a broken link", a.code === 1 && a.out.includes("docs/wiki/orphan.md isn't reachable from docs/wiki/README.md") && a.out.includes("link to docs/wiki/missing.md points at nothing"), a.out);
  unlinkSync(join(dir, "docs/wiki/orphan.md"));
  write(join(dir, "tools/gen.mjs"), "export {};\n");
  a = gourd(dir, ["docs-audit"]);
  check("uncovered code is listed but doesn't fail the audit", a.code === 0 && a.out.includes("uncovered: tools/ (1 file)"), a.out);
  unlinkSync(join(dir, "tools/gen.mjs"));
});

scenario("re-run: upgrade, drift repair, user content preserved", () => {
  const dir = fresh("rerun");
  create([dir, "--config", answers(dir, { project: { name: "Acme Notes" }, agents: ["claude"] })]);
  write(join(dir, "AGENTS.md"), read(join(dir, "AGENTS.md")) + "\n## Team notes\n\nOur own rule: keep PRs small.\n");
  write(join(dir, ".claude/skills/release-checklist/SKILL.md"), "---\nname: release-checklist\ndescription: \"Use before tagging a release.\"\n---\n\n# Release checklist\n");
  write(join(dir, "docs/wiki/getting-started.md"), "# Getting started\n\nOur own words.\n");
  write(join(dir, ".gourd/guides/git.md"), "tampered");
  setCommands(dir, { test: "node --version" });

  let r = create(["upgrade"], { cwd: dir });
  check("upgrade exits 0", r.code === 0, r.out);
  const agents = read(join(dir, "AGENTS.md"));
  check("AGENTS.md keeps the user's section and the managed block", agents.includes("Our own rule: keep PRs small.") && agents.includes("gourd-task/SKILL.md") && agents.split("<!-- gourd:begin -->").length === 2);
  check("managed guide restored", read(join(dir, ".gourd/guides/git.md")).includes("# Git"));
  check("user wiki page untouched", read(join(dir, "docs/wiki/getting-started.md")).includes("Our own words."));
  check("the test command the project set is kept", manifest(dir).commands?.test === "node --version", JSON.stringify(manifest(dir).commands));
  check("a skill of the user's own in .claude/skills is left alone", read(join(dir, ".claude/skills/release-checklist/SKILL.md")).includes("# Release checklist") && !isLink(join(dir, ".claude/skills/release-checklist")));
  check("gourd doesn't list or check the user's own skills", !read(join(dir, ".gourd/skills/INDEX.md")).includes("release-checklist") && gourd(dir, ["sync", "--check"]).code === 0);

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
  create([dir, "--config", answers(dir, { project: { name: "Upgrade Me" }, ci: "github", agents: ["claude", "codex"] })]);
  check("starts with the GitHub workflow and Codex links", existsSync(join(dir, ".github/workflows/gourd.yml")) && isLink(join(dir, ".agents/skills/gourd-task")));

  // A project set up before the CI question existed has no ci line. Upgrade
  // must keep its workflow, not read the gap as "no CI".
  const mf = join(dir, ".gourd/manifest.yaml");
  writeFileSync(mf, read(mf).replace(/^ci: github\n/m, ""));
  let r = gourd(dir, ["upgrade"]);
  check("a manifest from before the CI question keeps its workflow on upgrade", r.code === 0 && existsSync(join(dir, ".github/workflows/gourd.yml")) && manifest(dir).ci === "github", r.out);
  check("and says it filled the setting in from the project", r.out.includes("Filled in from the project") && r.out.includes("your GitHub workflow is kept"), r.out);
  check("no terminal: every answer kept, and it says nothing changed", r.out.includes("None. The harness files are refreshed"), r.out);

  // The wizard again: turn CI off, swap Codex for Cursor, then decline.
  const answersIn = (lines) => lines.join("\n") + "\n";
  r = gourd(dir, ["upgrade", "--ask"], { input: answersIn(["2", "1,3", "n"]) });
  check("declining at Apply changes nothing", r.code === 1 && r.out.includes("Nothing was changed") && existsSync(join(dir, ".github/workflows/gourd.yml")) && manifest(dir).ci === "github", r.out);
  check("current answers are the defaults", r.out.includes("Your current answers are selected") && r.out.includes("(1,2)"), r.out);
  check("changes are listed before anything is written", /CI\s+GitHub Actions\s+→\s+local only/.test(r.out) && /Agents\s+claude, codex\s+→\s+claude, cursor/.test(r.out), r.out);

  r = gourd(dir, ["upgrade", "--ask"], { input: answersIn(["2", "1,3", "y"]) });
  const m = manifest(dir);
  check("applying turns CI off and removes the workflow", r.code === 0 && m.ci === "none" && !existsSync(join(dir, ".github/workflows")), r.out);
  check("Cursor gets its links and rule; Codex's links are removed, humanizer stays in .agents/skills", isLink(join(dir, ".cursor/skills/gourd-task")) && existsSync(join(dir, ".cursor/rules/gourd.mdc")) && !existsSync(join(dir, ".agents/skills/gourd-task")) && existsSync(join(dir, ".agents/skills/humanizer/SKILL.md")), r.out);
  check("the project still verifies", gourd(dir, ["verify"]).code === 0);
});

scenario("remote: gourd remote adds only an empty remote", () => {
  const dir = fresh("remote-later");
  create([dir, "--config", answers(dir, { project: { name: "Later" } })]);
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
  create([dir, "--config", answers(dir, { project: { name: "CI App" }, remote, ci: "github", agents: ["claude", "codex"], commit: true, push: true })]);
  const base = git(dir, "rev-parse", "HEAD").out.trim();
  git(dir, "switch", "-qc", "feat/health");
  write(join(dir, "src/a.mjs"), "export const ok = () => true;\n");
  write(join(dir, "src/a.test.mjs"), "import { test } from 'node:test';\nimport assert from 'node:assert';\nimport { ok } from './a.mjs';\ntest('ok', () => assert.ok(ok()));\n");
  setCommands(dir, { build: "node --check src/a.mjs", test: "node --test src/*.test.mjs" });
  write(join(dir, "docs/plans/health.md"), "---\nstatus: implemented\nbranch: feat/health\n---\n\n# Health\n\n## Acceptance criteria\n\n- [x] The app answers ok().\n\n## Wiki\n\n- update `docs/architecture/overview.md`: the health check.\n");
  appendFileSync(join(dir, "docs/architecture/overview.md"), "\nThe app answers `ok()`.\n");
  git(dir, "add", "-A"); git(dir, "commit", "-qm", "feat: add health check");
  const pushed = git(dir, "push", "-q", "-u", "origin", "feat/health");
  check("feature branch pushes (pre-push verify passes)", pushed.code === 0, pushed.out);

  const clone = join(WORK, "ci-clone");
  sh("git", ["clone", "-q", "-b", "feat/health", remote, clone]);
  check("humanizer and its lock are committed with the project (no install step on clone)", existsSync(join(clone, ".agents/skills/humanizer/SKILL.md")) && existsSync(join(clone, "skills-lock.json")) && isLink(join(clone, ".claude/skills/humanizer")) && !existsSync(join(clone, ".gitmodules")));
  check("skill links survive a clone", isLink(join(clone, ".claude/skills/gourd-task")) && existsSync(join(clone, ".agents/skills/gourd-task/SKILL.md")));
  let v = gourd(clone, ["verify"]);
  check("a fresh clone flags that hooks aren't on yet", v.code === 1 && v.out.includes("core.hooksPath"), v.out);
  gourd(clone, ["sync"]);
  v = gourd(clone, ["verify"]);
  check("after gourd sync the clone verifies", v.code === 0, v.out);

  const ci = join(WORK, "ci-checkout");
  sh("git", ["clone", "-q", remote, ci]); git(ci, "checkout", "-q", "--detach", "origin/feat/health");
  v = gourd(ci, ["verify", "--land"], { env: { CI: "true", GOURD_BASE: base } });
  check("CI run (detached, GOURD_BASE set) passes", v.code === 0, v.out);
  check("CI ran the build and tests from the manifest", v.out.includes("pass  build") && v.out.includes("pass  test"), v.out);
  writeFileSync(join(ci, "src/a.mjs"), "export const ok = () => false;\n");
  v = gourd(ci, ["verify"], { env: { CI: "true", GOURD_BASE: base } });
  check("CI fails when a test breaks", v.code === 1 && failingChecks(v.out).includes("test"), v.out);
  const wf = read(join(dir, ".github/workflows/gourd.yml"));
  const adr = read(join(dir, "docs/adr/0002-engineering-process.md"));
  check("the day-one ADR says CI runs verify --land and plans carry a status", adr.includes("gourd verify --land") && adr.includes("status"), adr);
  check("workflow runs gourd verify with the PR base and branch", wf.includes(".gourd/bin/gourd verify --land") && wf.includes("GOURD_BASE") && wf.includes("GOURD_BRANCH: ${{ github.head_ref }}"));
});

scenario("humanizer: linked to its repo, required, updated from upstream", () => {
  let found = [];
  const walk = (d) => { for (const f of sh("find", [d, "-name", "SKILL.md"]).out.trim().split("\n").filter(Boolean)) found.push(f); };
  walk(join(REPO, "catalog"));
  check("the Bittergourd package ships no copy of humanizer", !found.some((f) => read(f).includes("name: humanizer")) && read(join(REPO, "catalog/external-skills.yaml")).includes("https://github.com/blader/humanizer"));

  const dir = fresh("humanizer");
  create([dir, "--config", answers(dir, { project: { name: "Docs App" }, agents: ["claude", "codex"], commit: true })]);
  check("humanizer installed with the project", existsSync(join(dir, ".agents/skills/humanizer/SKILL.md")) && lock(dir).skills.humanizer.commit === UPSTREAM_V1);
  let r = gourd(dir, ["skills"]);
  check("gourd skills points to the skills CLI instead", r.code === 1 && r.out.includes("npx skills update"), r.out);

  const v2 = upstreamRelease("1.1.0");
  r = gourd(dir, ["doctor"]);
  check("after an upstream release, doctor reports the update and the command", r.out.includes(`update available (${UPSTREAM_V1.slice(0, 7)} → ${v2.slice(0, 7)})`) && r.out.includes(`npx ${SKILLS_CLI} update humanizer`), r.out);
  check("upgrade alone doesn't move the pinned skill", create(["upgrade"], { cwd: dir }).code === 0 && read(join(dir, ".agents/skills/humanizer/SKILL.md")).includes("1.0.0") && lock(dir).skills.humanizer.commit === UPSTREAM_V1);

  git(dir, "switch", "-qc", "chore/skills");
  r = skillsCli(dir, "update", "humanizer", "-p", "-y");
  check("npx skills update pulls the new version", r.code === 0 && read(join(dir, ".agents/skills/humanizer/SKILL.md")) === HUMANIZER_SKILL("1.1.0"), r.out);
  check("the lock now pins the new commit", lock(dir).skills.humanizer.commit === v2, JSON.stringify(lock(dir).skills.humanizer));
  const changed = git(dir, "status", "--porcelain").out;
  check("the update is a reviewable diff of the skill and the lock", changed.includes(".agents/skills/humanizer/SKILL.md") && changed.includes("skills-lock.json") && !changed.includes(".gourd/"), changed);
  check("verify passes after the update", gourd(dir, ["verify"]).code === 0);
  check("doctor reports it current again", /ok\s+skill humanizer: @ \w{7}, current with/.test(gourd(dir, ["doctor"]).out));
  git(dir, "add", "-A");
  check("the user can commit it on the branch", git(dir, "commit", "-qm", "chore(skills): update humanizer").code === 0);

  rmSync(join(dir, ".agents/skills/humanizer"), { recursive: true });
  const v = gourd(dir, ["verify"]);
  check("verify fails when humanizer is missing, and says how to fix it", v.code === 1 && failingChecks(v.out).includes("wiring") && v.out.includes("npx skills"), v.out);
  // Restoring from the lock is checked in the live scenario below: skills@1.10.1
  // can't restore from a file:// source (it appends #<commit> to the path).

  const d3 = fresh("upstream-down");
  r = create([d3, "--config", answers(d3, { project: { name: "Offline" } })], { env: { BITTERGOURD_SKILL_SOURCE_HUMANIZER: `file://${join(WORK, "gone.git")}` } });
  check("if humanizer's repo can't be reached, the wizard stops and writes nothing", r.code === 1 && r.out.includes("humanizer") && !existsSync(join(d3, ".gourd")) && !existsSync(join(d3, ".git")), r.out);
});

scenario("upgrade from an older version: stack parts leave .gourd, the user's code stays", () => {
  const dir = fresh("from-older");
  create([dir, "--config", answers(dir, { project: { name: "Old App" }, agents: ["claude"] })]);
  // Put the project back in an older shape: stack settings in the manifest,
  // stack files in .gourd, humanizer copied into .gourd/skills, a local/ folder,
  // and the user's own code and marketing files.
  rmSync(join(dir, ".agents"), { recursive: true }); rmSync(join(dir, "skills-lock.json")); unlinkSync(join(dir, ".claude/skills/humanizer"));
  write(join(dir, ".gourd/skills/humanizer/SKILL.md"), HUMANIZER_SKILL("0.9.0"));
  sh("ln", ["-s", "../../.gourd/skills/humanizer", join(dir, ".claude/skills/humanizer")]);
  for (const s of ["gourd-web-react-vite", "gourd-mobile-orbit-mvi", "gourd-analytics"]) {
    write(join(dir, `.gourd/skills/${s}/SKILL.md`), `---\nname: ${s}\ndescription: old\n---\n`);
    sh("ln", ["-s", `../../.gourd/skills/${s}`, join(dir, `.claude/skills/${s}`)]);
  }
  write(join(dir, ".gourd/skills/local/README.md"), "# Local skills\n");
  write(join(dir, ".gourd/skills/local/my-own/SKILL.md"), "---\nname: my-own\ndescription: \"Use when testing.\"\n---\n");
  write(join(dir, ".gourd/modules/web-react-vite/module.yaml"), "kind: web-react-vite\n");
  write(join(dir, ".gourd/providers/hosting/caddy/provider.yaml"), "provider: caddy\n");
  write(join(dir, ".gourd/e2e/playwright.yaml"), "detect: playwright.config.ts\n");
  write(join(dir, ".gourd/guides/web-react-vite.md"), "# React\n");
  write(join(dir, "engineering/src/web/app.js"), "console.log('mine');\n");
  write(join(dir, "marketing/brand/voice.md"), "# Our voice\n");
  const mf = join(dir, ".gourd/manifest.yaml");
  writeFileSync(mf, read(mf) + `modules:\n  - name: web\n    kind: web-react-vite\n    path: engineering/src/web\nhosting: caddy\nanalytics: {}\nenvs: [local, staging, production]\nskills:\n  - name: humanizer\n    source: https://github.com/blader/humanizer\n    commit: ${UPSTREAM_V1}\n`);
  git(dir, "add", "-A"); git(dir, "commit", "-q", "--no-verify", "-m", "chore: older layout");
  git(dir, "switch", "-qc", "chore/upgrade");

  const r = create(["upgrade", "--yes"], { cwd: dir });
  check("upgrade exits 0", r.code === 0, r.out);
  check("it says which settings it dropped and that code and docs are untouched", r.out.includes("engineering process only") && /modules.*hosting.*analytics.*envs.*skills/.test(r.out) && r.out.includes("Your code and docs are not touched"), r.out);
  check("stack folders and skills are gone from .gourd", [".gourd/modules", ".gourd/providers", ".gourd/e2e", ".gourd/guides/web-react-vite.md", ".gourd/skills/gourd-web-react-vite", ".gourd/skills/gourd-mobile-orbit-mvi", ".gourd/skills/gourd-analytics", ".gourd/skills/humanizer"].every((p) => !existsSync(join(dir, p))), r.out);
  check("and their dangling agent links are removed", !existsSync(join(dir, ".claude/skills/gourd-web-react-vite")) && !isLink(join(dir, ".claude/skills/gourd-analytics")));
  const m = manifest(dir);
  check("the manifest keeps only the process settings", ["modules", "hosting", "analytics", "envs", "skills"].every((k) => m[k] === undefined) && m.project.name === "Old App", JSON.stringify(m));
  check("humanizer is installed with the skills CLI and pinned in the lock", existsSync(join(dir, ".agents/skills/humanizer/SKILL.md")) && lock(dir).skills?.humanizer?.commit && read(join(dir, ".claude/skills/humanizer/SKILL.md")).includes("name: humanizer"));
  check("local/ with the user's own skill is left in place, with a warning", existsSync(join(dir, ".gourd/skills/local/my-own/SKILL.md")) && r.out.includes("move them to .claude/skills/"), r.out);
  check("the user's code and marketing files are untouched", read(join(dir, "engineering/src/web/app.js")).includes("mine") && read(join(dir, "marketing/brand/voice.md")).includes("Our voice"));
  const v = gourd(dir, ["verify"]);
  check("verify passes after the upgrade", v.code === 0, v.out);
});

// A small existing project, shaped like real ones: its own agent instructions,
// plans named by topic, decisions, concept docs, git hooks and history.
function brownfield(name, { plansDir = "docs/plans", conventional = false, hooks = true, adr = "docs/decisions", concepts = "docs/concepts", ignoreJson = false } = {}) {
  const dir = fresh(name);
  git(dir, "init", "-q", "-b", "main");
  write(join(dir, "CLAUDE.md"), "# CLAUDE.md\n\n## Plan Files\n\nPlans live in `" + plansDir + "/` and are named `PLAN-<semantic-name>.md`.\n\n## Commit Messages\n\nNo Co-Authored-By trailer. Imperative mood.\n\n## Architecture Rules\n\nViewModels use use cases only.\n");
  write(join(dir, ".claude/settings.json"), JSON.stringify({ plansDirectory: plansDir, permissions: { ask: ["Bash(git commit *)", "Bash(git push *)"] }, hooks: { PreToolUse: [] } }, null, 4) + "\n");
  write(join(dir, ".claude/commands/do-work.md"), "---\ndescription: Start a ticket\n---\n\nRead the ticket, then work.\n");
  write(join(dir, plansDir, "PLAN-old-work.md"), "---\nstatus: implemented\n---\n\n# Old work\n");
  if (adr) write(join(dir, adr, "0001-first-choice.md"), "# 0001. First choice\n");
  if (concepts) write(join(dir, concepts, concepts.endsWith(".md") ? "" : "auth.md").replace(/\/$/, ""), "# Auth\n\nWe used to keep sessions in memory.\n");
  write(join(dir, "src/app.mjs"), "export const add = (a, b) => a + b;\n");
  write(join(dir, "src/app.test.mjs"), "import { test } from 'node:test';\nimport assert from 'node:assert';\nimport { add } from './app.mjs';\ntest('adds', () => assert.equal(add(1, 2), 3));\n");
  write(join(dir, "package.json"), JSON.stringify({ name, type: "module", scripts: { test: "node --test src/app.test.mjs" } }));
  write(join(dir, ".gitignore"), ignoreJson ? "node_modules/\n*.json\n!package.json\n" : "node_modules/\n");
  if (hooks) {
    write(join(dir, ".githooks/commit-msg"), "#!/bin/sh\nif grep -qi '^co-authored-by:' \"$1\"; then echo 'project hook: no Co-Authored-By trailer' >&2; exit 1; fi\n");
    write(join(dir, ".githooks/pre-commit"), "#!/bin/sh\necho ran >> \"$(git rev-parse --show-toplevel)/.git/project-pre-commit.log\"\n");
    sh("chmod", ["+x", join(dir, ".githooks/commit-msg"), join(dir, ".githooks/pre-commit")]);
  }
  git(dir, "add", "-A");
  const subjects = conventional ? ["feat: add numbers", "fix(app): handle zero", "chore: tidy"] : ["Add numbers", "Handle zero", "Tidy the app"];
  for (const [i, s] of subjects.entries()) { appendFileSync(join(dir, "src/app.mjs"), `// ${i}\n`); git(dir, "add", "-A"); git(dir, "commit", "-qm", s); }
  // Recorded with an absolute path from another machine, the way a real clone often has it.
  if (hooks) git(dir, "config", "core.hooksPath", `/Users/someone/elsewhere/${name}/.githooks`);
  return dir;
}
const adoptRun = (dir, extra = {}) => create([dir, "--config", answers(dir, { agents: ["claude"], ...extra })]);
const leftoverPaths = (out) => [...out.matchAll(/^\s+FAIL\s+([^:]+):/gm)].map((m) => m[1].trim());

// What the agent does with gourd-adopt: the knowledge in CLAUDE.md moves to
// AGENTS.md, and CLAUDE.md keeps only the gourd block.
function moveInstructions(dir) {
  const claude = read(join(dir, "CLAUDE.md"));
  const block = claude.slice(0, claude.indexOf("<!-- gourd:end -->") + "<!-- gourd:end -->".length);
  write(join(dir, "CLAUDE.md"), `${block}\n`);
  appendFileSync(join(dir, "AGENTS.md"), "\n## Architecture rules\n\nViewModels use use cases only.\n\n## Commit messages\n\nNo Co-Authored-By trailer.\n");
}

scenario("adopt: the wizard installs on a branch, the agent moves the project, finish turns it on", () => {
  const dir = brownfield("cocart-like");
  const before = git(dir, "rev-parse", "HEAD").out.trim();
  const claudeBefore = read(join(dir, "CLAUDE.md"));
  const r = adoptRun(dir);
  check("the wizard says it's an existing project and tells you to run /gourd-adopt", r.code === 0 && r.out.includes("ALERT: This is an existing project") && r.out.includes("run /gourd-adopt"), r.out);
  check("it works on a new branch and commits nothing", git(dir, "symbolic-ref", "--short", "HEAD").out.trim() === "chore/adopt-bittergourd" && git(dir, "rev-parse", "HEAD").out.trim() === before);
  const m = manifest(dir);
  check("the manifest says the adoption is pending, with no conventions of the project's own", m.adoption === "pending" && m.adopted && m.conventions === undefined, JSON.stringify(m));
  check("CLAUDE.md keeps every line it had, with the gourd block added", read(join(dir, "CLAUDE.md")).endsWith(claudeBefore) && read(join(dir, "CLAUDE.md")).includes("@AGENTS.md"));
  check("AGENTS.md sends every agent to gourd-adopt first", read(join(dir, "AGENTS.md")).includes(".gourd/skills/gourd-adopt/SKILL.md"));
  check("the gourd-adopt skill is installed and linked", existsSync(join(dir, ".gourd/skills/gourd-adopt/SKILL.md")) && isLink(join(dir, ".claude/skills/gourd-adopt")));
  check("no starting docs or plans are written: the agent moves the project's own", !existsSync(join(dir, "docs/wiki")) && !existsSync(join(dir, "docs/adr")) && !existsSync(join(dir, "README.md")) && !existsSync(join(dir, "docs/plans/adopt-bittergourd.md")));
  check("the project's hooks setting is left alone while pending", git(dir, "config", "core.hooksPath").out.trim().endsWith("/.githooks"));
  check("and it doesn't explain hooks, CI or the layout: that's the skill's job", !/hooks|Actions|docs\/decisions/.test(r.out.slice(r.out.indexOf("ALERT"))), r.out);

  let v = gourd(dir, ["verify"]);
  check("verify fails until the adoption is finished", v.code === 1 && failingChecks(v.out).includes("adoption"), v.out);
  let st = gourd(dir, ["adopt", "status"]);
  const expected = [".githooks", "docs/decisions", "docs/concepts", "CLAUDE.md", ".gourd/manifest.yaml"];
  check("adopt status lists the hooks, decisions, concept docs, CLAUDE.md text and missing commands", st.code === 1 && expected.every((x) => leftoverPaths(st.out).includes(x)), st.out);
  let fin = gourd(dir, ["adopt", "finish"]);
  check("finish refuses while anything is left", fin.code === 1 && fin.out.includes("Not finished") && manifest(dir).adoption === "pending", fin.out);

  git(dir, "config", "core.hooksPath", ".githooks");
  git(dir, "add", "-A");
  let cm;
  const own = git(dir, "commit", "-q", "-m", "wip\n\nCo-Authored-By: Someone <x@y>");
  check("while pending, the project's own hooks keep running", own.code !== 0 && own.out.includes("project hook"), own.out);
  git(dir, "reset", "-q");

  // The owner's answers to the skill's questions, applied with upgrade.
  const mf = manifest(dir); mf.ci = "github";
  writeFileSync(join(dir, ".gourd/manifest.yaml"), "# Bittergourd manifest.\n" + stringifyYaml(mf));
  const up1 = create(["upgrade", "--yes"], { cwd: dir });
  check("the skill applies the CI answer with upgrade, and the adoption stays pending", up1.code === 0 && existsSync(join(dir, ".github/workflows/gourd.yml")) && manifest(dir).adoption === "pending" && existsSync(join(dir, ".gourd/skills/gourd-adopt")), up1.out);

  // The agent's move, as gourd-adopt describes it.
  mkdirSync(join(dir, "docs/adr"), { recursive: true }); mkdirSync(join(dir, "docs/architecture"), { recursive: true });
  git(dir, "mv", "docs/decisions/0001-first-choice.md", "docs/adr/0001-first-choice.md");
  git(dir, "mv", "docs/concepts/auth.md", "docs/architecture/auth.md");
  write(join(dir, "docs/adr/0002-adopt-bittergourd.md"), "# 0002. Adopt Bittergourd\n\nThe project works the Bittergourd way.\n");
  moveInstructions(dir);
  setCommands(dir, { test: "npm test" });
  git(dir, "rm", "-rq", ".githooks");
  write(join(dir, "docs/plans/adopt-bittergourd.md"), "---\nstatus: created\nbranch: chore/adopt-bittergourd\ntests: not-affected\ntests_reason: Moves instructions, docs and hooks; no behaviour changes.\n---\n\n# Adopt Bittergourd\n\n## Wiki\n\n- create `docs/architecture/`: moved from docs/concepts.\n");
  st = gourd(dir, ["adopt", "status"]);
  check("after the move, adopt status finds nothing", st.code === 0 && st.out.includes("Nothing left"), st.out);
  fin = gourd(dir, ["adopt", "finish"]);
  check("finish fails verify while a moved doc still reads as history", fin.code === 1 && fin.out.includes("reads as history"), fin.out);
  write(join(dir, "docs/architecture/auth.md"), "# Auth\n\nSessions live in the database.\n");
  v = gourd(dir, ["verify"]);
  check("then verify passes", v.code === 0, v.out);

  const after = manifest(dir);
  check("finish cleared the pending adoption", after.adoption === undefined && after.adopted, JSON.stringify(after));
  check("and removed gourd-adopt, its link and the AGENTS.md pointer", !existsSync(join(dir, ".gourd/skills/gourd-adopt")) && !isLink(join(dir, ".claude/skills/gourd-adopt")) && !read(join(dir, "AGENTS.md")).includes("gourd-adopt"));
  check("gourd's hooks are on", git(dir, "config", "core.hooksPath").out.trim() === ".gourd/hooks");
  check("adopt status now says there's nothing to adopt", gourd(dir, ["adopt", "status"]).out.includes("no adoption in progress"));

  git(dir, "add", "-A");
  cm = git(dir, "commit", "-q", "-m", "Adopt Bittergourd");
  check("commit messages now follow Conventional Commits", cm.code !== 0 && cm.out.includes("Conventional Commits"), cm.out);
  cm = git(dir, "commit", "-q", "-m", "chore: adopt bittergourd");
  check("a conventional message passes", cm.code === 0, cm.out);
  check("git history follows the moved files", git(dir, "log", "--follow", "--format=%s", "--", "docs/adr/0001-first-choice.md").out.split("\n").length >= 2);

  git(dir, "switch", "-q", "main");
  git(dir, "merge", "-q", "--ff-only", "chore/adopt-bittergourd");
  appendFileSync(join(dir, "src/app.mjs"), "// on main\n");
  git(dir, "add", "-A");
  cm = git(dir, "commit", "-q", "-m", "fix: tweak");
  check("once merged, commits on main are blocked", cm.code !== 0 && cm.out.includes("commits on main are blocked"), cm.out);
  git(dir, "reset", "-q", "--hard");

  git(dir, "switch", "-qc", "feat/subtract");
  write(join(dir, "src/app.mjs"), read(join(dir, "src/app.mjs")) + "export const sub = (a, b) => a - b;\n");
  v = gourd(dir, ["verify"]);
  check("the next task follows the loop: a plan in docs/plans first", v.code === 1 && v.out.includes("docs/plans/subtract.md"), v.out);
  const up = create(["upgrade", "--yes"], { cwd: dir });
  check("upgrade keeps the adopted project as it is", up.code === 0 && manifest(dir).adoption === undefined && !existsSync(join(dir, ".gourd/skills/gourd-adopt")), up.out);
});

scenario("adopt: documents/, ARCHITECTURE.md, no hooks, and --keep", () => {
  const dir = brownfield("kinvault-like", { plansDir: "documents/plans", conventional: true, hooks: false, adr: null, concepts: "ARCHITECTURE.md", ignoreJson: true });
  const r = adoptRun(dir);
  check("exits 0", r.code === 0, r.out);
  check("a .gitignore that ignores *.json gets an exception for skills-lock.json", read(join(dir, ".gitignore")).includes("!skills-lock.json") && git(dir, "check-ignore", "-q", "skills-lock.json").code !== 0);
  const st = gourd(dir, ["adopt", "status"]);
  const paths = leftoverPaths(st.out);
  check("adopt status flags the documents/ folder (plans included, once), ARCHITECTURE.md and plansDirectory", ["documents", "ARCHITECTURE.md", ".claude/settings.json"].every((x) => paths.includes(x)) && !paths.some((x) => x.startsWith("documents/")), st.out);
  moveInstructions(dir);
  setCommands(dir, { test: "npm test" });
  let fin = gourd(dir, ["adopt", "finish", "--keep", "documents", "--keep", "ARCHITECTURE.md"]);
  check("--keep covers only what it names", fin.code === 1 && fin.out.includes(".claude/settings.json") && !fin.out.includes("ARCHITECTURE.md:"), fin.out);
  fin = gourd(dir, ["adopt", "finish", "--keep", "documents", "--keep", "ARCHITECTURE.md", "--keep", ".claude/settings.json"]);
  check("with everything left kept by the owner, finish passes", fin.code === 0 && fin.out.includes("verify passed"), fin.out);
});

scenario("adopt: refusals", () => {
  let d = fresh("files-no-git"); write(join(d, "app.js"), "x");
  let r = create([d, "--config", answers(d, { project: { name: "X" } })]);
  check("a folder with files but no git history is refused, with how to commit it", r.code === 1 && r.out.includes("no git history") && r.out.includes("git init") && !existsSync(join(d, ".gourd")), r.out);
  d = brownfield("adopt-dirty");
  appendFileSync(join(d, "src/app.mjs"), "// wip\n");
  r = adoptRun(d);
  check("uncommitted changes are refused, and nothing is written", r.code === 1 && r.out.includes("uncommitted changes") && !existsSync(join(d, ".gourd")), r.out);
  git(d, "checkout", "-q", "--", ".");
  git(d, "branch", "chore/adopt-bittergourd");
  r = adoptRun(d);
  check("an existing adoption branch is refused", r.code === 1 && r.out.includes("already exists"), r.out);
  git(d, "branch", "-D", "chore/adopt-bittergourd");
  check("adopting twice points to upgrade", adoptRun(d).code === 0 && adoptRun(d).out.includes("gourd upgrade"));
  d = brownfield("adopt-piped");
  r = create([d], { input: "\n" });
  check("interactive: no questions, one confirm, then it's installed for the agents found", r.code === 0 && !r.out.includes("Coding agents") && !r.out.includes("GitHub Actions") && manifest(d).adoption === "pending" && JSON.stringify(manifest(d).agents) === '["claude"]', r.out);
  r = create(["adopt", d]);
  check("the old adopt command explains that the wizard detects existing projects", r.code === 1 && r.out.includes("no adopt command"), r.out);
});

scenario("humanizer: real fetch from github.com/blader/humanizer", () => {
  const live = sh("git", ["ls-remote", "https://github.com/blader/humanizer", "main"], { env: { GIT_TERMINAL_PROMPT: "0" } });
  if (live.code !== 0) { check("skipped: github.com not reachable from this machine", true); return; }
  const head = live.out.split(/\s+/)[0];
  const dir = fresh("humanizer-live");
  const env = { ...ENV }; delete env.BITTERGOURD_SKILL_SOURCE_HUMANIZER;
  const r = spawnSync(process.execPath, [CLI, dir, "--config", answers(dir, { project: { name: "Live" } })], { encoding: "utf8", env, timeout: 240000 });
  check("wizard installs the real humanizer with the skills CLI", r.status === 0 && read(join(dir, ".agents/skills/humanizer/SKILL.md")).includes("name: humanizer"), `${r.stdout}${r.stderr}`);
  check("pinned at upstream main's current commit", lock(dir).skills.humanizer.commit === head, JSON.stringify(lock(dir).skills.humanizer));
  check("its MIT license comes with it", read(join(dir, ".agents/skills/humanizer/LICENSE")).includes("MIT License"));
  rmSync(join(dir, ".agents/skills/humanizer"), { recursive: true });
  const before = read(join(dir, "skills-lock.json"));
  const r2 = spawnSync(process.execPath, [join(dir, ".gourd/bin/gourd.mjs"), "sync"], { cwd: dir, encoding: "utf8", env, timeout: 240000 });
  check("gourd sync restores a deleted humanizer at its pinned commit", r2.status === 0 && read(join(dir, ".agents/skills/humanizer/SKILL.md")).includes("name: humanizer") && read(join(dir, "skills-lock.json")) === before, `${r2.stdout}${r2.stderr}`);
  check("and verify passes", gourd(dir, ["verify"], { env }).code === 0);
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
