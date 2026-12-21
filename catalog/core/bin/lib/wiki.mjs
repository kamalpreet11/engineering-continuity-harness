// The wiki and architecture pages as a whole: which pages exist, what they link to,
// the code each one covers, how a branch changed them, and the audit over all of them.

import { join, posix } from "node:path";
import { existsSync } from "node:fs";
import { LAYOUT } from "./manifest.mjs";
import { git, hasCommits } from "./git.mjs";
import { listFiles, readText } from "./fsutil.mjs";
import { parseFrontmatter } from "./frontmatter.mjs";
import { matchesPattern } from "./glob.mjs";

export const WIKI_INDEX = "docs/wiki/README.md";
const WIKI_DIR = "docs/wiki";

const underAny = (f, dirs) => dirs.some((d) => f === d || f.startsWith(`${d}/`));
export const isDocPage = (f) => f.endsWith(".md") && underAny(f, LAYOUT.current_state);

// Every wiki and architecture page on disk, repo-relative and sorted.
export function docPages(root) {
  const pages = [];
  for (const d of LAYOUT.current_state) {
    if (!existsSync(join(root, d))) continue;
    for (const f of listFiles(join(root, d))) {
      const rel = `${d}/${f.split("\\").join("/")}`;
      if (rel.endsWith(".md")) pages.push(rel);
    }
  }
  return pages.sort();
}

// The files git sees: tracked, plus untracked ones that aren't ignored, that exist on disk.
// Build output and dependencies never count, so a laptop and a clean CI checkout agree.
export function projectFiles(root) {
  const r = git(["ls-files", "-z", "--cached", "--others", "--exclude-standard"], root, { allowFail: true });
  if (!r.ok) return [];
  return [...new Set(r.raw.split("\0").filter(Boolean))].filter((f) => existsSync(join(root, f))).sort();
}

// How the branch changed each wiki and architecture page it touched: "added", "changed" or "deleted",
// against the branch's base (or HEAD when there is none). With nothing to compare to, every page is added.
export function pageChanges(root, changes) {
  const ref = changes.base || (hasCommits(root) ? "HEAD" : null);
  const before = new Set();
  if (ref) {
    const r = git(["ls-tree", "-r", "-z", "--name-only", ref, "--", ...LAYOUT.current_state], root, { allowFail: true });
    if (r.ok) for (const l of r.raw.split("\0")) if (l) before.add(l);
  }
  const kinds = new Map();
  for (const f of changes.files) {
    if (!isDocPage(f)) continue;
    const was = before.has(f), is = existsSync(join(root, f));
    if (was && is) kinds.set(f, "changed");
    else if (was) kinds.set(f, "deleted");
    else if (is) kinds.set(f, "added");
  }
  return kinds;
}

// A page's `covers:` list. A single string is a list of one.
export function pageCovers(root, rel) {
  const { data } = parseFrontmatter(readText(join(root, rel), "") || "");
  const c = data.covers;
  if (c === undefined || c === null || c === "") return { patterns: [], problem: null };
  if (typeof c === "string") return { patterns: [c], problem: null };
  if (Array.isArray(c) && c.every((p) => typeof p === "string" && p.trim())) return { patterns: c, problem: null };
  return { patterns: [], problem: `${rel}: covers must be a list of paths (covers:\\n  - src/feature/**)` };
}

// Pages, with their patterns, read once.
export function coverageOf(root, pages) {
  return pages.map((rel) => ({ rel, ...pageCovers(root, rel) }));
}

export const coveringPages = (coverage, file) => coverage.filter((c) => c.patterns.some((p) => matchesPattern(file, p))).map((c) => c.rel);

export function deadCovers(coverage, files) {
  const out = [];
  for (const c of coverage) for (const p of c.patterns) {
    if (!files.some((f) => matchesPattern(f, p))) out.push(`${c.rel}: covers pattern "${p}" matches no file git sees. Point it at the code the page explains, or remove it.`);
  }
  return out;
}

