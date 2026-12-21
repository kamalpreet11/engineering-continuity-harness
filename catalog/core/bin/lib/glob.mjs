// Path patterns for the `covers:` list on wiki and architecture pages.
// `*` stays within one folder, `**` crosses folders, `?` is one character.
// A pattern without any of those names a file, or a folder and everything in it.

const GLOB = /[*?]/;

function toRegExp(pattern) {
  let re = "";
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === "*" && pattern[i + 1] === "*") {
      if (pattern[i + 2] === "/") { re += "(?:.*/)?"; i += 2; } else { re += ".*"; i += 1; }
    } else if (c === "*") re += "[^/]*";
    else if (c === "?") re += "[^/]";
    else re += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${re}$`);
}

// Compiled once per pattern: verify matches every pattern against every project file.
const compiled = new Map();

// file and pattern are repo-relative, with "/" separators.
export function matchesPattern(file, pattern) {
  const p = String(pattern).trim().replace(/^\.\//, "");
  if (!p) return false;
  if (!GLOB.test(p)) {
    const base = p.replace(/\/+$/, "");
    return file === base || file.startsWith(`${base}/`);
  }
  if (!compiled.has(p)) compiled.set(p, toRegExp(p));
  return compiled.get(p).test(file);
}
