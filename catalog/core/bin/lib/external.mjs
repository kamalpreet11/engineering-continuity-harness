// External skills: skills that live in their own git repos (humanizer, ...).
// The wizard fetches them into the project at setup, pins the commit in the
// manifest, and `gourd skills update` pulls newer commits later. The files are
// committed in the project, so clones, CI and every agent see them without
// extra steps.

import { spawnSync } from "node:child_process";
import { mkdtempSync, existsSync, statSync, cpSync, rmSync, renameSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { readText, ensureDir } from "./fsutil.mjs";
import { parseFrontmatter } from "./frontmatter.mjs";

export const DEFAULT_FILES = ["SKILL.md", "LICENSE"];

function git(args, cwd, timeout = 60000) {
  const r = spawnSync("git", args, {
    cwd, encoding: "utf8", timeout,
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GIT_SSH_COMMAND: process.env.GIT_SSH_COMMAND || "ssh -o BatchMode=yes" },
  });
  return { ok: r.status === 0, out: (r.stdout || "").trim(), err: (r.stderr || "").trim() || (r.error ? String(r.error.message) : "") };
}

// Setup-time override, for mirrors and for the simulation:
// BITTERGOURD_SKILL_SOURCE_HUMANIZER=<url>
export function sourceFor(skill) {
  return process.env[`BITTERGOURD_SKILL_SOURCE_${skill.name.toUpperCase().replace(/[^A-Z0-9]/g, "_")}`] || skill.source;
}

// Latest commit on the skill's ref, or null if the remote can't be reached.
export function upstreamCommit(skill, timeout = 15000) {
  const ref = skill.ref || "HEAD";
  const r = git(["ls-remote", skill.source, ref], undefined, timeout);
  if (!r.ok || !r.out) return null;
  const lines = r.out.split("\n").map((l) => l.split(/\s+/));
  const exact = lines.find(([, name]) => name === `refs/heads/${ref}` || name === `refs/tags/${ref}` || name === ref);
  return (exact || lines[0])[0];
}

// Fetch the skill's files at its ref (or at `commit`) into `dest`, replacing
// what's there. Returns { commit, version }. Throws with a readable message.
export function fetchSkill(skill, dest, { commit } = {}) {
  const tmp = mkdtempSync(join(tmpdir(), `gourd-skill-${skill.name}-`));
  try {
    if (!git(["init", "-q"], tmp).ok) throw new Error("git init failed");
    const want = commit || skill.ref || "HEAD";
    let target = "FETCH_HEAD";
    let f = git(["fetch", "-q", "--depth", "1", skill.source, want], tmp);
    if (!f.ok && commit) { f = git(["fetch", "-q", skill.source, skill.ref || "HEAD"], tmp); target = commit; } // servers that refuse fetch-by-SHA
    if (!f.ok) throw new Error(`can't fetch ${skill.name} from ${skill.source}: ${f.err.split("\n").pop()}`);
    if (!git(["checkout", "-q", target], tmp).ok) throw new Error(`can't check out ${skill.name} at ${want}`);
    const head = git(["rev-parse", "HEAD"], tmp).out;
    const base = skill.path ? join(tmp, skill.path) : tmp;
    if (!existsSync(join(base, "SKILL.md"))) throw new Error(`${skill.source} has no SKILL.md${skill.path ? ` in ${skill.path}` : ""}`);

    const staging = `${dest}.gourd-new`;
    rmSync(staging, { recursive: true, force: true });
    ensureDir(staging);
    for (const file of skill.files || DEFAULT_FILES) {
      const from = join(base, file);
      if (!existsSync(from)) { if (file === "SKILL.md") throw new Error("SKILL.md missing"); continue; }
      ensureDir(dirname(join(staging, file)));
      cpSync(from, join(staging, file), { recursive: statSync(from).isDirectory() });
    }
    rmSync(dest, { recursive: true, force: true });
    ensureDir(dirname(dest));
    renameSync(staging, dest);
    const version = parseFrontmatter(readText(join(dest, "SKILL.md"), "")).data?.metadata?.version ?? null;
    return { commit: head, version };
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
