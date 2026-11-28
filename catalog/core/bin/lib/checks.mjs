// The gates behind `gourd verify`: plan, docs freshness, doc lint, tracking plan.
// Each check returns { name, status: "pass" | "fail" | "skip", details: [] }.

import { join } from "node:path";
import { existsSync, readdirSync, statSync } from "node:fs";
import { git, currentBranch, hasCommits, MAIN_BRANCHES } from "./git.mjs";
import { readText, listFiles } from "./fsutil.mjs";
import { parseFrontmatter } from "./frontmatter.mjs";
import { parseYaml } from "./yaml.mjs";

export const DOC_DIRS = ["docs/wiki/", "docs/architecture/", "docs/adr/"];
const CURRENT_STATE_DIRS = ["docs/wiki/", "docs/architecture/"];
const IGNORED_MODULE_FILES = ["README.md", "AGENTS.md"];

// "feat/notes-api" -> "notes-api". A branch without a type prefix maps to itself.
export function planSlug(branch) {
  return branch.includes("/") ? branch.split("/").slice(1).join("-") : branch;
}

export function planPath(branch) {
  return `docs/plans/${planSlug(branch)}.md`;
}

function lines(s) {
  return s ? s.split("\n").map((l) => l.trim()).filter(Boolean) : [];
}

// Files changed on this branch (vs its base) plus uncommitted work.
export function changedFiles(root) {
  const branch = currentBranch(root);
  const files = new Set();
  let base = process.env.GOURD_BASE || null;
  if (!base && hasCommits(root) && branch && !MAIN_BRANCHES.includes(branch)) {
    for (const main of MAIN_BRANCHES) {
      const r = git(["merge-base", "HEAD", main], root, { allowFail: true });
      if (r.ok) { base = r.out; break; }
    }
  }
  if (base) for (const f of lines(git(["diff", "--name-only", `${base}...HEAD`], root, { allowFail: true }).out)) files.add(f);
  if (hasCommits(root)) {
    const st = git(["status", "--porcelain", "-uall"], root, { allowFail: true }).out;
    for (const l of st.split("\n")) {
      if (!l.trim()) continue;
      const path = l.slice(3).split(" -> ").pop().replace(/^"|"$/g, "");
      files.add(path);
    }
  }
  return { branch, base, files: [...files].sort() };
}

function moduleChanges(manifest, files) {
  const out = [];
  for (const m of manifest.modules || []) {
    const prefix = m.path.replace(/\/$/, "") + "/";
    for (const f of files) {
      if (f.startsWith(prefix) && !IGNORED_MODULE_FILES.includes(f.slice(prefix.length))) out.push(f);
    }
  }
  return out;
}

export function planCheck(root, manifest, changes = changedFiles(root)) {
  const { branch, files } = changes;
  if (!branch) return { name: "plan", status: "skip", details: ["detached HEAD (CI): plan check runs on branches"] };
  if (MAIN_BRANCHES.includes(branch)) {
    const code = moduleChanges(manifest, files);
    return code.length
      ? { name: "plan", status: "fail", details: [`on ${branch} with code changes. Switch to a branch first: git switch -c feat/<slug>`] }
      : { name: "plan", status: "pass", details: [`on ${branch}, no code changes`] };
  }
  const plan = planPath(branch);
  if (existsSync(join(root, plan))) return { name: "plan", status: "pass", details: [plan] };
  const code = moduleChanges(manifest, files);
  if (!code.length) return { name: "plan", status: "pass", details: [`no code changes yet; write ${plan} before implementing`] };
  return { name: "plan", status: "fail", details: [`branch ${branch} changes code but has no plan. Write ${plan} (gourd-plan skill).`] };
}

