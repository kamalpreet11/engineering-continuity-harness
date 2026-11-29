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
// In CI the checkout is a detached commit, so the branch name (and with it the plan)
// comes from the environment: GOURD_BRANCH, or GitHub's GITHUB_HEAD_REF on pull requests.
export function workBranch(root) {
  return currentBranch(root) || process.env.GOURD_BRANCH || process.env.GITHUB_HEAD_REF || "";
}

export function changedFiles(root) {
  const branch = workBranch(root);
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
    // raw, not out: trimming would eat the leading space of " M path" and shift the path by one character.
    const st = git(["status", "--porcelain", "-uall"], root, { allowFail: true }).raw;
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

// Test sources across the stacks Bittergourd supports.
const TEST_PATH = /(^|\/)(test|tests|__tests__|src\/(test|androidTest|commonTest|androidUnitTest|androidHostTest|iosTest|jvmTest|testFixtures)|[A-Za-z0-9]+Tests)\/|\.(test|spec)\.[cm]?[jt]sx?$|(Test|Tests|Spec)\.(kt|kts|java|swift)$/;
export const isTestPath = (f) => TEST_PATH.test(f);

// Tests first for every code change, UI or not: a change that touches module code must
// touch tests too (unit, integration or end-to-end), unless the plan explains why not.
export function testsCheck(root, manifest, changes = changedFiles(root)) {
  const { branch, files } = changes;
  const changed = moduleChanges(manifest, files);
  const code = changed.filter((f) => !isTestPath(f));
  const tests = [...changed.filter(isTestPath), ...files.filter((f) => f.startsWith("engineering/e2e/") && !f.endsWith("README.md"))];
  if (!code.length) return { name: "tests", status: "pass", details: ["no code changes"] };
  if (tests.length) return { name: "tests", status: "pass", details: [`${code.length} code file${code.length > 1 ? "s" : ""} changed with ${tests.length} test file${tests.length > 1 ? "s" : ""}`] };
  const plan = branch && !MAIN_BRANCHES.includes(branch) ? planPath(branch) : null;
  const fm = plan ? parseFrontmatter(readText(join(root, plan), "")).data : {};
  if (fm.tests === "not-affected") {
    const reason = String(fm.tests_reason || "").trim();
    return reason
      ? { name: "tests", status: "pass", details: [`code changed without tests; ${plan} says: ${reason}`] }
      : { name: "tests", status: "fail", details: [`${plan} sets "tests: not-affected" without a tests_reason. Say in one sentence why no test can show this change, or write the test.`] };
  }
  return {
    name: "tests",
    status: "fail",
    details: [`code changed (${code.length} file${code.length > 1 ? "s" : ""}, e.g. ${code[0]}) but no tests did. Every code change starts with a failing test, UI or not (gourd-tdd). If no test can show the change (a pure rename, build config), set "tests: not-affected" and a tests_reason in the plan.`],
  };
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

  const code = moduleChanges(manifest, files).filter((f) => !isTestPath(f));   // test-only changes don't need doc updates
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

// ---- Kotlin mobile architecture rules ----
// ViewModels never touch the data layer: they depend on use cases only.
// Checked in source, so it works before Gradle is set up and on every platform.

export const KOTLIN_MOBILE_KINDS = ["mobile-android", "mobile-kmp"];
const DATA_LAYER_TYPE = /\b([A-Z]\w*(?:Repository|DataSource|Dao))\b/;
const TEST_DIR = /\/src\/(test|androidTest|commonTest|androidUnitTest|androidHostTest|iosTest|jvmTest|testFixtures)\//;

function kotlinFiles(dir, acc = []) {
  if (!existsSync(dir)) return acc;
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) kotlinFiles(full, acc);
    else if (name.endsWith(".kt") && st.size < 2_000_000) acc.push(full);
  }
  return acc;
}

function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " ")).replace(/\/\/[^\n]*/g, "");
}

// The text inside the parentheses that start at `open`.
function parenBody(src, open) {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === "(") depth++;
    else if (src[i] === ")" && --depth === 0) return src.slice(open + 1, i);
  }
  return src.slice(open + 1);
}

const lineOf = (src, index) => src.slice(0, index).split("\n").length;

export function viewModelViolations(file, source) {
  const src = stripComments(source);
  const found = [];
  const classRe = /\bclass\s+(\w*ViewModel)\b/g;
  let m;
  let hasViewModel = false;
  while ((m = classRe.exec(src))) {
    hasViewModel = true;
    const name = m[1];
    // Primary constructor: the first "(" after the class name, before the class body or supertype list ends.
    const after = src.slice(m.index + m[0].length);
    const ctor = /^\s*(?:@\w+(?:\([^)]*\))?\s*)*(?:(?:internal|private|public|protected)\s+)?(?:constructor\s*)?\(/.exec(after);
    if (ctor) {
      const open = m.index + m[0].length + ctor[0].length - 1;
      const params = parenBody(src, open);
      for (const p of params.split(",")) {
        const t = DATA_LAYER_TYPE.exec(p.split(":").slice(1).join(":"));
        if (t) found.push({ line: lineOf(src, open), message: `${name} takes ${t[1]} in its constructor` });
      }
    }
  }
  if (hasViewModel) {
    const importRe = /^import\s+([\w.]+)\s*$/gm;
    while ((m = importRe.exec(src))) {
      const simple = m[1].split(".").pop();
      if (DATA_LAYER_TYPE.test(simple) && new RegExp(`^${DATA_LAYER_TYPE.source}$`).test(simple)) {
        found.push({ line: lineOf(src, m.index), message: `imports ${simple}` });
      }
    }
  }
  return found.map((v) => ({ file, ...v }));
}

export function architectureCheck(root, manifest) {
  const modules = (manifest.modules || []).filter((m) => KOTLIN_MOBILE_KINDS.includes(m.kind));
  if (!modules.length) return { name: "architecture", status: "skip", details: ["no Kotlin mobile modules"] };
  const violations = [];
  let viewModels = 0;
  for (const m of modules) {
    for (const file of kotlinFiles(join(root, m.path))) {
      const rel = file.slice(root.length + 1);
      if (TEST_DIR.test(`/${rel}`)) continue;
      const src = readText(file, "");
      if (/\bclass\s+\w*ViewModel\b/.test(src)) viewModels++;
      violations.push(...viewModelViolations(rel, src));
    }
  }
  if (violations.length) {
    return {
      name: "architecture",
      status: "fail",
      details: [
        ...violations.map((v) => `${v.file}:${v.line}: ${v.message}. ViewModels depend on use cases only; wrap the call in a use case (see the gourd-mobile-domain skill).`),
      ],
    };
  }
  return { name: "architecture", status: "pass", details: [`${viewModels} ViewModel file${viewModels === 1 ? "" : "s"}; none touch a repository, data source or DAO`] };
}
