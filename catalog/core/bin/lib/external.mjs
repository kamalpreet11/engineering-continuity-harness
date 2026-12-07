// Outside skills: skills that live in their own repos and that a gourd skill
// depends on. Today that's humanizer, which gourd-docs requires.
//
// Bittergourd doesn't ship or copy them. The skills CLI (npx skills) installs
// them into the agents' own folders: .agents/skills/<name>/, which Codex,
// Cursor and Copilot read directly, with a link from .claude/skills/<name>.
// skills-lock.json pins each one to an upstream commit. `npx skills check`
// and `npx skills update` bring in what the author ships next.
//
// Skills a person installs for themselves are theirs; gourd never looks at them.

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { readText } from "./fsutil.mjs";
import { parseYaml } from "./yaml.mjs";

// Pinned, so a new release of the CLI can't change what setup does.
export const SKILLS_CLI = "skills@1.10.1";
export const REQUIRED_PATH = ".gourd/external-skills.yaml";
export const LOCK_PATH = "skills-lock.json";
export const SHARED_DIR = ".agents/skills";
// The skills CLI's names for the agents Bittergourd supports.
export const AGENT_IDS = { claude: "claude-code", codex: "codex", cursor: "cursor", copilot: "github-copilot" };
// Agents that don't read .agents/skills and get a link from their own folder.
export const LINKED_DIRS = { claude: ".claude/skills" };

export function requiredSkills(root) {
  const text = readText(join(root, REQUIRED_PATH));
  return text ? parseYaml(text).skills || [] : [];
}

export function readLock(root) {
  const text = readText(join(root, LOCK_PATH));
  if (!text) return null;
  try { return JSON.parse(text); } catch { return null; }
}

// Setup-time override, for mirrors and for the simulation:
// BITTERGOURD_SKILL_SOURCE_HUMANIZER=<git url>
export function sourceFor(skill) {
  return process.env[`BITTERGOURD_SKILL_SOURCE_${skill.name.toUpperCase().replace(/[^A-Z0-9]/g, "_")}`] || skill.source;
}

// "owner/repo" is GitHub shorthand, as the skills CLI writes it in the lock.
export function gitUrl(source) {
  return /^[\w.-]+\/[\w.-]+$/.test(source) ? `https://github.com/${source}` : source;
}

// Latest commit on the source's default branch, or null if it can't be reached.
export function upstreamCommit(source, timeout = 15000) {
  const r = spawnSync("git", ["ls-remote", gitUrl(source), "HEAD"], {
    encoding: "utf8", timeout,
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GIT_SSH_COMMAND: process.env.GIT_SSH_COMMAND || "ssh -o BatchMode=yes" },
  });
  if (r.status !== 0 || !r.stdout.trim()) return null;
  return r.stdout.trim().split(/\s+/)[0];
}

// What's wrong with the outside skills in this project, as a list of problems.
export function outsideProblems(root, agents = []) {
  const problems = [];
  const lock = readLock(root);
  for (const s of requiredSkills(root)) {
    const why = s.needed_by ? ` (${s.needed_by} needs it)` : "";
    if (!lock?.skills?.[s.name]) { problems.push(`${LOCK_PATH}: no entry for the ${s.name} skill${why}. Run \`npx ${SKILLS_CLI} add ${s.source} --skill ${s.name}\`.`); continue; }
    if (!existsSync(join(root, SHARED_DIR, s.name, "SKILL.md"))) { problems.push(`${SHARED_DIR}/${s.name}: the ${s.name} skill${why} is missing. Run \`npx ${SKILLS_CLI} install\`.`); continue; }
    for (const a of agents) {
      const dir = LINKED_DIRS[a];
      if (dir && !existsSync(join(root, dir, s.name, "SKILL.md"))) problems.push(`${dir}/${s.name}: ${a} can't see the ${s.name} skill. Run \`npx ${SKILLS_CLI} install -a ${AGENT_IDS[a]}\`.`);
    }
  }
  return problems;
}

function skillsCli(root, args) {
  const r = spawnSync("npx", ["--yes", SKILLS_CLI, ...args], {
    cwd: root, encoding: "utf8", timeout: 300000, shell: process.platform === "win32",
    env: { ...process.env, DO_NOT_TRACK: "1", DISABLE_TELEMETRY: "1", GIT_TERMINAL_PROMPT: "0" },
  });
  const out = `${r.stdout || ""}${r.stderr || ""}`.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "");
  return { ok: r.status === 0, out: out.trim() || (r.error ? String(r.error.message) : "") };
}

function tail(text, n = 12) {
  return text.split("\n").filter((l) => l.trim()).slice(-n).join("\n");
}

// Install every required outside skill that isn't in the project yet, then
// make sure each selected agent can see it. A skill already in the lock is
// restored at its pinned commit, never moved, so setup, upgrade and sync don't
// change what's pinned; only `npx skills update` does.
export function installOutsideSkills(root, agents = [], log = () => {}) {
  // "universal" is the skills CLI's name for the shared .agents/skills/ folder.
  // Always include it, so there's one real copy there and the others link to it.
  const ids = ["universal", ...new Set(agents.map((a) => AGENT_IDS[a]).filter(Boolean))];
  const restore = requiredSkills(root).filter((s) => readLock(root)?.skills?.[s.name] && !existsSync(join(root, SHARED_DIR, s.name, "SKILL.md")));
  if (restore.length) {
    const r = skillsCli(root, ["install", "-a", ...ids, "--frozen-lockfile", "-y"]);
    if (!r.ok) throw new Error(`Couldn't restore ${restore.map((s) => s.name).join(", ")} from ${LOCK_PATH} with npx ${SKILLS_CLI}.\n${tail(r.out)}`);
    for (const s of restore) log(`restored: ${SHARED_DIR}/${s.name} at the commit pinned in ${LOCK_PATH} (npx skills)`);
  }
  for (const s of requiredSkills(root)) {
    const lock = readLock(root);
    if (lock?.skills?.[s.name]) continue;
    const source = sourceFor(s);
    const r = skillsCli(root, ["add", source, "--skill", s.name, "-a", ...ids, "-y"]);
    if (!r.ok || !existsSync(join(root, SHARED_DIR, s.name, "SKILL.md"))) {
      throw new Error(`Couldn't install the ${s.name} skill from ${source} with npx ${SKILLS_CLI}.\n${tail(r.out)}`);
    }
    const commit = readLock(root)?.skills?.[s.name]?.commit;
    log(`installed: ${SHARED_DIR}/${s.name} from ${s.source}${commit ? ` @ ${commit.slice(0, 7)}` : ""} (npx skills)`);
  }
  // An agent added later, or a link someone deleted: restore links from the lock.
  const unlinked = agents.filter((a) => LINKED_DIRS[a] && requiredSkills(root).some((s) => !existsSync(join(root, LINKED_DIRS[a], s.name, "SKILL.md"))));
  if (unlinked.length) {
    const r = skillsCli(root, ["install", "-a", ...unlinked.map((a) => AGENT_IDS[a]), "--frozen-lockfile", "-y"]);
    if (!r.ok) throw new Error(`Couldn't link the outside skills for ${unlinked.join(", ")} with npx ${SKILLS_CLI}.\n${tail(r.out)}`);
    for (const a of unlinked) log(`linked: ${LINKED_DIRS[a]} (npx skills)`);
  }
}
