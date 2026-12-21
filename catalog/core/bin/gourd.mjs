#!/usr/bin/env node
// gourd: the in-project harness CLI. Copied into .gourd/bin/ by create-bittergourd.
// No dependencies, so it runs anywhere Node 18+ does.

import { spawnSync } from "node:child_process";
import { join, dirname, resolve, relative, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";
import { loadManifest, saveManifest } from "./lib/manifest.mjs";
import { readText, removeDir } from "./lib/fsutil.mjs";
import { leftovers, isPending } from "./lib/adopt.mjs";
import { sync } from "./lib/sync.mjs";
import { outsideProblems, installOutsideSkills } from "./lib/external.mjs";
import { planCheck, docsCheck, testsCheck, changedFiles, isCode, isTestPath } from "./lib/checks.mjs";
import { docsAudit } from "./lib/wiki.mjs";
import { doctor } from "./lib/doctor.mjs";
import { statusOnDisk, RESOLVED_STATUSES } from "./lib/plans.mjs";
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

  // An existing project that is still moving over isn't done yet.
  if (isPending(manifest)) {
    const left = leftovers(ROOT, manifest);
    results.push({ name: "adoption", status: "fail", details: [`in progress: follow .gourd/skills/gourd-adopt/SKILL.md, then run ${"`"}.gourd/bin/gourd adopt finish${"`"}.${left.length ? ` ${left.length} thing${left.length > 1 ? "s" : ""} still in the old layout (gourd adopt status).` : ""}`] });
  }

  const changes = changedFiles(ROOT);
  results.push(planCheck(ROOT, manifest, changes, { land: flag("--land") }));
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

// Git hooks: gourd's rule for each hook.
async function hook(name, hookArgs) {
  let input = "";
  if (name === "pre-push") for await (const chunk of process.stdin) input += chunk;

  if (name === "pre-commit") {
    const branch = currentBranch(ROOT);
    if (MAIN_BRANCHES.includes(branch)) die(`commits on ${branch} are blocked.\n  Create a branch and commit there: git switch -c feat/<slug>\n  See .gourd/guides/git.md`);
    return;
  }
  if (name === "commit-msg") {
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

// Agent hook (Claude Code PreToolUse and the others): block file edits while on
// main, and edits to a plan that is already implemented, superseded or rejected.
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
  const rel = abs ? relative(root, abs).split("\\").join("/") : "";
  if (rel.startsWith("..")) process.exit(0); // outside the repo
  const status = rel ? statusOnDisk(root, rel) : "";
  if (RESOLVED_STATUSES.includes(status)) {
    deny(agent, `Bittergourd: ${rel} is ${status}, and a resolved plan is never edited again. Write a new plan for new work (see .gourd/skills/gourd-plan/SKILL.md).`);
  }
  const branch = currentBranch(root);
  if (!MAIN_BRANCHES.includes(branch)) process.exit(0);
  deny(agent, `Bittergourd: you are on ${branch}. Work happens on a branch. Run \`git switch -c feat/<slug>\` (see .gourd/skills/gourd-task/SKILL.md), then retry the edit.`);
}

function deny(agent, reason) {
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

// An existing project moving over to Bittergourd (the gourd-adopt skill).
function printLeftovers(left) {
  for (const l of left) {
    console.log(`  ${MARK.fail}  ${l.path}: ${l.what}`);
    console.log(`        ${l.fix}`);
  }
}

function adopt(sub) {
  const manifest = manifestOrDie();
  const keep = [];
  for (let i = 0; i < args.length; i++) if (args[i] === "--keep" && args[i + 1]) keep.push(args[++i].replace(/\/+$/, ""));
  if (!isPending(manifest)) die("no adoption in progress: this project already works the Bittergourd way.");
  const left = leftovers(ROOT, manifest, keep);
  if (sub === "status") {
    if (!left.length) { console.log("  Nothing left in the old layout. Run .gourd/bin/gourd adopt finish."); process.exit(0); }
    console.log(`  ${left.length} thing${left.length > 1 ? "s" : ""} still in the old layout:\n`);
    printLeftovers(left);
    process.exit(1);
  }
  if (sub !== "finish") die("usage: gourd adopt status | gourd adopt finish [--keep <path> ...]");
  if (left.length) {
    console.log(`  Not finished: ${left.length} thing${left.length > 1 ? "s" : ""} still in the old layout.\n`);
    printLeftovers(left);
    console.log("\n  Move them (the gourd-adopt skill says how), or keep one the owner wants with --keep <path>.");
    process.exit(1);
  }
  delete manifest.adoption;
  saveManifest(ROOT, manifest);
  removeDir(join(ROOT, ".gourd/skills/gourd-adopt"));
  const { problems, changes } = sync(ROOT);
  for (const c of changes) console.log(`  ${c}`);
  for (const p of problems) console.log(`  ${MARK.fail}  ${p}`);
  console.log("\n  Adoption finished: gourd's hooks are on, and the project works the Bittergourd way.\n\nCheck: gourd verify");
  const v = spawnSync(process.execPath, [join(HERE, "gourd.mjs"), "verify"], { cwd: ROOT, stdio: "inherit" });
  if (v.status !== 0) process.exit(v.status ?? 1);
  console.log("\nReady for the owner: commit on this branch (suggested message: chore: adopt bittergourd), open a pull request and merge it. After the merge, everyone runs .gourd/bin/gourd sync once.");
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

  verify [--land]     the project's build and tests (commands in the manifest), plus all gates;
                      --land also needs the branch's plan resolved (CI and gourd-land use it)
  plan-check [--land] the branch has a plan, and every plan it touches has a valid status
  docs-check          the branch's docs: the plan's ## Wiki section, pages covering changed code,
                      lint of changed pages (present tense, Mermaid, links, reachable from the wiki index)
  docs-audit          the whole wiki and architecture: lint, links, reachability, dead covers;
                      lists code no page covers
  tests-check         code changes come with test changes (TDD for all code, UI or not)
  doctor              tools on this machine, wiring in this repo, stale guides
  sync [--check]      re-apply AGENTS.md, adapters, skill links and git hooks; restore pinned outside skills
  remote <url>        add an empty remote as origin
  upgrade [--yes]     the setup questions again, answers kept; refresh skills, guides and gates
  adopt status        while an existing project moves over: what still has the old layout
  adopt finish [--keep <path>]  end the adoption: check, turn on the hooks, verify
  hook <name> [args]  run a git hook (used by .gourd/hooks)
  guard <agent>       agent hook: block edits on main and edits to resolved plans
`;

switch (cmd) {
  case "verify": verify(); break;
  case "plan-check": printCheck(planCheck(ROOT, manifestOrDie(), changedFiles(ROOT), { land: flag("--land") })); break;
  case "docs-check": printCheck(docsCheck(ROOT, manifestOrDie())); break;
  case "docs-audit": printCheck(docsAudit(ROOT, (f) => isCode(f) && !isTestPath(f))); break;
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
  case "adopt": adopt(args[0]); break;
  case "hook": await hook(args[0], args.slice(1)); break;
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
