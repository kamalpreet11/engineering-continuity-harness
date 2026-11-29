#!/usr/bin/env node
// gourd: the in-project harness CLI. Copied into .gourd/bin/ by create-bittergourd.
// No dependencies, so it runs anywhere Node 18+ does.

import { spawnSync } from "node:child_process";
import { join, dirname, resolve, relative, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";
import { loadManifest, suitesFor } from "./lib/manifest.mjs";
import { parseYaml } from "./lib/yaml.mjs";
import { readText } from "./lib/fsutil.mjs";
import { sync } from "./lib/sync.mjs";
import { planCheck, docsCheck, testsCheck, analyticsCheck, architectureCheck, changedFiles } from "./lib/checks.mjs";
import { doctor } from "./lib/doctor.mjs";
import { git, currentBranch, repoRoot, probeRemote, remoteHint, MAIN_BRANCHES } from "./lib/git.mjs";
import { checkCommitMessage } from "./lib/commit.mjs";
import { fetchSkill, upstreamCommit, sourceFor } from "./lib/external.mjs";
import { saveManifest } from "./lib/manifest.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../..");
const [cmd, ...args] = process.argv.slice(2);
const flag = (f) => args.includes(f);

const color = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code, s) => (color ? `\x1b[${code}m${s}\x1b[0m` : s);
const MARK = { pass: paint(32, "pass"), fail: paint(31, "FAIL"), skip: paint(90, "skip"), ok: paint(32, "ok  "), warn: paint(33, "warn"), info: paint(36, "info") };

function manifestOrDie() {
  const m = loadManifest(ROOT);
  if (!m) die("No .gourd/manifest.yaml found.");
  return m;
}

function die(msg, code = 1) {
  process.stderr.write(`gourd: ${msg}\n`);
  process.exit(code);
}

function run(command, cwd, env) {
  const r = spawnSync(command, { cwd, shell: true, encoding: "utf8", env: { ...process.env, GOURD_ENV: "local", ...env } });
  return { ok: r.status === 0, output: `${r.stdout || ""}${r.stderr || ""}`.trim() };
}

function tail(text, n = 15) {
  const l = text.split("\n");
  return l.slice(-n).map((x) => `      ${x}`).join("\n");
}

function moduleSpec(kind) {
  const text = readText(join(ROOT, ".gourd/modules", kind, "module.yaml"));
  return text ? parseYaml(text) : null;
}

function verify() {
  const manifest = manifestOrDie();
  const fast = flag("--fast");
  const results = [];

  for (const m of manifest.modules) {
    const spec = moduleSpec(m.kind);
    if (!spec) { results.push({ name: `module ${m.name}`, status: "fail", details: [`.gourd/modules/${m.kind}/module.yaml is missing (run gourd sync or gourd upgrade)`] }); continue; }
    const dir = join(ROOT, m.path);
    if (!existsSync(join(dir, spec.detect))) {
      results.push({ name: `module ${m.name}`, status: "skip", details: [`no code yet (${m.path}/${spec.detect} not found)`] });
      continue;
    }
    for (const step of ["build", "test"]) {
      const command = m.commands?.[step] ?? spec.commands?.[step];
      if (!command) continue;
      const r = run(command, dir);
      results.push({ name: `${m.name} ${step}`, status: r.ok ? "pass" : "fail", details: [command, ...(r.ok ? [] : [tail(r.output)])] });
    }
  }

  for (const suite of suitesFor(manifest)) {
    const text = readText(join(ROOT, ".gourd/e2e", `${suite.name}.yaml`));
    if (!text) continue;
    const spec = parseYaml(text);
    const dir = join(ROOT, suite.path);
    if (!existsSync(join(dir, spec.detect))) { results.push({ name: `e2e ${suite.name}`, status: "skip", details: [`no suite yet (${suite.path}/${spec.detect} not found)`] }); continue; }
    if (fast) { results.push({ name: `e2e ${suite.name}`, status: "skip", details: ["--fast"] }); continue; }
    const r = run(spec.commands.run, dir);
    results.push({ name: `e2e ${suite.name}`, status: r.ok ? "pass" : "fail", details: [spec.commands.run, ...(r.ok ? [] : [tail(r.output)])] });
  }

  const changes = changedFiles(ROOT);
  results.push(planCheck(ROOT, manifest, changes));
  results.push(testsCheck(ROOT, manifest, changes));
  results.push(docsCheck(ROOT, manifest, changes));
  results.push(analyticsCheck(ROOT));
  results.push(architectureCheck(ROOT, manifest));
  const { problems } = sync(ROOT, { check: true });
  results.push({ name: "wiring", status: problems.length ? "fail" : "pass", details: problems.length ? problems : ["agents, skills and hooks in sync"] });

  for (const r of results) {
    console.log(`  ${MARK[r.status]}  ${r.name}`);
    if (r.status !== "pass" || flag("--verbose")) for (const d of r.details) console.log(`        ${d}`);
  }
  const failed = results.filter((r) => r.status === "fail");
  console.log(failed.length ? paint(31, `\nverify failed: ${failed.length} check${failed.length > 1 ? "s" : ""}`) : paint(32, "\nverify passed"));
  process.exit(failed.length ? 1 : 0);
}

