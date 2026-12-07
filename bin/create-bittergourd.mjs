#!/usr/bin/env node
// create-bittergourd: turn an empty folder into a project that is production-ready
// on day 1 and set up for AI-assisted coding.
//
//   npx create-bittergourd [dir]                 interactive wizard
//   npx create-bittergourd [dir] --config a.yaml replay answers without prompts
//   npx create-bittergourd upgrade
//   npx create-bittergourd adopt [dir]              bring Bittergourd into an existing project

import { resolve, join } from "node:path";
import { existsSync, mkdirSync, readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { createPrompter } from "../src/prompts.mjs";
import { runWizard, runUpgradeWizard, askName, askCi, askAgents } from "../src/wizard.mjs";
import { scan } from "../src/scan.mjs";
import { generate, catalogOutsideSkills, planPathFor, ADOPT_BRANCH, VERSION } from "../src/generate.mjs";
import { opening, intro } from "../src/banner.mjs";
import { upstreamCommit, sourceFor, SKILLS_CLI } from "../catalog/core/bin/lib/external.mjs";
import { normalize, loadManifest, conventions, MANIFEST_PATH } from "../catalog/core/bin/lib/manifest.mjs";
import { parseYaml } from "../catalog/core/bin/lib/yaml.mjs";
import { readText } from "../catalog/core/bin/lib/fsutil.mjs";
import { git, hasGit, isRepo, hasCommits, probeRemote, remoteHint, currentBranch } from "../catalog/core/bin/lib/git.mjs";

const IGNORABLE = new Set([".DS_Store", "Thumbs.db", "desktop.ini", ".git"]);

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--config" || a === "-c") out.config = argv[++i];
    else if (a === "--yes" || a === "-y") out.yes = true;
    else if (a === "--ask") out.ask = true;
    else if (a === "--help" || a === "-h") out.help = true;
    else if (a === "--version" || a === "-v") out.version = true;
    else out._.push(a);
  }
  return out;
}

class Stop extends Error {}
const stop = (msg) => { throw new Stop(msg); };

function which(cmd) {
  return spawnSync(process.platform === "win32" ? "where" : "which", [cmd], { stdio: "ignore" }).status === 0;
}

function preflight(say) {
  if (!hasGit()) stop("git is required and was not found on PATH. Install git and run again.");
  if (!which("npx")) stop(`npx is required to install the skills gourd needs (npx ${SKILLS_CLI}). It comes with npm; install Node.js and run again.`);
}

function checkDirectory(dir) {
  if (existsSync(join(dir, MANIFEST_PATH))) stop(`This folder already has a Bittergourd harness. Use \`.gourd/bin/gourd upgrade\` to refresh it.`);
  const extra = readdirSync(dir).filter((n) => !IGNORABLE.has(n));
  if (extra.length) stop(`Bittergourd starts in an empty folder, and this one has ${extra.length} item${extra.length > 1 ? "s" : ""} (${extra.slice(0, 5).join(", ")}${extra.length > 5 ? ", ..." : ""}). Run it in a new folder, or bring Bittergourd into this project with \`create-bittergourd adopt\`.`);
}

function prepareGit(dir, say) {
  if (!isRepo(dir)) {
    git(["init", "-b", "main"], dir);
    say("Initialized a git repo on main.");
    return;
  }
  if (hasCommits(dir)) stop("This folder is a git repo with commits already. For an existing project, run \`create-bittergourd adopt\` instead.");
  git(["symbolic-ref", "HEAD", "refs/heads/main"], dir);
}

function addRemote(dir, url) {
  const existing = git(["remote", "get-url", "origin"], dir, { allowFail: true });
  if (existing.ok) {
    if (existing.out !== url) stop(`origin is already ${existing.out}; it doesn't match ${url}.`);
    return;
  }
  git(["remote", "add", "origin", url], dir);
}

function summary(say, m) {
  say("\nSummary");
  say(`  Project:   ${m.project.name} (${m.project.slug})`);
  say(`  Remote:    ${m.remote || "none yet (add later with gourd remote <url>)"}`);
  say(`  CI:        ${m.ci === "github" ? "GitHub Actions runs gourd verify on every pull request" : "local only, in the git hooks"}`);
  say(`  Agents:    ${m.agents.join(", ")}`);
  for (const s of catalogOutsideSkills()) say(`  Skill:     ${s.name} from ${s.source.replace(/^https:\/\//, "")}, installed with npx skills (${s.needed_by} needs it)`);
  say("");
}

function verifySkeleton(dir, say) {
  const r = spawnSync(process.execPath, [join(dir, ".gourd/bin/gourd.mjs"), "verify"], { cwd: dir, encoding: "utf8" });
  say(r.stdout.trimEnd());
  if (r.status !== 0) stop(`The generated project failed \`gourd verify\`. This is a Bittergourd bug; please report it.\n${r.stderr}`);
}

