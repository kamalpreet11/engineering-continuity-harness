// File helpers shared by the generator and the gourd CLI.
// Two kinds of output: managed files (Bittergourd owns them and rewrites them on
// every sync) and user files (written once, never touched again).

import { mkdirSync, writeFileSync, readFileSync, existsSync, renameSync, readdirSync, statSync, chmodSync, lstatSync, readlinkSync, symlinkSync, unlinkSync, rmSync } from "node:fs";
import { dirname, join, relative } from "node:path";

export function ensureDir(dir) {
  mkdirSync(dir, { recursive: true });
}

export function readText(path, fallback = null) {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return fallback;
  }
}

// Write through a temp file and rename, so a crash never leaves half a file.
export function writeAtomic(path, content, mode) {
  ensureDir(dirname(path));
  const tmp = `${path}.gourd-tmp-${process.pid}`;
  writeFileSync(tmp, content);
  if (mode) chmodSync(tmp, mode);
  renameSync(tmp, path);
}

// Returns "created" | "updated" | "unchanged".
export function writeManaged(path, content, mode) {
  const before = readText(path);
  if (before === content) {
    if (mode) chmodSync(path, mode);
    return "unchanged";
  }
  writeAtomic(path, content, mode);
  return before === null ? "created" : "updated";
}

// Returns "created" | "kept".
export function writeIfMissing(path, content, mode) {
  if (existsSync(path)) return "kept";
  writeAtomic(path, content, mode);
  return "created";
}

export function listFiles(dir, base = dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = lstatSync(full);
    if (st.isDirectory()) out.push(...listFiles(full, base));
    else out.push(relative(base, full));
  }
  return out.sort();
}

// Copy a catalog folder into the project as managed files.
// executable: force 0755 on every file (hooks and CLI wrappers), whatever the
// source's mode, since package managers and archives don't always keep it.
export function copyTree(src, dest, report, { executable = false } = {}) {
  for (const rel of listFiles(src)) {
    const from = join(src, rel);
    const mode = executable || statSync(from).mode & 0o111 ? 0o755 : undefined;
    const result = writeManaged(join(dest, rel), readFileSync(from, "utf8"), mode);
    report?.(join(dest, rel), result);
  }
}

// Make `link` a relative symlink to `target`. Returns "created" | "unchanged" | "updated".
export function ensureSymlink(target, link) {
  ensureDir(dirname(link));
  const rel = relative(dirname(link), target);
  let st = null;
  try { st = lstatSync(link); } catch {}
  if (st?.isSymbolicLink() && readlinkSync(link) === rel) return "unchanged";
  if (st) {
    if (st.isDirectory() && !st.isSymbolicLink()) rmSync(link, { recursive: true, force: true });
    else unlinkSync(link);
  }
  symlinkSync(rel, link);
  return st ? "updated" : "created";
}

export function removeDir(path) {
  rmSync(path, { recursive: true, force: true });
}