function printCheck(r) {
  console.log(`  ${MARK[r.status]}  ${r.name}`);
  for (const d of r.details) console.log(`        ${d}`);
  process.exit(r.status === "fail" ? 1 : 0);
}

// Claude Code PreToolUse hook: block file edits while on main.
async function guard(agent) {
  let data = "";
  for await (const chunk of process.stdin) data += chunk;
  let input = {};
  try { input = JSON.parse(data || "{}"); } catch {}
  const tool = input.tool_name || "";
  if (!/^(Edit|Write|MultiEdit|NotebookEdit)$/.test(tool)) process.exit(0);
  const cwd = input.cwd || process.cwd();
  const file = input.tool_input?.file_path || input.tool_input?.notebook_path || input.tool_input?.path || "";
  const root = repoRoot(cwd);
  const abs = file ? (isAbsolute(file) ? file : resolve(cwd, file)) : "";
  if (abs && relative(root, abs).startsWith("..")) process.exit(0); // outside the repo
  const branch = currentBranch(root);
  if (!MAIN_BRANCHES.includes(branch)) process.exit(0);
  const reason = `Bittergourd: you are on ${branch}. Work happens on a branch. Run \`git switch -c feat/<slug>\` (see .gourd/skills/gourd-task/SKILL.md), then retry the edit.`;
  if (agent === "claude") {
    process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: reason } }));
    process.exit(0);
  }
  process.stderr.write(reason + "\n");
  process.exit(2);
}

function remote(url) {
  if (!url) die("usage: gourd remote <git-url>");
  if (git(["remote", "get-url", "origin"], ROOT, { allowFail: true }).ok) die("origin is already set. Change it with git remote set-url origin <url>.");
  const p = probeRemote(url);
  if (p.state === "unreachable") die(`can't reach ${url}: ${p.detail}\n${remoteHint(url)}`);
  if (p.state === "has-refs") die(`${url} is not empty (${p.detail}). Bittergourd only adds empty remotes and never force-pushes.`);
  git(["remote", "add", "origin", url], ROOT);
  console.log(`origin -> ${url}`);
}

// Skills that live in other repos: list, update to upstream, restore the pinned commit.
function skills(sub = "status", name) {
  const manifest = manifestOrDie();
  const list = (manifest.skills || []).filter((s) => !name || s.name === name);
  if (name && !list.length) die(`no external skill named ${name} in the manifest`);
  if (sub === "status" || sub === "list") {
    if (!list.length) console.log("  no skills from other repos");
    for (const s of list) {
      const head = upstreamCommit({ ...s, source: sourceFor(s) });
      const pinned = String(s.commit || "").slice(0, 7);
      const state = !head ? "can't reach upstream" : head === s.commit ? "up to date" : `update available → ${head.slice(0, 7)}`;
      console.log(`  ${s.name}  ${s.version ? `v${s.version} ` : ""}@ ${pinned}  ${s.source} (${s.ref})  ${state}`);
    }
    return;
  }
  if (sub !== "update" && sub !== "restore") die("usage: gourd skills [status|update|restore] [name]");
  let changed = 0;
  for (const s of list) {
    const before = s.commit;
    try {
      const r = fetchSkill({ ...s, source: sourceFor(s) }, join(ROOT, ".gourd/skills", s.name), sub === "restore" ? { commit: s.commit } : {});
      s.commit = r.commit;
      if (r.version) s.version = r.version; else delete s.version;
      if (before !== r.commit) changed++;
      console.log(`  ${s.name}: ${before === r.commit ? `${sub === "restore" ? "restored" : "already current"} @ ${r.commit.slice(0, 7)}` : `${String(before).slice(0, 7)} → ${r.commit.slice(0, 7)}${r.version ? ` (v${r.version})` : ""}`}`);
    } catch (e) {
      die(`${s.name}: ${e.message}`);
    }
  }
  saveManifest(ROOT, manifest);
  sync(ROOT);
  if (changed) console.log(`\nReview with \`git diff .gourd\`, then commit (on a branch): chore(skills): update ${list.map((s) => s.name).join(", ")}`);
}