function protectBranch(dir, say, ci) {
  const url = git(["remote", "get-url", "origin"], dir, { allowFail: true }).out;
  const m = /github\.com[:/]([^/]+)\/(.+?)(\.git)?$/.exec(url);
  if (!m) { say("Branch protection is only automated for GitHub remotes."); return; }
  const body = JSON.stringify({
    // The verify status check only exists when the GitHub workflow does.
    required_status_checks: ci === "github" ? { strict: true, contexts: ["verify"] } : null,
    enforce_admins: false,
    required_pull_request_reviews: { required_approving_review_count: 0 },
    restrictions: null,
    required_linear_history: true,
    allow_force_pushes: false,
    allow_deletions: false,
  });
  const r = spawnSync("gh", ["api", "-X", "PUT", `repos/${m[1]}/${m[2]}/branches/main/protection`, "--input", "-"], { input: body, encoding: "utf8" });
  say(r.status === 0 ? `Protected main: PRs required, linear history${ci === "github" ? ", verify must pass" : ""}.` : `Couldn't protect main: ${(r.stderr || "").trim()}`);
}

async function create(opts) {
  const dir = resolve(opts._[0] || ".");
  const interactive = !opts.config;
  const p = createPrompter();
  const say = p.say;
  try {
    say(opening({ version: VERSION }));
    if (interactive) say(intro({ color: Boolean(process.stdout.isTTY && !process.env.NO_COLOR) }));
    preflight(say);
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    checkDirectory(dir);

    let raw;
    if (interactive) {
      raw = await runWizard(p);
    } else {
      const text = readText(resolve(opts.config));
      if (text === null) stop(`Can't read ${opts.config}`);
      raw = parseYaml(text);
      if (raw.remote) {
        const probe = probeRemote(raw.remote);
        if (probe.state === "unreachable") stop(`Can't reach ${raw.remote}: ${probe.detail}\n${remoteHint(raw.remote)}`);
        if (probe.state === "has-refs") stop(`${raw.remote} already has commits or branches (${probe.detail}). Bittergourd starts from an empty remote and never force-pushes.`);
      }
    }
    const { manifest, errors } = normalize(raw);
    if (errors.length) stop(`The answers have problems:\n  - ${errors.join("\n  - ")}`);

    summary(say, manifest);
    if (interactive && !(await p.confirm("Create the project?"))) stop("Nothing was written.");

    // Skills from other repos are installed during generate; check they're reachable
    // first, so a network problem stops the wizard before anything is written.
    for (const s of catalogOutsideSkills()) {
      if (!upstreamCommit(sourceFor(s))) stop(`Can't reach ${sourceFor(s)} to install the ${s.name} skill, which ${s.needed_by} needs. Check your network and run again. Nothing was written.`);
    }

    prepareGit(dir, say);
    if (manifest.remote) addRemote(dir, manifest.remote);
    generate(dir, manifest, { hooks: true });
    say("Generated the harness, folders and starting docs. Git hooks are on: no commits on main, conventional commit messages, gates before push.\n");

    say("Day-1 check: gourd verify");
    verifySkeleton(dir, say);

    const message = `chore: scaffold project (bittergourd v${VERSION})`;
    say("");
    const commit = interactive ? await p.confirm(`Create the initial commit "${message}"?`) : raw.commit === true;
    let pushed = false;
    if (commit) {
      git(["add", "-A"], dir);
      // The one commit allowed on main: the user's own scaffold commit, made by this tool.
      git(["commit", "-q", "--no-verify", "-m", message], dir);
      say(`Committed: ${message}`);
      if (manifest.remote) {
        const push = interactive ? await p.confirm("Push it to origin/main?") : raw.push === true;
        if (push) {
          // --no-verify: the pre-push hook blocks pushes to main, and this is the one that's allowed.
          const r = git(["push", "--no-verify", "-u", "origin", "main"], dir, { allowFail: true });
          if (r.ok) { pushed = true; say("Pushed to origin/main."); }
          else say(`Push failed; run \`git push -u origin main\` yourself.\n  ${r.err}`);
        }
      }
    }

    if (pushed && which("gh") && /github\.com/.test(manifest.remote || "")) {
      const protect = interactive ? await p.confirm(`Protect main on GitHub (PRs required, linear history${manifest.ci === "github" ? ", verify must pass" : ""})?`) : raw.protect === true;
      if (protect) protectBranch(dir, say, manifest.ci);
    }

    say(`\nDone. Next:\n  cd ${opts._[0] || "."}\n  .gourd/bin/gourd doctor\n  Open your coding agent and describe the first task. It will branch, plan, and test first on its own.`);
  } finally {
    p.close();
  }
}

