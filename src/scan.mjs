// Reads an existing repository before Bittergourd is installed into it: its
// name, remote, history and which coding agents it already has files for.
// Nothing is written. The move itself is the agent's job (gourd-adopt).

import { existsSync, statSync } from "node:fs";
import { join, basename } from "node:path";
import { git } from "../catalog/core/bin/lib/git.mjs";

const isDir = (p) => { try { return statSync(p).isDirectory(); } catch { return false; } };

export function scan(root) {
  const agents = [];
  if (existsSync(join(root, "CLAUDE.md")) || isDir(join(root, ".claude"))) agents.push("claude");
  if (existsSync(join(root, "AGENTS.md")) || isDir(join(root, ".codex")) || isDir(join(root, ".agents"))) agents.push("codex");
  if (isDir(join(root, ".cursor")) || existsSync(join(root, ".cursorrules"))) agents.push("cursor");
  if (existsSync(join(root, ".github/copilot-instructions.md")) || isDir(join(root, ".github/instructions"))) agents.push("copilot");
  return {
    name: basename(root),
    remote: git(["remote", "get-url", "origin"], root, { allowFail: true }).out || null,
    commits: Number(git(["rev-list", "--count", "HEAD"], root, { allowFail: true }).out || 0),
    agents: agents.length ? agents : ["claude"],
  };
}
