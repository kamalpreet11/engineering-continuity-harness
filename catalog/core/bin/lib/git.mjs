// Thin wrappers over the git CLI.

import { execFileSync, spawnSync } from "node:child_process";
import { resolve } from "node:path";

export function git(args, cwd, { allowFail = false, env } = {}) {
  const r = spawnSync("git", args, { cwd, encoding: "utf8", env: env ? { ...process.env, ...env } : process.env });
  if (r.status !== 0 && !allowFail) {
    throw new Error(`git ${args.join(" ")} failed: ${(r.stderr || r.stdout || "").trim()}`);
  }
  // out is trimmed for convenience; raw keeps leading spaces, which porcelain formats depend on.
  return { ok: r.status === 0, out: (r.stdout || "").trim(), raw: r.stdout || "", err: (r.stderr || "").trim() };
}

export function hasGit() {
  try {
    execFileSync("git", ["--version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

export function isRepo(cwd) {
  return git(["rev-parse", "--git-dir"], cwd, { allowFail: true }).ok;
}

// Works before the first commit, unlike rev-parse HEAD.
export function currentBranch(cwd) {
  return git(["symbolic-ref", "--short", "HEAD"], cwd, { allowFail: true }).out;
}

export function hasCommits(cwd) {
  return git(["rev-parse", "--verify", "--quiet", "HEAD"], cwd, { allowFail: true }).ok;
}

// Repo root in the same path space as cwd (see the old continuity-harness note:
// --show-toplevel canonicalizes symlinks such as /tmp on macOS).
export function repoRoot(cwd) {
  const r = git(["rev-parse", "--show-cdup"], cwd, { allowFail: true });
  return r.ok ? resolve(cwd, r.out || ".") : cwd;
}

export const MAIN_BRANCHES = ["main", "master"];

// Checks a remote without touching the local repo.
// Returns { state: "empty" | "has-refs" | "unreachable", detail }.
export function probeRemote(url) {
  const r = spawnSync("git", ["ls-remote", url], {
    encoding: "utf8",
    timeout: 20000,
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GIT_SSH_COMMAND: process.env.GIT_SSH_COMMAND || "ssh -o BatchMode=yes" },
  });
  if (r.status !== 0) return { state: "unreachable", detail: (r.stderr || "").trim().split("\n").pop() };
  const refs = (r.stdout || "").trim();
  return refs ? { state: "has-refs", detail: refs.split("\n").length + " refs" } : { state: "empty", detail: "" };
}

export function remoteHint(url) {
  if (/^git@|^ssh:/.test(url)) return "For SSH URLs, check that your key is loaded (ssh -T git@github.com) and has access to the repo.";
  return "For HTTPS URLs, check the address and that your credential helper or token can read the repo.";
}