// Markdown links outside code, resolved to repo-relative paths. URLs, in-page anchors
// and root-absolute links are skipped; "#anchor" and "?query" are stripped.
export function pageLinks(root, rel) {
  const text = readText(join(root, rel), "") || "";
  const links = [];
  let fence = false;
  text.split("\n").forEach((line, i) => {
    if (/^\s*(```|~~~)/.test(line)) { fence = !fence; return; }
    if (fence) return;
    const plain = line.replace(/`[^`]*`/g, "");
    const hrefs = [];
    // Inline links: [text](href), [text](<href with spaces>), one level of parentheses in the href, optional title.
    for (const m of plain.matchAll(/!?\[[^\]]*\]\(\s*(?:<([^>]+)>|((?:[^()\s]|\([^()\s]*\))+))(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?\s*\)/g)) hrefs.push(m[1] ?? m[2]);
    // Reference definitions: [id]: href
    const def = /^\s{0,3}\[[^\]]+\]:\s*(?:<([^>]+)>|(\S+))/.exec(plain);
    if (def) hrefs.push(def[1] ?? def[2]);
    for (const href of hrefs) {
      if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith("#") || href.startsWith("/")) continue;
      let path = href.replace(/[#?].*$/, "");
      try { path = decodeURIComponent(path); } catch { /* a stray "%" is part of the name */ }
      if (!path) continue;
      links.push({ target: posix.normalize(posix.join(posix.dirname(rel), path)), line: i + 1 });
    }
  });
  return links;
}

export function brokenLinks(root, rel) {
  return pageLinks(root, rel)
    .filter((l) => l.target.startsWith("..") || !existsSync(join(root, l.target)))
    .map((l) => `${rel}:${l.line}: link to ${l.target} points at nothing`);
}

// The pages a reader can reach from the wiki's front page, following links through
// wiki and architecture pages. null when there is no front page.
export function reachableWiki(root) {
  if (!existsSync(join(root, WIKI_INDEX))) return null;
  const seen = new Set([WIKI_INDEX]);
  const queue = [WIKI_INDEX];
  while (queue.length) {
    const page = queue.shift();
    for (const { target } of pageLinks(root, page)) {
      const t = target.endsWith("/") ? target.slice(0, -1) : target;
      const candidates = t.endsWith(".md") ? [t] : [`${t}/README.md`];
      for (const c of candidates) {
        if (!seen.has(c) && isDocPage(c) && existsSync(join(root, c))) { seen.add(c); queue.push(c); }
      }
    }
  }
  return seen;
}

export const MISSING_INDEX = `${WIKI_INDEX} is missing. Create it: it introduces the project and links every wiki page (.gourd/guides/docs.md).`;
export const unreachable = (rel) => `${rel} isn't reachable from ${WIKI_INDEX}. Link it from the index, or from a page the index links.`;
export const isWikiPage = (rel) => rel.endsWith(".md") && rel.startsWith(`${WIKI_DIR}/`);

const MERMAID_START = /^(flowchart|graph|sequenceDiagram|classDiagram|stateDiagram(-v2)?|erDiagram|journey|gantt|pie|gitGraph|mindmap|timeline|quadrantChart|requirementDiagram|C4Context|C4Container|C4Component|sankey-beta|xychart-beta|block-beta|architecture-beta)\b/;
const HISTORY = /\b(previously|we used to|used to be|no longer|was changed to|was replaced by|originally|formerly|in the past|until recently)\b/i;

// One Markdown page under docs/: Mermaid blocks start with a diagram type, fences close,
// current-state pages don't read as history, and their relative links resolve.
export function lintPage(root, rel) {
  const problems = [];
  const text = readText(join(root, rel), "") || "";
  const isCurrentState = isDocPage(rel);
  let fence = null, fenceStart = 0, firstLine = null;
  text.split("\n").forEach((line, i) => {
    const t = line.trim();
    if (t.startsWith("```")) {
      if (fence === null) { fence = t.slice(3).trim(); fenceStart = i + 1; firstLine = null; }
      else {
        if (fence === "mermaid" && !MERMAID_START.test(firstLine || "")) {
          problems.push(`${rel}:${fenceStart}: mermaid block does not start with a diagram type (flowchart, sequenceDiagram, ...)`);
        }
        fence = null;
      }
      return;
    }
    if (fence !== null) { if (firstLine === null && t) firstLine = t; return; }
    if (isCurrentState) {
      const m = HISTORY.exec(line);
      if (m && !line.includes("gourd:allow-history")) {
        problems.push(`${rel}:${i + 1}: "${m[0]}" reads as history. Wiki and architecture docs describe the present; put the why in an ADR.`);
      }
    }
  });
  if (fence !== null) problems.push(`${rel}:${fenceStart}: unclosed code fence`);
  if (isCurrentState) problems.push(...brokenLinks(root, rel));
  return problems;
}

// Uncovered code files, grouped by their first folder so the list stays readable.
export function uncoveredGroups(files) {
  const groups = new Map();
  for (const f of files) {
    const key = f.includes("/") ? `${f.split("/")[0]}/` : f;
    groups.set(key, (groups.get(key) || 0) + 1);
  }
  return [...groups].sort(([a], [b]) => a.localeCompare(b))
    .map(([k, n]) => (k.endsWith("/") ? `uncovered: ${k} (${n} file${n > 1 ? "s" : ""})` : `uncovered: ${k}`));
}

// The whole wiki and architecture, touched or not. isCodeFile decides what counts as code
// (checks.mjs owns that rule). Uncovered code is reported but doesn't fail the audit.
export function docsAudit(root, isCodeFile) {
  const problems = [];
  const pages = docPages(root);
  for (const rel of pages) problems.push(...lintPage(root, rel));
  const coverage = coverageOf(root, pages);
  problems.push(...coverage.filter((c) => c.problem).map((c) => c.problem));
  const reach = reachableWiki(root);
  const wikiPages = pages.filter(isWikiPage);
  if (reach === null) { if (wikiPages.length) problems.push(MISSING_INDEX); }
  else for (const rel of wikiPages) if (!reach.has(rel)) problems.push(unreachable(rel));
  const files = projectFiles(root);
  problems.push(...deadCovers(coverage, files));
  const uncovered = files.filter(isCodeFile).filter((f) => !coveringPages(coverage, f).length);
  const details = [...problems, ...uncoveredGroups(uncovered)];
  if (!details.length) details.push("the wiki and architecture are consistent");
  return { name: "docs-audit", status: problems.length ? "fail" : "pass", details };
}
