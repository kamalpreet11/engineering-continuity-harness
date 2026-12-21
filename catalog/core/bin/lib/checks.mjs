// The gates behind `gourd verify`: plan and its status, tests changed with code, and the docs:
// the plan's "## Wiki" section, pages that cover changed code, and lint of changed docs.
// Each check returns { name, status: "pass" | "fail" | "skip", details: [] }.

import { join } from "node:path";
import { existsSync, readdirSync, statSync } from "node:fs";
import { git, currentBranch, hasCommits, MAIN_BRANCHES } from "./git.mjs";
import { readText, listFiles } from "./fsutil.mjs";
import { parseFrontmatter } from "./frontmatter.mjs";
import { LAYOUT } from "./manifest.mjs";
import { isPlanFile, planStatus, planProblems, statusProblem, lockProblem, wikiSection, RESOLVED_STATUSES } from "./plans.mjs";
import { docPages, coverageOf, coveringPages, deadCovers, projectFiles, pageChanges, lintPage, reachableWiki, isWikiPage, pageLinks, WIKI_INDEX, MISSING_INDEX, unreachable } from "./wiki.mjs";

// A path is under an entry when it is the entry (a file) or inside it (a folder).
export const under = (f, entry) => { const e = entry.replace(/\/+$/, ""); return e === "." || f === e || f.startsWith(`${e}/`); };

// What isn't code: the docs, the harness, agent and CI wiring, and prose.
const NOT_CODE_DIRS = [".gourd", ".github", ".claude", ".agents", ".cursor"];
const NOT_CODE_FILES = ["skills-lock.json", ".gitignore", "LICENSE", "AGENTS.md", "CLAUDE.md", "GEMINI.md"];
export function isCode(f) {
  return ![...NOT_CODE_DIRS, LAYOUT.docs_root].some((d) => under(f, d)) && !NOT_CODE_FILES.includes(f.split("/").pop()) && !/\.(md|mdx|txt)$/i.test(f);
}

// "feat/notes-api" -> "notes-api". A branch without a type prefix maps to itself.
export function planSlug(branch) {
  return branch.includes("/") ? branch.split("/").slice(1).join("-") : branch;
}

export function planPath(branch) {
  return `${LAYOUT.plans_dir}/${planSlug(branch)}.md`;
}

// The plan for a branch: the file named after it, or a plan changed on the
// branch whose frontmatter names the branch.
export function findPlan(root, branch, files) {
  const named = planPath(branch);
  const touched = files.filter((f) => isPlanFile(f) && existsSync(join(root, f)));
  const naming = touched.find((f) => f !== named && parseFrontmatter(readText(join(root, f), "")).data.branch === branch) || null;
  if (existsSync(join(root, named))) {
    // A branch name reused after its old plan was resolved: a live plan that names the branch wins.
    const resolved = RESOLVED_STATUSES.includes(planStatus(readText(join(root, named), "")));
    return resolved && naming && !RESOLVED_STATUSES.includes(planStatus(readText(join(root, naming), ""))) ? naming : named;
  }
  return naming;
}

const isDir = (p) => { try { return statSync(p).isDirectory(); } catch { return false; } };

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
  // --no-renames: a moved file counts at its old path too, so pages covering the old path notice.
  // -z everywhere: git would otherwise quote paths with spaces or accents ("src/caf\303\251.mjs").
  if (base) for (const f of git(["diff", "--name-only", "--no-renames", "-z", `${base}...HEAD`], root, { allowFail: true }).raw.split("\0")) if (f) files.add(f);
  if (hasCommits(root)) {
    // raw, not out: trimming would eat the leading space of " M path" and shift the path by one character.
    // With -z a rename is "R  new\0old\0": both paths count.
    const fields = git(["status", "--porcelain", "-z", "-uall"], root, { allowFail: true }).raw.split("\0");
    for (let i = 0; i < fields.length; i++) {
      const entry = fields[i];
      if (entry.length < 4) continue;
      files.add(entry.slice(3));
      if (/[RC]/.test(entry.slice(0, 2)) && fields[i + 1]) files.add(fields[++i]);
    }
  }
  return { branch, base, files: [...files].sort() };
}

