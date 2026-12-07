// The gates behind `gourd verify`: plan, tests changed with code, docs freshness and lint.
// Each check returns { name, status: "pass" | "fail" | "skip", details: [] }.

import { join } from "node:path";
import { existsSync } from "node:fs";
import { git, currentBranch, hasCommits, MAIN_BRANCHES } from "./git.mjs";
import { readText, listFiles } from "./fsutil.mjs";
import { parseFrontmatter } from "./frontmatter.mjs";
import { conventions } from "./manifest.mjs";

// A path is under an entry when it is the entry (a file) or inside it (a folder).
export const under = (f, entry) => { const e = entry.replace(/\/+$/, ""); return e === "." || f === e || f.startsWith(`${e}/`); };

// What isn't code: the docs, the harness, agent and CI wiring, and prose.
const NOT_CODE_DIRS = [".gourd", ".github", ".claude", ".agents", ".cursor"];
const NOT_CODE_FILES = ["skills-lock.json", ".gitignore", "LICENSE", "AGENTS.md", "CLAUDE.md", "GEMINI.md"];
export function isCode(f, c = conventions()) {
  const docs = [c.docs_root, c.adr_dir, ...c.current_state].filter((d) => d && d !== ".");
  return ![...NOT_CODE_DIRS, ...docs].some((d) => under(f, d)) && !NOT_CODE_FILES.includes(f.split("/").pop()) && !/\.(md|mdx|txt)$/i.test(f);
}

// Doc changes that count as keeping the docs current: current-state docs and decisions.
const docEntries = (c) => [...c.current_state, c.adr_dir];

// "feat/notes-api" -> "notes-api". A branch without a type prefix maps to itself.
export function planSlug(branch) {
  return branch.includes("/") ? branch.split("/").slice(1).join("-") : branch;
}

export function planPath(branch, c = conventions()) {
  const dir = c.plans_dir === "." ? "" : `${c.plans_dir.replace(/\/+$/, "")}/`;
  return `${dir}${c.plan_prefix}${planSlug(branch)}.md`;
}

const isPlanFile = (f, c) => {
  const dir = c.plans_dir === "." ? "" : `${c.plans_dir.replace(/\/+$/, "")}/`;
  if (!f.startsWith(dir) || f.slice(dir.length).includes("/") || !f.endsWith(".md")) return false;
  const name = f.slice(dir.length);
  return c.plan_prefix ? name.startsWith(c.plan_prefix) : name.toLowerCase() !== "readme.md";
};

// The plan for a branch: the file named after it, or a plan whose frontmatter
// names the branch. A project that names plans by topic (PLAN-<name>.md) has
// no other way to tie a plan to a branch, so there a plan added or changed on
// the branch counts too.
export function findPlan(root, branch, files, c = conventions()) {
  const named = planPath(branch, c);
  if (existsSync(join(root, named))) return named;
  const touched = files.filter((f) => isPlanFile(f, c) && existsSync(join(root, f)));
  const byBranch = touched.find((f) => parseFrontmatter(readText(join(root, f), "")).data.branch === branch);
  return byBranch || (c.plan_prefix ? touched[0] : null) || null;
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

function codeChanges(files, c) {
  return files.filter((f) => isCode(f, c));
}

// Test sources, by the conventions of the common stacks.
const TEST_PATH = /(^|\/)(test|tests|__tests__|src\/(test|androidTest|commonTest|androidUnitTest|androidHostTest|iosTest|jvmTest|testFixtures)|[A-Za-z0-9]+Tests)\/|\.(test|spec)\.[cm]?[jt]sx?$|(Test|Tests|Spec)\.(kt|kts|java|swift)$/;
export const isTestPath = (f) => TEST_PATH.test(f);

// Tests first for every code change, UI or not: a change that touches code must
// touch tests too (unit, integration or end-to-end), unless the plan explains why not.
export function testsCheck(root, manifest, changes = changedFiles(root)) {
  const { branch, files } = changes;
  const c = conventions(manifest);
  const changed = codeChanges(files, c);
  const code = changed.filter((f) => !isTestPath(f));
  const tests = changed.filter(isTestPath);
  if (!code.length) return { name: "tests", status: "pass", details: ["no code changes"] };
  if (tests.length) return { name: "tests", status: "pass", details: [`${code.length} code file${code.length > 1 ? "s" : ""} changed with ${tests.length} test file${tests.length > 1 ? "s" : ""}`] };
  const plan = branch && !MAIN_BRANCHES.includes(branch) ? findPlan(root, branch, files, c) : null;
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
  const c = conventions(manifest);
  if (!branch) return { name: "plan", status: "skip", details: ["detached HEAD (CI): plan check runs on branches"] };
  if (MAIN_BRANCHES.includes(branch)) {
    const code = codeChanges(files, c);
    return code.length
      ? { name: "plan", status: "fail", details: [`on ${branch} with code changes. Switch to a branch first: git switch -c feat/<slug>`] }
      : { name: "plan", status: "pass", details: [`on ${branch}, no code changes`] };
  }
  const found = findPlan(root, branch, files, c);
  if (found) return { name: "plan", status: "pass", details: [found] };
  const plan = planPath(branch, c);
  const code = codeChanges(files, c);
  if (!code.length) return { name: "plan", status: "pass", details: [`no code changes yet; write ${plan} before implementing`] };
  return { name: "plan", status: "fail", details: [`branch ${branch} changes code but has no plan. Write ${plan} (gourd-plan skill).`] };
}

export function docsCheck(root, manifest, changes = changedFiles(root)) {
  const details = [];
  let failed = false;
  const { branch, files } = changes;
  const c = conventions(manifest);
  const entries = docEntries(c);
  const where = entries.join(", ");

  const code = codeChanges(files, c).filter((f) => !isTestPath(f));   // test-only changes don't need doc updates
  const docs = files.filter((f) => entries.some((d) => under(f, d)));
  if (code.length && !docs.length) {
    const plan = branch ? findPlan(root, branch, files, c) : null;
    const fm = plan ? parseFrontmatter(readText(join(root, plan), "")).data : {};
    if (fm.docs === "not-affected") {
      details.push(`code changed, docs marked not-affected in ${plan}`);
    } else {
      failed = true;
      details.push(`code changed (${code.length} file${code.length > 1 ? "s" : ""}, e.g. ${code[0]}) but nothing in ${where}. Update the docs, or set "docs: not-affected" in the plan.`);
    }
  } else if (code.length) {
    details.push(`code and docs both changed (${docs.length} doc file${docs.length > 1 ? "s" : ""})`);
  }

  // Lint the docs this branch touched. Pages nobody changed are left alone, so a
  // project that adopts gourd isn't failed for how its old docs were written.
  for (const rel of files.filter((f) => f.endsWith(".md") && existsSync(join(root, f)) && [c.docs_root, ...entries].some((d) => d && d !== "." && under(f, d)))) {
    const text = readText(join(root, rel), "");
    const isCurrentState = c.current_state.some((d) => under(rel, d));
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
