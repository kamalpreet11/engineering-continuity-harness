// The plan lifecycle. Every plan says where it stands in its frontmatter:
// created while the work is live, then implemented, superseded or rejected.
// A resolved plan is history and is never edited again.

import { join } from "node:path";
import { existsSync } from "node:fs";
import { LAYOUT } from "./manifest.mjs";
import { parseFrontmatter } from "./frontmatter.mjs";
import { readText } from "./fsutil.mjs";

export const PLAN_STATUSES = ["created", "implemented", "superseded", "rejected"];
export const RESOLVED_STATUSES = ["implemented", "superseded", "rejected"];

// A plan is a Markdown file directly in the plans folder, other than its README.
export function isPlanFile(rel) {
  const prefix = `${LAYOUT.plans_dir}/`;
  if (!rel.startsWith(prefix)) return false;
  const name = rel.slice(prefix.length);
  return !name.includes("/") && name.endsWith(".md") && !/^readme\.md$/i.test(name);
}

export function planStatus(text) {
  return String(parseFrontmatter(text).data.status ?? "").trim();
}

// The checkboxes under the "Acceptance criteria" heading, up to the next heading.
// Boxes anywhere else in the plan don't count.
export function acceptanceCriteria(body) {
  let inSection = false, fence = false, ticked = 0, unticked = 0;
  for (const line of body.split("\n")) {
    if (/^\s*```/.test(line)) { fence = !fence; continue; }
    if (fence) continue;
    const heading = /^#{1,6}\s+(.*?)\s*#*\s*$/.exec(line);
    if (heading) { inSection = /^acceptance criteria$/i.test(heading[1]); continue; }
    if (!inSection) continue;
    const box = /^\s*[-*+]\s+\[([ xX])\]\s/.exec(line);
    if (box) box[1] === " " ? unticked++ : ticked++;
  }
  return { ticked, unticked };
}

// "share-v2", "share-v2.md" or "docs/plans/share-v2.md" -> "docs/plans/share-v2.md".
function planRef(ref) {
  let rel = ref.replace(/^\.\//, "");
  if (!rel.startsWith(`${LAYOUT.plans_dir}/`)) rel = `${LAYOUT.plans_dir}/${rel}`;
  return rel.endsWith(".md") ? rel : `${rel}.md`;
}

const STATUS_LIST = "created, implemented, superseded or rejected";

// Every plan in the folder, touched or not, has one of the four statuses.
export function statusProblem(rel, text) {
  const status = planStatus(text);
  if (!status) return `${rel} has no status. Add "status: created" to its frontmatter, or the status its work has reached (${STATUS_LIST}).`;
  if (!PLAN_STATUSES.includes(status)) return `${rel} has unknown status "${status}". Use ${STATUS_LIST}.`;
  return null;
}

// What is wrong with one plan the branch touches, as messages for `gourd verify`:
// a valid status, and everything that status needs.
export function planProblems(root, rel, text) {
  const missing = statusProblem(rel, text);
  if (missing) return [missing];
  const { data, body } = parseFrontmatter(text);
  const status = String(data.status ?? "").trim();

  if (status === "implemented") {
    const { ticked, unticked } = acceptanceCriteria(body);
    if (!ticked && !unticked) return [`${rel} is implemented but has no acceptance criteria. List them as "- [x]" boxes under "## Acceptance criteria".`];
    if (unticked) return [`${rel} is implemented with ${unticked} acceptance ${unticked > 1 ? "criteria" : "criterion"} unticked. Meet each one and tick it, or set the status back to created.`];
  }
  if (status === "superseded") {
    const by = String(data.superseded_by ?? "").trim();
    if (!by) return [`${rel} is superseded without "superseded_by". Name the plan that replaces it.`];
    const target = planRef(by);
    if (target === rel || !existsSync(join(root, target))) return [`${rel} says superseded_by: ${by}, which doesn't exist in ${LAYOUT.plans_dir}/. Write the new plan first.`];
  }
  if (status === "rejected" && !String(data.rejected_reason ?? "").trim()) {
    return [`${rel} is rejected without a "rejected_reason". Say in one sentence why the work was dropped.`];
  }
  return [];
}

// A plan resolved on the base branch is locked: this branch may not change or delete it.
// baseText is the plan as the base has it (null if it isn't there), text as the branch has it.
export function lockProblem(rel, baseText, text) {
  if (baseText === null || text === baseText) return null;
  const status = planStatus(baseText);
  if (!RESOLVED_STATUSES.includes(status)) return null;
  return `${rel} is ${status} on the base branch and locked, but this branch ${text === null ? "deletes" : "changes"} it. Restore it (git checkout <base> -- ${rel}) and write a new plan for new work.`;
}

// For the agent guard: the status of a plan file on disk, or "" when it isn't one.
export function statusOnDisk(root, rel) {
  if (!isPlanFile(rel)) return "";
  const abs = join(root, rel);
  return existsSync(abs) ? planStatus(readText(abs, "")) : "";
}