function codeChanges(files) {
  return files.filter((f) => isCode(f));
}

// Test sources, by the conventions of the common stacks.
const TEST_PATH = /(^|\/)(test|tests|__tests__|src\/(test|androidTest|commonTest|androidUnitTest|androidHostTest|iosTest|jvmTest|testFixtures)|[A-Za-z0-9]+Tests)\/|\.(test|spec)\.[cm]?[jt]sx?$|(Test|Tests|Spec)\.(kt|kts|java|swift)$/;
export const isTestPath = (f) => TEST_PATH.test(f);

// Tests first for every code change, UI or not: a change that touches code must
// touch tests too (unit, integration or end-to-end), unless the plan explains why not.
export function testsCheck(root, manifest, changes = changedFiles(root)) {
  const { branch, files } = changes;
  const changed = codeChanges(files);
  const code = changed.filter((f) => !isTestPath(f));
  const tests = changed.filter(isTestPath);
  if (!code.length) return { name: "tests", status: "pass", details: ["no code changes"] };
  if (tests.length) return { name: "tests", status: "pass", details: [`${code.length} code file${code.length > 1 ? "s" : ""} changed with ${tests.length} test file${tests.length > 1 ? "s" : ""}`] };
  const plan = branch && !MAIN_BRANCHES.includes(branch) ? findPlan(root, branch, files) : null;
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

// The plan gate. A branch that changes code needs a plan; every plan in the
// folder has a valid status; every plan the branch touches (and its own) also has
// what its status needs; a plan resolved on the base stays as it landed. With land, the branch's own plan must be resolved too: a pull
// request lands finished work, not a plan that is still created.
export function planCheck(root, manifest, changes = changedFiles(root), { land = false } = {}) {
  const { branch, base, files } = changes;
  if (!branch) return { name: "plan", status: "skip", details: ["detached HEAD (CI): plan check runs on branches"] };
  const code = codeChanges(files);
  const onMain = MAIN_BRANCHES.includes(branch);
  if (onMain && code.length) return { name: "plan", status: "fail", details: [`on ${branch} with code changes. Switch to a branch first: git switch -c feat/<slug>`] };

  const own = onMain ? null : findPlan(root, branch, files);
  const touched = [...new Set([...files.filter(isPlanFile), ...(own ? [own] : [])])].sort();
  const problems = [...statusProblems(root, base, touched), ...untouchedProblems(root, touched)];

  if (onMain) return problems.length ? { name: "plan", status: "fail", details: problems } : { name: "plan", status: "pass", details: [`on ${branch}, no code changes`] };
  if (!own) {
    const plan = planPath(branch);
    if (code.length) problems.unshift(`branch ${branch} changes code but has no plan. Write ${plan} (gourd-plan skill).`);
    if (problems.length) return { name: "plan", status: "fail", details: problems };
    return { name: "plan", status: "pass", details: [code.length ? plan : `no code changes yet; write ${plan} before implementing`] };
  }
  const status = planStatus(readText(join(root, own), ""));
  if (code.length && (status === "superseded" || status === "rejected")) {
    problems.push(`branch ${branch} changes code, which needs a live plan, but ${own} is ${status}. Write a new plan for this work (gourd-plan skill).`);
  }
  if (land && status === "created") {
    problems.push(`${own} is still created. A branch lands finished work: when every acceptance criterion is met, tick it and set "status: implemented" (gourd-task, step 6).`);
  }
  return problems.length ? { name: "plan", status: "fail", details: problems } : { name: "plan", status: "pass", details: [`${own} (${status})`] };
}

// Plans the branch didn't touch only need a valid status. One already resolved is
// history: it isn't rechecked against rules newer than it (and it's locked anyway).
function untouchedProblems(root, touched) {
  let names = [];
  try { names = readdirSync(join(root, LAYOUT.plans_dir)).sort(); } catch { return []; }
  return names.map((n) => `${LAYOUT.plans_dir}/${n}`)
    .filter((rel) => isPlanFile(rel) && !touched.includes(rel))
    .map((rel) => statusProblem(rel, readText(join(root, rel), "")))
    .filter(Boolean);
}

function statusProblems(root, base, plans) {
  const problems = [];
  for (const rel of plans) {
    const abs = join(root, rel);
    const text = existsSync(abs) ? readText(abs, "") : null;
    const shown = base ? git(["show", `${base}:${rel}`], root, { allowFail: true }) : null;
    const locked = lockProblem(rel, shown?.ok ? shown.raw : null, text);
    if (locked) problems.push(locked);
    else if (text !== null) problems.push(...planProblems(root, rel, text));
  }
  return problems;
}

export function docsCheck(root, manifest, changes = changedFiles(root)) {
  const details = [];
  const problems = [];
  const { branch, base, files } = changes;
  const code = codeChanges(files).filter((f) => !isTestPath(f));   // test-only changes don't need doc updates
  const pages = docPages(root);
  const coverage = coverageOf(root, pages);
  const kinds = pageChanges(root, changes);

  if (code.length && !branch) {
    details.push("detached HEAD: the plan's \"## Wiki\" section and page coverage are checked on branches (CI sets GOURD_BRANCH)");
  } else if (code.length) {
    const plan = branch && !MAIN_BRANCHES.includes(branch) ? findPlan(root, branch, files) : null;
    let keeps = new Map();
    const before = problems.length;
    if (!plan) {
      problems.push(`code changed but the branch has no plan; its "## Wiki" section says which wiki and architecture pages change (gourd-plan).`);
    } else if (resolvedOnBase(root, base, plan)) {
      details.push(`${plan} is resolved on the base branch, so its "## Wiki" section isn't checked again. New work needs a new plan (gourd-plan).`);
    } else {
      const { body } = parseFrontmatter(readText(join(root, plan), ""));
      const section = wikiSection(body);
      if (!section.found) {
        problems.push(`${plan} has no "## Wiki" section. List the pages this change creates, updates, removes or keeps, or "- none: <why>" (.gourd/templates/plan.md).`);
      } else {
        problems.push(...section.problems.map((p) => `${plan}: ${p}`));
        problems.push(...sectionProblems(root, plan, section.entries, kinds));
        for (const e of section.entries) if (e.verb === "keep" && e.note) keeps.set(e.path, e.note);
      }
    }

    // The tripwire: a page that covers changed code changes too, or the plan says why it is still true.
    const tripped = new Map(), kept = new Set();
    for (const f of code) for (const page of coveringPages(coverage, f)) {
      if (kinds.has(page)) continue;
      if (keeps.has(page)) { if (!kept.has(page)) details.push(`${page} kept: ${keeps.get(page)}`); kept.add(page); continue; }
      if (!tripped.has(page)) tripped.set(page, []);
      tripped.get(page).push(f);
    }
    for (const [page, hit] of tripped) {
      const more = hit.length > 1 ? ` (and ${hit.length - 1} more file${hit.length > 2 ? "s" : ""})` : "";
      problems.push(`${page} covers ${hit[0]}, which changed${more}. Update the page and list it as "update", or add "keep \`${page}\`: <why it is still true>" to ${plan || "the plan"}'s "## Wiki" section.`);
    }
    // The fixes above are edits to the plan. Once it is resolved on disk the agent guard refuses them.
    if (plan && problems.length > before && RESOLVED_STATUSES.includes(planStatus(readText(join(root, plan), "")))) {
      problems.push(`${plan} is ${planStatus(readText(join(root, plan), ""))}, so agents can't edit it. Ask the person to set "status: created" again, fix the "## Wiki" section, then mark it implemented.`);
    }
    const uncovered = code.filter((f) => !coveringPages(coverage, f).length);
    if (uncovered.length) details.push(`${uncovered.length} changed code file${uncovered.length > 1 ? "s" : ""} no page covers (e.g. ${uncovered[0]}); gourd docs-audit lists them all`);
  }

  // Coverage that points at nothing fails on any page, touched or not.
  problems.push(...coverage.filter((c) => c.problem).map((c) => c.problem));
  problems.push(...deadCovers(coverage, projectFiles(root)));

  // Lint the docs this branch touched. Pages nobody changed are left alone, so a
  // project that adopted gourd isn't failed for how its old docs were written.
  const touched = files.filter((f) => f.endsWith(".md") && existsSync(join(root, f)) && under(f, LAYOUT.docs_root));
  for (const rel of touched) problems.push(...lintPage(root, rel));
  // A page the branch removes takes its inbound links with it, on pages it didn't touch too.
  const gone = [...kinds].filter(([, k]) => k === "deleted").map(([p]) => p);
  if (gone.length) {
    for (const rel of pages.filter((p) => !touched.includes(p))) {
      for (const l of pageLinks(root, rel)) if (gone.includes(l.target)) problems.push(`${rel}:${l.line}: link to ${l.target} points at nothing`);
    }
  }
  const added = touched.filter((f) => isWikiPage(f) && f !== WIKI_INDEX && kinds.get(f) === "added");
  if (added.length) {
    const reach = reachableWiki(root);
    if (reach === null) problems.push(MISSING_INDEX);
    else for (const rel of added) if (!reach.has(rel)) problems.push(unreachable(rel));
  }

  if (!problems.length && !details.length) details.push("docs are consistent");
  return { name: "docs", status: problems.length ? "fail" : "pass", details: [...problems, ...details] };
}

// A plan already resolved on the base is locked history; its section isn't checked again.
function resolvedOnBase(root, base, plan) {
  if (!base) return false;
  const shown = git(["show", `${base}:${plan}`], root, { allowFail: true });
  return shown.ok && RESOLVED_STATUSES.includes(planStatus(shown.raw));
}

// The section against what the branch did: each entry happened, and every page the branch
// changed is listed. A folder entry (create or remove) stands for every page under it.
function sectionProblems(root, plan, entries, kinds) {
  const problems = [];
  const inFolder = (page, folder) => page.startsWith(folder);
  const isNone = entries.some((e) => e.verb === "none");
  const want = { create: ["added", "add"], update: ["changed", "change"], remove: ["deleted", "delete"] };
  for (const e of entries) {
    if (!want[e.verb] || !e.path) continue;
    const [kind, word] = want[e.verb];
    const looksLikeFolder = !e.path.endsWith("/") && !e.path.endsWith(".md") && ([...kinds.keys()].some((p) => p.startsWith(`${e.path}/`)) || isDir(join(root, e.path)));
    if (looksLikeFolder) {
      problems.push(`${plan}: \`${e.path}\` is a folder: write it as \`${e.path}/\`.`);
    } else if (e.path.endsWith("/")) {
      const under = [...kinds].filter(([p]) => inFolder(p, e.path));
      if (!under.some(([, k]) => k === kind) || under.some(([, k]) => k !== kind)) problems.push(`${plan} lists ${e.verb} \`${e.path}\` but the branch doesn't ${word} the pages under it.`);
    } else if (kinds.get(e.path) !== kind) {
      problems.push(`${plan} lists ${e.verb} \`${e.path}\` but the branch doesn't ${word} it.`);
    }
  }
  for (const e of entries) {
    if (e.verb === "keep" && e.path && !e.path.endsWith("/") && !existsSync(join(root, e.path))) problems.push(`${plan}: keep \`${e.path}\`: there is no such page.`);
  }
  for (const [page] of kinds) {
    const listed = entries.some((e) => want[e.verb] && e.path && (e.path === page || (e.path.endsWith("/") && inFolder(page, e.path))));
    if (listed) continue;
    problems.push(isNone
      ? `${plan} says "none" but the branch changes ${page}. List it: "update \`${page}\`: <what changed>" (or create/remove).`
      : `${page} changed on this branch but isn't in the plan's "## Wiki" section. Add "update \`${page}\`: <what changed>" (or create/remove) to ${plan}.`);
  }
  return problems;
}