// Brownfield: bring Bittergourd into an existing project. The scan finds the
// conventions the project already keeps; gourd follows them, chains the
// project's own git hooks, and writes everything on a branch. The agent then
// reconciles the project's instructions with the gourd-adopt skill, and the
// adoption lands through a pull request like any other change.
async function adopt(opts) {
  const dir = resolve(opts._[1] || ".");
  const interactive = !opts.config;
  const p = createPrompter();
  const say = p.say;
  try {
    say(opening({ version: VERSION }));
    preflight(say);
    if (!isRepo(dir) || !hasCommits(dir)) stop(`${dir} isn't a git repository with history. adopt brings Bittergourd into an existing project; for a new one, run create-bittergourd in an empty folder.`);
    if (existsSync(join(dir, MANIFEST_PATH))) stop("This project already has Bittergourd. Use `.gourd/bin/gourd upgrade` to refresh it.");
    if (git(["status", "--porcelain", "--untracked-files=no"], dir).out) stop("This repository has uncommitted changes. Commit or stash them first, so the adoption is a change of its own.");
    const branchNow = currentBranch(dir);
    if (branchNow !== ADOPT_BRANCH && git(["rev-parse", "--verify", "-q", `refs/heads/${ADOPT_BRANCH}`], dir, { allowFail: true }).ok) {
      stop(`A branch named ${ADOPT_BRANCH} already exists. Switch to it and run adopt again, or delete it.`);
    }

    const found = scan(dir);
    say("  Found in this project:");
    say(`    ${found.instructions.length} agent instruction and process file${found.instructions.length === 1 ? "" : "s"}${found.instructions.length ? ` (${[...new Set(found.instructions.map((i) => i.path.split("/")[0]))].slice(0, 6).join(", ")})` : ""}`);
    say(`    ${found.history.commits} commits, ${found.history.merges} merges`);
    say("");

    let raw = { project: { name: found.name }, remote: found.remote, ci: "none", agents: found.agents, conventions: found.conventions, adopted: new Date().toISOString().slice(0, 10) };
    if (interactive) {
      say("  Bittergourd will follow this project's conventions and keep its rules. A few questions first.\n");
      raw.project = await askName(p, found.name);
      raw.ci = await askCi(p, found.remote);
      raw.agents = await askAgents(p, found.agents);
    } else {
      const text = readText(resolve(opts.config));
      if (text === null) stop(`Can't read ${opts.config}`);
      const given = parseYaml(text) || {};
      raw = { ...raw, ...given, conventions: { ...found.conventions, ...(given.conventions || {}) } };
    }
    const { manifest, errors } = normalize(raw);
    if (errors.length) stop(`The answers have problems:\n  - ${errors.join("\n  - ")}`);
    const c = conventions(manifest);

    say("\nSummary");
    say(`  Project:   ${manifest.project.name}`);
    say(`  Branch:    ${ADOPT_BRANCH} (the adoption lands through a pull request)`);
    say(`  Plans:     ${planPathFor(c, "<name>")}`);
    say(`  Decisions: ${c.adr_dir}/`);
    say(`  Docs:      ${c.current_state.join(", ")}`);
    say(`  Commits:   ${c.commits === "any" ? "the project's own style" : "Conventional Commits"}`);
    say(`  Hooks:     ${c.hooks_chain ? `the project's own (${c.hooks_chain}) run first, then gourd's` : "gourd's"}`);
    say(`  CI:        ${manifest.ci === "github" ? "GitHub Actions runs gourd verify on every pull request" : "local only, in the git hooks"}`);
    say(`  Agents:    ${manifest.agents.join(", ")}`);
    for (const s of catalogOutsideSkills()) say(`  Skill:     ${s.name} from ${s.source.replace(/^https:\/\//, "")}, installed with npx skills (${s.needed_by} needs it)`);
    say("  Your instruction files keep their text; gourd adds a short marked block to AGENTS.md and CLAUDE.md.");
    say("");
    if (interactive && !(await p.confirm(`Create ${ADOPT_BRANCH} and add Bittergourd?`))) stop("Nothing was written.");

    for (const s of catalogOutsideSkills()) {
      if (!upstreamCommit(sourceFor(s))) stop(`Can't reach ${sourceFor(s)} to install the ${s.name} skill, which ${s.needed_by} needs. Check your network and run again. Nothing was written.`);
    }

    if (branchNow !== ADOPT_BRANCH) git(["switch", "-c", ADOPT_BRANCH], dir);
    generate(dir, manifest, { hooks: true, scan: found });
    say(`Added Bittergourd on ${ADOPT_BRANCH}.${c.hooks_chain ? ` Your hooks in ${c.hooks_chain} still run, before gourd's.` : ""}\n`);

    say("Check: gourd verify");
    verifySkeleton(dir, say);

    const plan = planPathFor(c, "adopt-bittergourd");
    say(`\nNext:
  1. Open your coding agent here and say: "Adopt Bittergourd: follow the gourd-adopt skill and ${plan}."
     It reconciles your existing instructions with gourd's rules and asks you about every conflict.
  2. Review the changes, commit them on ${ADOPT_BRANCH} in your project's usual style, and open a pull request.
  3. After it's merged, everyone runs .gourd/bin/gourd sync once in their clone, to turn the hooks on.`);
  } finally {
    p.close();
  }
}

// Settings added after a project was set up are missing from its manifest.
// Read them from the project as it is, never from today's defaults, so an
// upgrade can't quietly change what the project does. Each new setting, or
// any breaking change, gets its line here.
function migrate(dir, raw) {
  const filled = [];
  const next = { ...raw };
  if (next.ci === undefined) {
    next.ci = existsSync(join(dir, ".github/workflows/gourd.yml")) ? "github" : "none";
    filled.push(`ci: ${next.ci} (new setting; ${next.ci === "github" ? "your GitHub workflow is kept" : "no GitHub workflow found"})`);
  }
  return { raw: next, filled };
}

function describe(m) {
  return {
    CI: m.ci === "github" ? "GitHub Actions" : "local only",
    Agents: m.agents.join(", "),
  };
}

async function upgrade(opts) {
  const dir = process.cwd();
  const stored = loadManifest(dir);
  if (!stored) stop("No .gourd/manifest.yaml here.");
  const from = stored.harness?.version;
  const { raw, filled } = migrate(dir, stored);
  const { manifest: current, errors, retired } = normalize(raw);
  if (errors.length) stop(`.gourd/manifest.yaml has problems:\n  - ${errors.join("\n  - ")}`);

  // In a terminal, upgrade is the wizard again with today's answers selected.
  // --yes, or no terminal (scripts, CI), keeps every answer.
  const ask = !opts.yes && (opts.ask || process.stdin.isTTY);
  const p = createPrompter();
  try {
    p.say(opening({ version: VERSION }));
    p.say(from === VERSION ? `  Refreshing ${current.project.name} at v${VERSION}.\n` : `  Upgrading ${current.project.name} from v${from || "?"} to v${VERSION}.\n`);
    if (filled.length) p.say(`  Filled in from the project:\n${filled.map((f) => `    ${f}`).join("\n")}\n`);
    if (retired.length) p.say(`  Bittergourd now covers the engineering process only. These settings are dropped from the manifest, and their skills, guides and stack files leave .gourd/: ${retired.join(", ")}. Your code and docs are not touched.\n`);

    let next = current;
    if (ask) {
      const a = await runUpgradeWizard(p, current);
      const out = normalize({ ...current, ci: a.ci, agents: a.agents });
      if (out.errors.length) stop(`Those answers have problems:\n  - ${out.errors.join("\n  - ")}`);
      next = out.manifest;
    }

    const before = describe(current), after = describe(next);
    const changes = Object.keys(after).filter((k) => before[k] !== after[k]);
    p.say("\nChanges");
    if (!changes.length) p.say("  None. The harness files are refreshed to this version.");
    for (const k of changes) p.say(`  ${k.padEnd(10)} ${before[k]}  →  ${after[k]}`);
    p.say("  Your docs, code and skills of your own are never touched.\n");
    if (ask && !(await p.confirm("Apply?"))) stop("Nothing was changed.");

    generate(dir, next, { hooks: true, log: (l) => p.say(`  ${l}`) });
    p.say(`\nHarness ${from === VERSION ? `refreshed at v${VERSION}` : `upgraded v${from} → v${VERSION}`}.`);
    if (changes.length) p.say("Review the starting docs (docs/wiki, docs/adr) for anything these changes make out of date; gourd-docs can do it.");
  } finally {
    p.close();
  }
}

const HELP = `create-bittergourd v${VERSION}

  create-bittergourd [dir]                   run the wizard in an empty folder
  create-bittergourd [dir] --config a.yaml   replay answers without prompts
  create-bittergourd upgrade                 the wizard again, with today's answers selected; then refresh
  create-bittergourd upgrade --yes           keep every answer and refresh the harness files
  create-bittergourd adopt [dir]             bring Bittergourd into an existing project, on a branch
  create-bittergourd adopt [dir] --config a.yaml   the same, with answers and conventions from a file
`;

const opts = parseArgs(process.argv.slice(2));
try {
  if (opts.help) process.stdout.write(HELP);
  else if (opts.version) console.log(VERSION);
  else if (opts._[0] === "upgrade") await upgrade(opts);
  else if (opts._[0] === "adopt") await adopt(opts);
  else await create(opts);
} catch (e) {
  if (e instanceof Stop || e.code === "REMOTE_NOT_EMPTY") {
    process.stderr.write(`\n${e.message}\n`);
    process.exit(1);
  }
  throw e;
}