// add / upgrade need the catalog, which lives in the create-bittergourd package.
function forward(sub) {
  const manifest = manifestOrDie();
  // Where to find Bittergourd: BITTERGOURD_HOME, then the copy that set this
  // project up on this machine, then npm.
  const recorded = readText(join(ROOT, ".gourd/local/bittergourd-home"), "").trim();
  const wizard = (dir) => dir && existsSync(join(dir, "bin/create-bittergourd.mjs")) ? join(dir, "bin/create-bittergourd.mjs") : null;
  const env = process.env.BITTERGOURD_HOME;
  if (env && !wizard(env)) { console.error(`BITTERGOURD_HOME is ${env}, but there's no bin/create-bittergourd.mjs there.`); process.exit(1); }
  const local = wizard(env) || wizard(recorded);
  if (local) {
    const r = spawnSync(process.execPath, [local, sub, ...args], { cwd: ROOT, stdio: "inherit" });
    process.exit(r.status ?? 1);
  }
  const version = manifest.harness?.version || "latest";
  const r = spawnSync("npx", ["--yes", `create-bittergourd@${sub === "upgrade" ? "latest" : version}`, sub, ...args], { cwd: ROOT, stdio: "inherit", shell: process.platform === "win32" });
  if (r.status !== 0) {
    console.error(`\nCouldn't run create-bittergourd from npm.${recorded ? ` The copy that set this project up (${recorded}) is gone.` : ""}`);
    console.error("If you have Bittergourd checked out, point to it once and it's remembered:");
    console.error(`  BITTERGOURD_HOME=/path/to/bittergourd .gourd/bin/gourd ${sub}`);
  }
  process.exit(r.status ?? 1);
}

const HELP = `gourd: Bittergourd harness CLI

  verify [--fast]     every module builds and tests pass, plus all gates
  docs-check          docs match the code, and wiki/architecture stay present tense
  tests-check         code changes come with test changes (TDD for all code, UI or not)
  analytics-check     tracking plan is valid and covers every tracked event
  architecture-check  Kotlin mobile rules: ViewModels use use cases, never repositories
  doctor              tools on this machine, wiring in this repo, stale guides
  sync [--check]      re-apply AGENTS.md, adapters, skill links and git hooks
  remote <url>        add an empty remote as origin
  add <component> [name]   add web, backend or mobile (asks only its questions)
  upgrade [--yes]     the setup questions again, answers kept; refresh skills, guides and gates
  skills [status]     skills from other repos (humanizer, ...) and whether upstream has changed
  skills update [name]    pull the latest commit of those skills
  skills restore [name]   put back the pinned commit (undo local edits)
  commit-msg <file>   conventional-commit check (used by the git hook)
  guard <agent>       agent hook: block edits on main
`;

switch (cmd) {
  case "verify": verify(); break;
  case "docs-check": printCheck(docsCheck(ROOT, manifestOrDie())); break;
  case "tests-check": printCheck(testsCheck(ROOT, manifestOrDie())); break;
  case "analytics-check": printCheck(analyticsCheck(ROOT)); break;
  case "architecture-check": printCheck(architectureCheck(ROOT, manifestOrDie())); break;
  case "doctor": {
    const items = doctor(ROOT, manifestOrDie());
    for (const i of items) console.log(`  ${MARK[i.status]}  ${i.what}${i.detail ? `: ${i.detail}` : ""}`);
    process.exit(items.some((i) => i.status === "fail") ? 1 : 0);
  }
  case "sync": {
    const { problems, changes } = sync(ROOT, { check: flag("--check") });
    for (const c of changes) console.log(`  ${c}`);
    for (const p of problems) console.log(`  ${MARK.fail}  ${p}`);
    if (!flag("--check") && !changes.length && !problems.length) console.log("  already in sync");
    if (flag("--check") && !problems.length) console.log("  in sync");
    process.exit(problems.length ? 1 : 0);
  }
  case "remote": remote(args[0]); break;
  case "skills": skills(args[0], args[1]); break;
  case "add": case "upgrade": forward(cmd); break;
  case "commit-msg": {
    const raw = readText(args[0], "");
    const body = raw.split("\n").filter((l) => !l.startsWith("#")).join("\n");
    const result = checkCommitMessage(body);
    if (result) die(`commit blocked: ${result.reason}\nSee .gourd/guides/git.md`);
    break;
  }
  case "guard": await guard(args[0]); break;
  case undefined: case "help": case "--help": case "-h": process.stdout.write(HELP); break;
  default: die(`unknown command "${cmd}"\n\n${HELP}`);
}
