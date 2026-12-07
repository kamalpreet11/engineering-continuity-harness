// `gourd doctor`: is this machine and this repo ready for the harness?
// Missing tools are warnings (the project still works); broken wiring is a failure.

import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { existsSync, readdirSync } from "node:fs";
import { readText } from "./fsutil.mjs";
import { parseFrontmatter } from "./frontmatter.mjs";
import { upstreamCommit, requiredSkills, readLock, SKILLS_CLI, SHARED_DIR } from "./external.mjs";
import { sync } from "./sync.mjs";
import { isRepo } from "./git.mjs";

const STALE_DAYS = 180;

function which(cmd) {
  const r = spawnSync(process.platform === "win32" ? "where" : "which", [cmd], { encoding: "utf8" });
  return r.status === 0 ? r.stdout.trim().split("\n")[0] : null;
}

function version(cmd, args = ["--version"]) {
  const r = spawnSync(cmd, args, { encoding: "utf8", timeout: 15000 });
  return ((r.stdout || "") + (r.stderr || "")).trim().split("\n")[0];
}

export function doctor(root, manifest) {
  const items = [];
  const add = (status, what, detail) => items.push({ status, what, detail });
  which("git") ? add("ok", "git", version("git")) : add("fail", "git", "required");
  const nodeMajor = Number(process.versions.node.split(".")[0]);
  add(nodeMajor >= 18 ? "ok" : "fail", "node", `v${process.versions.node}${nodeMajor >= 18 ? "" : " (need 18+)"}`);

  which("npx") ? add("ok", "npx", version("npx")) : add("warn", "npx", "not found; needed to install and update humanizer (npx skills)");
  if (which("gh")) add("ok", "gh", "available for PRs and branch protection");
  else add("warn", "gh", "not found; landing through PRs is manual");

  // Repo wiring.
  if (!isRepo(root)) add("fail", "git repo", "not a git repository");
  const { problems } = sync(root, { check: true });
  problems.length ? problems.forEach((p) => add("fail", "wiring", p)) : add("ok", "wiring", "AGENTS.md, adapters, skill links and git hooks are in place");

  // Guide freshness.
  const guides = join(root, ".gourd/guides");
  if (existsSync(guides)) {
    for (const name of readdirSync(guides).filter((n) => n.endsWith(".md")).sort()) {
      const fm = parseFrontmatter(readText(join(guides, name), "")).data;
      if (!fm.last_verified) continue;
      const age = Math.floor((Date.now() - Date.parse(fm.last_verified)) / 86400000);
      if (age > STALE_DAYS) add("warn", `guide ${name}`, `last verified ${fm.last_verified} (${age} days ago); run \`gourd upgrade\``);
      else if (fm.status && fm.status !== "verified") add("info", `guide ${name}`, `status: ${fm.status}`);
    }
  }

  // Outside skills a gourd skill needs: installed, and current with upstream?
  // Missing ones already show under wiring.
  const lock = readLock(root);
  for (const skill of requiredSkills(root)) {
    const entry = lock?.skills?.[skill.name];
    if (!entry || !existsSync(join(root, SHARED_DIR, skill.name, "SKILL.md"))) continue;
    const source = entry.sourceUrl || entry.source || skill.source;
    const pinned = String(entry.commit || "").slice(0, 7) || "unpinned";
    const head = entry.commit ? upstreamCommit(source, 8000) : null;
    if (!entry.commit) add("warn", `skill ${skill.name}`, `no commit in skills-lock.json; run \`npx ${SKILLS_CLI} update ${skill.name}\``);
    else if (!head) add("warn", `skill ${skill.name}`, `@ ${pinned}; can't reach ${source} to check for updates`);
    else if (head !== entry.commit) add("warn", `skill ${skill.name}`, `update available (${pinned} → ${head.slice(0, 7)}); run \`npx ${SKILLS_CLI} update ${skill.name}\`, review the diff and commit it`);
    else add("ok", `skill ${skill.name}`, `@ ${pinned}, current with ${source}`);
  }

  add("info", "harness", `bittergourd ${manifest.harness?.version || "unknown"}`);
  return items;
}
