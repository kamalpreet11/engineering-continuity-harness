#!/usr/bin/env node
// gourd: the in-project harness CLI. Copied into .gourd/bin/ by create-bittergourd.
// No dependencies, so it runs anywhere Node 18+ does.

import { spawnSync } from "node:child_process";
import { join, dirname, resolve, relative, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync, statSync } from "node:fs";
import { loadManifest, conventions } from "./lib/manifest.mjs";
import { readText } from "./lib/fsutil.mjs";
import { sync } from "./lib/sync.mjs";
import { outsideProblems, installOutsideSkills } from "./lib/external.mjs";
import { planCheck, docsCheck, testsCheck, changedFiles } from "./lib/checks.mjs";
import { doctor } from "./lib/doctor.mjs";
import { git, currentBranch, repoRoot, probeRemote, remoteHint, MAIN_BRANCHES } from "./lib/git.mjs";
import { checkCommitMessage } from "./lib/commit.mjs";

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

function verify() {
  const manifest = manifestOrDie();
  const results = [];

  // The project's own build and tests, from the manifest. Empty until the
  // project has code; the task that adds the first code sets them.
  const commands = manifest.commands || {};
  if (!commands.build && !commands.test) {
    results.push({ name: "build and tests", status: "skip", details: ["no commands yet: set commands.build and commands.test in .gourd/manifest.yaml when the project has code"] });
  }
  for (const step of ["build", "test"]) {
    const command = commands[step];
    if (!command) continue;
    const r = run(command, ROOT);
    results.push({ name: step, status: r.ok ? "pass" : "fail", details: [command, ...(r.ok ? [] : [tail(r.output)])] });
  }

  const changes = changedFiles(ROOT);
  results.push(planCheck(ROOT, manifest, changes));
  results.push(testsCheck(ROOT, manifest, changes));
  results.push(docsCheck(ROOT, manifest, changes));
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

// Git hooks. The project's own hook of the same name runs first (from
// conventions.hooks_chain), so adopting gourd never switches a project's hooks
// off; then gourd's rule for that hook.
async function hook(name, hookArgs) {
  const manifest = loadManifest(ROOT) || {};
  const c = conventions(manifest);
  let input = "";
  if (name === "pre-push") for await (const chunk of process.stdin) input += chunk;

  if (c.hooks_chain) {
    const own = resolve(ROOT, c.hooks_chain, name);
    let runnable = false;
    try { runnable = statSync(own).isFile() && (statSync(own).mode & 0o111) !== 0; } catch {}
    if (runnable && !own.startsWith(join(ROOT, ".gourd/"))) {
      const r = spawnSync(own, hookArgs, { cwd: ROOT, input, stdio: ["pipe", "inherit", "inherit"] });
      if (r.status !== 0) process.exit(r.status ?? 1);
    }
  }

  if (name === "pre-commit") {
    const branch = currentBranch(ROOT);
    if (MAIN_BRANCHES.includes(branch)) die(`commits on ${branch} are blocked.\n  Create a branch and commit there: git switch -c feat/<slug>\n  See .gourd/guides/git.md`);
    return;
  }
  if (name === "commit-msg") {
    if (c.commits === "any") return;
    const raw = readText(hookArgs[0], "");
    const body = raw.split("\n").filter((l) => !l.startsWith("#")).join("\n");
    const result = checkCommitMessage(body);
    if (result) die(`commit blocked: ${result.reason}\nSee .gourd/guides/git.md`);
    return;
  }
  if (name === "pre-push") {
    // git passes "<local ref> <local sha> <remote ref> <remote sha>" lines on stdin.
    for (const line of input.split("\n")) {
      const remoteRef = line.trim().split(/\s+/)[2] || "";
      const target = remoteRef.replace(/^refs\/heads\//, "");
      if (MAIN_BRANCHES.includes(target)) die(`pushing straight to ${target} is blocked. Push your branch and open a PR (see the gourd-land skill).`);
    }
    verify();
  }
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

// upgrade needs the catalog, which lives in the create-bittergourd package.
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

  verify              the project's build and tests (commands in the manifest), plus all gates
  docs-check          docs match the code, and wiki/architecture stay present tense
  tests-check         code changes come with test changes (TDD for all code, UI or not)
  doctor              tools on this machine, wiring in this repo, stale guides
  sync [--check]      re-apply AGENTS.md, adapters, skill links and git hooks; restore pinned outside skills
  remote <url>        add an empty remote as origin
  upgrade [--yes]     the setup questions again, answers kept; refresh skills, guides and gates
  hook <name> [args]  run a git hook: the project's own first, then gourd's (used by .gourd/hooks)
  guard <agent>       agent hook: block edits on main
`;

switch (cmd) {
  case "verify": verify(); break;
  case "docs-check": printCheck(docsCheck(ROOT, manifestOrDie())); break;
  case "tests-check": printCheck(testsCheck(ROOT, manifestOrDie())); break;
  case "doctor": {
    const items = doctor(ROOT, manifestOrDie());
    for (const i of items) console.log(`  ${MARK[i.status]}  ${i.what}${i.detail ? `: ${i.detail}` : ""}`);
    process.exit(items.some((i) => i.status === "fail") ? 1 : 0);
  }
  case "sync": {
    // Outside skills (humanizer) are repaired here too, from skills-lock.json
    // at their pinned commits; this is the one gourd command that calls npx.
    if (!flag("--check") && outsideProblems(ROOT, manifestOrDie().agents || []).length) {
      try { installOutsideSkills(ROOT, manifestOrDie().agents || [], (l) => console.log(`  ${l}`)); }
      catch (e) { console.log(`  ${MARK.fail}  ${e.message}`); }
    }
    const { problems, changes } = sync(ROOT, { check: flag("--check") });
    for (const c of changes) console.log(`  ${c}`);
    for (const p of problems) console.log(`  ${MARK.fail}  ${p}`);
    if (!flag("--check") && !changes.length && !problems.length) console.log("  already in sync");
    if (flag("--check") && !problems.length) console.log("  in sync");
    process.exit(problems.length ? 1 : 0);
  }
  case "remote": remote(args[0]); break;
  case "skills": die("gourd no longer manages outside skills. Humanizer and the other skills gourd needs are installed with the skills CLI: `npx skills check`, `npx skills update`. `gourd doctor` reports their status."); break;
  case "upgrade": forward(cmd); break;
  case "hook": await hook(args[0], args.slice(1)); break;
  case "commit-msg": {
    if (conventions(loadManifest(ROOT)).commits === "any") break;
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
