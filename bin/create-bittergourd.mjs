#!/usr/bin/env node
// create-bittergourd: turn an empty folder into a project that is production-ready
// on day 1 and set up for AI-assisted coding.
//
//   npx create-bittergourd [dir]                 interactive wizard
//   npx create-bittergourd [dir] --config a.yaml replay answers without prompts
//   npx create-bittergourd add <component> [name] [--config a.yaml]
//   npx create-bittergourd upgrade

import { resolve, join } from "node:path";
import { existsSync, mkdirSync, readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { createPrompter } from "../src/prompts.mjs";
import { runWizard, runUpgradeWizard, askRemote, askComponentFollowUps } from "../src/wizard.mjs";
import { generate, mergeExternalSkills, VERSION } from "../src/generate.mjs";
import { opening, intro } from "../src/banner.mjs";
import { upstreamCommit, sourceFor } from "../catalog/core/bin/lib/external.mjs";
import { kindLabel, analyticsLabel } from "../src/skeleton.mjs";
import { normalize, loadManifest, saveManifest, modulesFor, defaultAppId, COMPONENTS, MANIFEST_PATH } from "../catalog/core/bin/lib/manifest.mjs";
import { parseYaml } from "../catalog/core/bin/lib/yaml.mjs";
import { readText } from "../catalog/core/bin/lib/fsutil.mjs";
import { git, hasGit, isRepo, hasCommits, probeRemote, remoteHint } from "../catalog/core/bin/lib/git.mjs";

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
  const missing = [["node", "web and backend"], ["docker", "the local stack"], ["java", "Android builds"], ["maestro", "mobile E2E"]].filter(([c]) => !which(c));
  if (missing.length) {
    say(`  Not installed on this machine: ${missing.map(([c, w]) => `${c} (${w})`).join(", ")}.`);
    say("  That's fine for setup. `gourd doctor` checks again later.\n");
  }
}

function checkDirectory(dir) {
  if (existsSync(join(dir, MANIFEST_PATH))) stop(`This folder already has a Bittergourd harness. Use \`.gourd/bin/gourd add <component>\` to add to it, or \`.gourd/bin/gourd upgrade\` to refresh it.`);
  const extra = readdirSync(dir).filter((n) => !IGNORABLE.has(n));
  if (extra.length) stop(`Bittergourd starts in an empty folder, and this one has ${extra.length} item${extra.length > 1 ? "s" : ""} (${extra.slice(0, 5).join(", ")}${extra.length > 5 ? ", ..." : ""}). Run it in a new folder.`);
}

