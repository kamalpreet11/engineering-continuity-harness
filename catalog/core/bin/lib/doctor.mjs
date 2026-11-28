// `gourd doctor`: is this machine and this repo ready for the harness?
// Missing tools are warnings (the project still works); broken wiring is a failure.

import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { existsSync, readdirSync } from "node:fs";
import { readText } from "./fsutil.mjs";
import { parseFrontmatter } from "./frontmatter.mjs";
import { upstreamCommit, sourceFor } from "./external.mjs";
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
  const comps = new Set(manifest.modules.map((m) => m.component));
  const kinds = new Set(manifest.modules.map((m) => m.kind));

  which("git") ? add("ok", "git", version("git")) : add("fail", "git", "required");
  const nodeMajor = Number(process.versions.node.split(".")[0]);
  add(nodeMajor >= 18 ? "ok" : "fail", "node", `v${process.versions.node}${nodeMajor >= 18 ? "" : " (need 18+)"}`);

  const want = (cmd, why, args) => (which(cmd) ? add("ok", cmd, version(cmd, args)) : add("warn", cmd, `not found; needed ${why}`));
  if (comps.has("web") || comps.has("backend")) want("npm", "to build the web and backend modules");
  if (manifest.modules.some((m) => m.database === "postgres") || manifest.hosting === "caddy") want("docker", "for the local stack and the Caddy hosting target");
  if (kinds.has("mobile-android") || kinds.has("mobile-kmp")) {
    want("java", "to build Android", ["-version"]);
    const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
    sdk && existsSync(sdk) ? add("ok", "android sdk", sdk) : add("warn", "android sdk", "ANDROID_HOME is not set");
    const emulator = which("emulator") || (sdk && existsSync(join(sdk, "emulator/emulator")) ? join(sdk, "emulator/emulator") : null);
    if (emulator) {
      const r = spawnSync(emulator, ["-accel-check"], { encoding: "utf8", timeout: 20000 });
      const out = (r.stdout || "") + (r.stderr || "");
      /is installed and usable|accel/i.test(out) && r.status === 0
        ? add("ok", "emulator acceleration", out.trim().split("\n").pop())
        : add("warn", "emulator acceleration", "emulator -accel-check failed; headless E2E will be slow or hang");
    } else add("warn", "emulator", "not found; needed for gourd e2e mobile");
  }
  if (kinds.has("mobile-ios") || (kinds.has("mobile-kmp") && manifest.modules.some((m) => m.platforms?.includes("ios")))) {
    process.platform === "darwin" ? want("xcodebuild", "to build iOS", ["-version"]) : add("warn", "xcodebuild", "iOS builds need macOS");
  }
  if (comps.has("mobile")) want("maestro", "for mobile E2E");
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

  // Skills from other repos: present, and current with upstream?
  for (const skill of manifest.skills || []) {
    const pinned = String(skill.commit || "").slice(0, 7);
    if (!existsSync(join(root, ".gourd/skills", skill.name, "SKILL.md"))) { add("fail", `skill ${skill.name}`, "missing; run gourd skills restore"); continue; }
    const head = upstreamCommit({ ...skill, source: sourceFor(skill) }, 8000);
    if (!head) add("warn", `skill ${skill.name}`, `${pinned}; can't reach ${skill.source} to check for updates`);
    else if (head !== skill.commit) add("warn", `skill ${skill.name}`, `update available (${pinned} → ${head.slice(0, 7)}); run gourd skills update ${skill.name}`);
    else add("ok", `skill ${skill.name}`, `${skill.version ? `v${skill.version} ` : ""}@ ${pinned}, current with ${skill.source}`);
  }

  add("info", "harness", `bittergourd ${manifest.harness?.version || "unknown"}`);
  return items;
}