export function docsCheck(root, manifest, changes = changedFiles(root)) {
  const details = [];
  let failed = false;
  const { branch, files } = changes;

  const code = moduleChanges(manifest, files);
  const docs = files.filter((f) => DOC_DIRS.some((d) => f.startsWith(d)));
  if (code.length && !docs.length) {
    const plan = branch ? planPath(branch) : null;
    const fm = plan ? parseFrontmatter(readText(join(root, plan), "")).data : {};
    if (fm.docs === "not-affected") {
      details.push(`code changed, docs marked not-affected in ${plan}`);
    } else {
      failed = true;
      details.push(`code changed (${code.length} file${code.length > 1 ? "s" : ""}, e.g. ${code[0]}) but nothing under docs/wiki, docs/architecture or docs/adr. Update the docs, or set "docs: not-affected" in the plan.`);
    }
  } else if (code.length) {
    details.push(`code and docs both changed (${docs.length} doc file${docs.length > 1 ? "s" : ""})`);
  }

  // Lint every doc, not just changed ones: the rules hold for the whole tree.
  for (const rel of listFiles(join(root, "docs")).map((f) => `docs/${f}`).filter((f) => f.endsWith(".md"))) {
    const text = readText(join(root, rel), "");
    const isCurrentState = CURRENT_STATE_DIRS.some((d) => rel.startsWith(d));
    let fence = null, fenceStart = 0, firstLine = null;
    text.split("\n").forEach((line, i) => {
      const t = line.trim();
      if (t.startsWith("```")) {
        if (fence === null) { fence = t.slice(3).trim(); fenceStart = i + 1; firstLine = null; }
        else {
          if (fence === "mermaid" && !MERMAID_START.test(firstLine || "")) {
            failed = true;
            details.push(`${rel}:${fenceStart}: mermaid block does not start with a diagram type (flowchart, sequenceDiagram, ...)`);
          }
          fence = null;
        }
        return;
      }
      if (fence !== null) { if (firstLine === null && t) firstLine = t; return; }
      if (isCurrentState) {
        const m = HISTORY.exec(line);
        if (m && !line.includes("gourd:allow-history")) {
          failed = true;
          details.push(`${rel}:${i + 1}: "${m[0]}" reads as history. Wiki and architecture docs describe the present; put the why in an ADR.`);
        }
      }
    });
    if (fence !== null) { failed = true; details.push(`${rel}:${fenceStart}: unclosed code fence`); }
  }

  if (!failed && !details.length) details.push("docs are consistent");
  return { name: "docs", status: failed ? "fail" : "pass", details };
}

const MERMAID_START = /^(flowchart|graph|sequenceDiagram|classDiagram|stateDiagram(-v2)?|erDiagram|journey|gantt|pie|gitGraph|mindmap|timeline|quadrantChart|requirementDiagram|C4Context|C4Container|C4Component|sankey-beta|xychart-beta|block-beta|architecture-beta)\b/;
const HISTORY = /\b(previously|we used to|used to be|no longer|was changed to|was replaced by|originally|formerly|in the past|until recently)\b/i;

const PROP_TYPES = ["string", "number", "integer", "boolean", "datetime", "enum"];
const EVENT_NAME = /^[a-z][a-z0-9]*(_[a-z0-9]+)+$/;
const TRACK_CALL = /\btrack\(\s*["'`]([A-Za-z0-9_.:-]+)["'`]/g;
const SKIP_DIRS = new Set(["node_modules", "build", "dist", ".gradle", ".next", "DerivedData", "Pods", ".git", "out", "coverage"]);

function sourceFiles(dir, acc = []) {
  if (!existsSync(dir)) return acc;
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) sourceFiles(full, acc);
    else if (/\.(ts|tsx|js|jsx|mjs|kt|kts|swift|java)$/.test(name) && st.size < 2_000_000) acc.push(full);
  }
  return acc;
}

export function analyticsCheck(root) {
  const rel = "docs/analytics/events.yaml";
  const text = readText(join(root, rel));
  if (text === null) return { name: "analytics", status: "fail", details: [`${rel} is missing; it is the tracking plan`] };
  let plan;
  try { plan = parseYaml(text) || {}; } catch (e) { return { name: "analytics", status: "fail", details: [`${rel}: ${e.message}`] }; }
  const details = [];
  const events = plan.events || [];
  const names = new Set();
  for (const [i, ev] of events.entries()) {
    const where = `${rel} event ${ev?.name || `#${i + 1}`}`;
    if (!ev?.name) { details.push(`${where}: missing name`); continue; }
    if (!EVENT_NAME.test(ev.name)) details.push(`${where}: name must be object_action in snake_case (e.g. list_created)`);
    if (names.has(ev.name)) details.push(`${where}: duplicate event`);
    names.add(ev.name);
    if (!ev.purpose) details.push(`${where}: missing purpose`);
    if (!ev.owner) details.push(`${where}: missing owner`);
    for (const p of ev.properties || []) {
      if (!p?.name) { details.push(`${where}: a property has no name`); continue; }
      if (!PROP_TYPES.includes(p.type)) details.push(`${where}.${p.name}: type must be one of ${PROP_TYPES.join(", ")}`);
      if (p.pii === true) details.push(`${where}.${p.name}: flagged as PII. Personal data must not be sent to analytics; drop it or hash it upstream and set pii: false.`);
      if (p.pii === undefined) details.push(`${where}.${p.name}: set pii: true or false explicitly`);
    }
  }
  // Every analytics.track("name") in code must be in the plan.
  const used = new Map();
  for (const file of sourceFiles(join(root, "engineering/src"))) {
    const src = readText(file, "");
    for (const m of src.matchAll(TRACK_CALL)) if (!used.has(m[1])) used.set(m[1], file.slice(root.length + 1));
  }
  for (const [name, file] of used) if (!names.has(name)) details.push(`${file}: tracks "${name}", which is not in ${rel}`);

  return details.length
    ? { name: "analytics", status: "fail", details }
    : { name: "analytics", status: "pass", details: [`${events.length} event${events.length === 1 ? "" : "s"} in plan, ${used.size} tracked in code`] };
}