function prepareGit(dir, say) {
  if (!isRepo(dir)) {
    git(["init", "-b", "main"], dir);
    say("Initialized a git repo on main.");
    return;
  }
  if (hasCommits(dir)) stop("This folder is a git repo with commits already. Bittergourd needs a repo with no history.");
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
  for (const x of m.modules) say(`  Module:    ${x.name}: ${kindLabel(x.kind)} at ${x.path}/${x.database && x.database !== "none" ? `, ${x.database}` : ""}${x.app_id ? `, ${x.app_id}` : ""}`);
  say(`  Hosting:   ${m.hosting === "caddy" ? "self-hosted, Docker Compose + Caddy" : m.hosting === "none" ? "none for now" : m.hosting}`);
  say(`  CI:        ${m.ci === "github" ? "GitHub Actions runs gourd verify on every pull request" : "local only, in the git hooks"}`);
  say(`  Analytics: ${analyticsLabel(m)}`);
  say(`  Agents:    ${m.agents.join(", ")}`);
  for (const s of m.skills) say(`  Skill:     ${s.name} from ${s.source.replace(/^https:\/\//, "")}${s.required ? " (required)" : ""}`);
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

    manifest.skills = mergeExternalSkills(manifest.skills);
    summary(say, manifest);
    if (interactive && !(await p.confirm("Create the project?"))) stop("Nothing was written.");

    // Skills from other repos are fetched during generate; check they're reachable first,
    // so a network problem stops the wizard before anything is written.
    for (const s of manifest.skills) {
      if (!upstreamCommit({ ...s, source: sourceFor(s) })) stop(`Can't reach ${sourceFor(s)} to fetch the ${s.name} skill${s.required ? ", which every project needs" : ""}. Check your network and run again. Nothing was written.`);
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

async function add(opts) {
  const dir = process.cwd();
  const manifest = loadManifest(dir);
  if (!manifest) stop("No .gourd/manifest.yaml here. Run create-bittergourd in an empty folder first.");
  const [, component, name] = opts._;
  if (!COMPONENTS.includes(component)) stop(`usage: create-bittergourd add <${COMPONENTS.join("|")}> [name]`);
  const present = manifest.modules.some((m) => m.component === component);
  if (present && !name) stop(`This project already has a ${component} module. To add a second one, give it a name: gourd add ${component} <name>`);
  const instance = name || component;
  if (manifest.modules.some((m) => m.name === instance || m.path === `engineering/src/${instance}`)) stop(`A module named ${instance} already exists.`);

  const p = createPrompter();
  try {
    let follow;
    if (opts.config) {
      const raw = parseYaml(readText(resolve(opts.config), "") || "");
      follow = raw[component] || raw;
    } else {
      follow = await askComponentFollowUps(p, component, manifest.project.slug);
    }
    if (component === "mobile" && !follow.app_id) follow.app_id = defaultAppId(manifest.project.slug);
    const added = modulesFor(component, follow, instance);
    const { manifest: next, errors } = normalize({ ...manifest, modules: [...manifest.modules, ...added] });
    next.skills = mergeExternalSkills(next.skills);
    if (errors.length) stop(`Can't add ${component}:\n  - ${errors.join("\n  - ")}`);
    next.harness = manifest.harness;
    generate(dir, next, { hooks: true, log: (l) => p.say(`  ${l}`) });
    p.say(`\nAdded ${added.map((m) => `${m.name} (${kindLabel(m.kind)}) at ${m.path}/`).join(", ")}.`);
    p.say("Record the decision with the gourd-adr skill, and update docs/architecture/overview.md.");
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
  if (next.hosting === undefined) {
    next.hosting = existsSync(join(dir, ".gourd/providers/hosting/caddy")) ? "caddy" : "none";
    filled.push(`hosting: ${next.hosting} (read from the project)`);
  }
  return { raw: next, filled };
}

function describe(m) {
  return {
    Modules: m.modules.map((x) => `${x.name} (${kindLabel(x.kind)})`).join(", "),
    Hosting: m.hosting === "caddy" ? "self-hosted, Docker Compose + Caddy" : "none for now",
    CI: m.ci === "github" ? "GitHub Actions" : "local only",
    Analytics: analyticsLabel(m),
    Agents: m.agents.join(", "),
  };
}

async function upgrade(opts) {
  const dir = process.cwd();
  const stored = loadManifest(dir);
  if (!stored) stop("No .gourd/manifest.yaml here.");
  const from = stored.harness?.version;
  const { raw, filled } = migrate(dir, stored);
  const { manifest: current, errors } = normalize(raw);
  if (errors.length) stop(`.gourd/manifest.yaml has problems:\n  - ${errors.join("\n  - ")}`);

  // In a terminal, upgrade is the wizard again with today's answers selected.
  // --yes, or no terminal (scripts, CI), keeps every answer.
  const ask = !opts.yes && (opts.ask || process.stdin.isTTY);
  const p = createPrompter();
  try {
    p.say(opening({ version: VERSION }));
    p.say(from === VERSION ? `  Refreshing ${current.project.name} at v${VERSION}.\n` : `  Upgrading ${current.project.name} from v${from || "?"} to v${VERSION}.\n`);
    if (filled.length) p.say(`  Filled in from the project:\n${filled.map((f) => `    ${f}`).join("\n")}\n`);

    let next = current;
    if (ask) {
      const a = await runUpgradeWizard(p, current);
      const added = a.added.flatMap(({ component, follow }) => {
        if (component === "mobile" && !follow.app_id) follow.app_id = defaultAppId(current.project.slug);
        return modulesFor(component, follow, component);
      });
      const out = normalize({ ...current, modules: [...current.modules, ...added], hosting: a.hosting, ci: a.ci, analytics: a.analytics, agents: a.agents });
      if (out.errors.length) stop(`Those answers have problems:\n  - ${out.errors.join("\n  - ")}`);
      next = out.manifest;
    }
    next.skills = mergeExternalSkills(next.skills);

    const before = describe(current), after = describe(next);
    const changes = Object.keys(after).filter((k) => before[k] !== after[k]);
    p.say("\nChanges");
    if (!changes.length) p.say("  None. The harness files are refreshed to this version.");
    for (const k of changes) p.say(`  ${k.padEnd(10)} ${before[k]}  →  ${after[k]}`);
    p.say("  Your docs, code and .gourd/skills/local/ are never touched.\n");
    if (ask && !(await p.confirm("Apply?"))) stop("Nothing was changed.");

    generate(dir, next, { hooks: true, log: (l) => p.say(`  ${l}`) });
    p.say(`\nHarness ${from === VERSION ? `refreshed at v${VERSION}` : `upgraded v${from} → v${VERSION}`}.`);
    if (changes.includes("Modules")) p.say("New parts were added. Record the decision with the gourd-adr skill, and update docs/architecture/overview.md.");
    if (changes.length) p.say("Review the starting docs (docs/wiki, docs/adr) for anything these changes make out of date; gourd-docs can do it.");
  } finally {
    p.close();
  }
}

const HELP = `create-bittergourd v${VERSION}

  create-bittergourd [dir]                   run the wizard in an empty folder
  create-bittergourd [dir] --config a.yaml   replay answers without prompts
  create-bittergourd add <component> [name]  add web, backend or mobile to a project
  create-bittergourd upgrade                 the wizard again, with today's answers selected; then refresh
  create-bittergourd upgrade --yes           keep every answer and refresh the harness files
`;

const opts = parseArgs(process.argv.slice(2));
try {
  if (opts.help) process.stdout.write(HELP);
  else if (opts.version) console.log(VERSION);
  else if (opts._[0] === "add") await add(opts);
  else if (opts._[0] === "upgrade") await upgrade(opts);
  else await create(opts);
} catch (e) {
  if (e instanceof Stop || e.code === "REMOTE_NOT_EMPTY") {
    process.stderr.write(`\n${e.message}\n`);
    process.exit(1);
  }
  throw e;
}
