// YAML frontmatter between --- fences at the top of a Markdown file.

import { parseYaml } from "./yaml.mjs";

export function parseFrontmatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text || "");
  if (!m) return { data: {}, body: text || "" };
  let data = {};
  try { data = parseYaml(m[1]) || {}; } catch { data = {}; }
  return { data, body: text.slice(m[0].length) };
}
