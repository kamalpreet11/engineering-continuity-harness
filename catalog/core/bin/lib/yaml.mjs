// A small YAML subset, enough for Bittergourd's own files: manifest.yaml,
// module.yaml, answers.yaml and the tracking plan. Zero dependencies on purpose.
//
// Supported: block maps, block lists (of scalars or maps), flow lists [a, b],
// empty {} and [], quoted and plain scalars, numbers, booleans, null, comments,
// and block scalars (| and >, with - or + chomping) as map values.
// Not supported: anchors, multiple documents.

// Block scalars are folded into one double-quoted line before parsing, so the
// line-based parser below never sees their content (which may hold "#" or ":").
function foldBlockScalars(text) {
  const src = text.split(/\r?\n/);
  const out = [];
  for (let i = 0; i < src.length; i++) {
    const m = /^(\s*)((?:- )?(?:"[^"]*"|'[^']*'|[^#:]+?)):\s*([|>])([-+]?)\s*(#.*)?$/.exec(src[i]);
    if (!m) { out.push(src[i]); continue; }
    const [, indent, key, style, chomp] = m;
    const body = [];
    let j = i + 1;
    for (; j < src.length; j++) {
      const l = src[j];
      if (l.trim() && l.match(/^ */)[0].length <= indent.length) break;
      body.push(l);
    }
    const nonBlank = body.filter((l) => l.trim());
    const pad = nonBlank.length ? Math.min(...nonBlank.map((l) => l.match(/^ */)[0].length)) : 0;
    let lines = body.map((l) => l.slice(pad));
    while (chomp !== "+" && lines.length && !lines[lines.length - 1].trim()) lines.pop();
    let value = style === "|"
      ? lines.join("\n")
      : lines.join("\n").split(/\n\s*\n/).map((para) => para.split("\n").map((x) => x.trim()).join(" ")).join("\n");
    if (chomp !== "-" && value) value += "\n";
    out.push(`${indent}${key}: ${JSON.stringify(value)}`);
    for (let k = i + 1; k < j; k++) out.push(""); // keep line numbers stable
    i = j - 1;
  }
  return out.join("\n");
}

export function parseYaml(text) {
  const lines = [];
  foldBlockScalars(text).split(/\r?\n/).forEach((raw, i) => {
    const stripped = stripComment(raw);
    if (!stripped.trim()) return;
    if (stripped.trim() === "---") return;
    const indent = stripped.match(/^ */)[0].length;
    if (/^\t/.test(stripped.slice(indent))) throw new Error(`YAML line ${i + 1}: tabs are not allowed`);
    lines.push({ indent, text: stripped.trim(), n: i + 1 });
  });
  if (!lines.length) return {};
  const [value, next] = parseBlock(lines, 0, lines[0].indent);
  if (next < lines.length) throw new Error(`YAML line ${lines[next].n}: unexpected indentation`);
  return value;
}

function stripComment(line) {
  let quote = null;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quote) {
      if (c === quote) quote = null;
    } else if (c === '"' || c === "'") {
      quote = c;
    } else if (c === "#" && (i === 0 || /\s/.test(line[i - 1]))) {
      return line.slice(0, i).replace(/\s+$/, "");
    }
  }
  return line.replace(/\s+$/, "");
}

function parseBlock(lines, i, indent) {
  if (lines[i].text.startsWith("- ") || lines[i].text === "-") return parseList(lines, i, indent);
  return parseMap(lines, i, indent);
}

function parseMap(lines, i, indent) {
  const out = {};
  while (i < lines.length && lines[i].indent === indent) {
    const { text, n } = lines[i];
    if (text.startsWith("- ")) throw new Error(`YAML line ${n}: list item where a key was expected`);
    const m = text.match(/^("[^"]*"|'[^']*'|[^:]+?):(?:\s+(.*))?$/);
    if (!m) throw new Error(`YAML line ${n}: expected "key: value"`);
    const key = unquote(m[1].trim());
    const rest = m[2];
    i++;
    if (rest === undefined || rest === "") {
      if (i < lines.length && lines[i].indent > indent) {
        [out[key], i] = parseBlock(lines, i, lines[i].indent);
      } else if (i < lines.length && lines[i].indent === indent && lines[i].text.startsWith("- ")) {
        [out[key], i] = parseList(lines, i, indent);
      } else {
        out[key] = null;
      }
    } else {
      out[key] = parseScalar(rest, n);
    }
  }
  return [out, i];
}

function parseList(lines, i, indent) {
  const out = [];
  while (i < lines.length && lines[i].indent === indent && (lines[i].text.startsWith("- ") || lines[i].text === "-")) {
    const { text, n } = lines[i];
    const rest = text === "-" ? "" : text.slice(2).trim();
    i++;
    if (!rest) {
      if (i < lines.length && lines[i].indent > indent) {
        let v;
        [v, i] = parseBlock(lines, i, lines[i].indent);
        out.push(v);
      } else out.push(null);
    } else if (/^("[^"]*"|'[^']*'|[^:\s][^:]*?):(\s|$)/.test(rest) && !rest.startsWith("[") && !rest.startsWith("{")) {
      // "- key: value" starts a map; its other keys sit two columns in.
      const inner = [{ indent: indent + 2, text: rest, n }];
      let j = i;
      while (j < lines.length && lines[j].indent > indent) inner.push(lines[j++]);
      const [v, used] = parseMap(inner, 0, indent + 2);
      if (used !== inner.length) throw new Error(`YAML line ${inner[used].n}: bad indentation in list item`);
      out.push(v);
      i = j;
    } else {
      out.push(parseScalar(rest, n));
    }
  }
  return [out, i];
}

function splitFlow(body) {
  const parts = [];
  let cur = "", quote = null;
  for (const c of body) {
    if (quote) { cur += c; if (c === quote) quote = null; continue; }
    if (c === '"' || c === "'") { quote = c; cur += c; continue; }
    if (c === ",") { parts.push(cur); cur = ""; continue; }
    cur += c;
  }
  if (cur.trim()) parts.push(cur);
  return parts.map((p) => p.trim()).filter(Boolean);
}

function parseScalar(s, n) {
  s = s.trim();
  if (s === "{}") return {};
  if (s === "[]") return [];
  if (s.startsWith("[")) {
    if (!s.endsWith("]")) throw new Error(`YAML line ${n}: unclosed [`);
    return splitFlow(s.slice(1, -1)).map((p) => parseScalar(p, n));
  }
  if (s.startsWith("{")) throw new Error(`YAML line ${n}: flow maps are not supported; use block style`);
  if (/^".*"$/.test(s) || /^'.*'$/.test(s)) return unquote(s);
  if (s === "true") return true;
  if (s === "false") return false;
  if (s === "null" || s === "~") return null;
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  return s;
}

function unquote(s) {
  if (/^".*"$/.test(s)) {
    try { return JSON.parse(s); } catch { return s.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, "\\"); }
  }
  if (/^'.*'$/.test(s)) return s.slice(1, -1).replace(/''/g, "'");
  return s;
}

// ---- writing ----

function needsQuotes(s) {
  return (
    s === "" ||
    /^[\s\-?:,\[\]{}#&*!|>'"%@`]/.test(s) ||
    /:\s|\s#|:$/.test(s) ||
    /^(true|false|null|~|yes|no|on|off)$/i.test(s) ||
    /^-?\d+(\.\d+)?$/.test(s) ||
    /\s$/.test(s) ||
    /[\n\r\t"\\]/.test(s)
  );
}

function scalar(v) {
  if (v === null || v === undefined) return "null";
  if (typeof v === "boolean" || typeof v === "number") return String(v);
  const s = String(v);
  return needsQuotes(s) ? JSON.stringify(s) : s;
}

const isPlainList = (a) => a.every((x) => x === null || typeof x !== "object");

export function stringifyYaml(value, indent = 0) {
  const pad = " ".repeat(indent);
  if (Array.isArray(value)) {
    if (!value.length) return `${pad}[]\n`;
    return value
      .map((item) => {
        if (item && typeof item === "object" && !Array.isArray(item)) {
          const body = stringifyYaml(item, indent + 2);
          return `${pad}- ${body.slice(indent + 2)}`;
        }
        return `${pad}- ${scalar(item)}\n`;
      })
      .join("");
  }
  let out = "";
  for (const [k, v] of Object.entries(value)) {
    if (v === undefined) continue;
    const key = needsQuotes(k) ? scalar(k) : k;
    if (Array.isArray(v)) {
      if (!v.length) out += `${pad}${key}: []\n`;
      else if (isPlainList(v) && v.join(", ").length < 60) out += `${pad}${key}: [${v.map(scalar).join(", ")}]\n`;
      else out += `${pad}${key}:\n${stringifyYaml(v, indent + 2)}`;
    } else if (v && typeof v === "object") {
      out += Object.keys(v).length ? `${pad}${key}:\n${stringifyYaml(v, indent + 2)}` : `${pad}${key}: {}\n`;
    } else {
      out += `${pad}${key}: ${scalar(v)}\n`;
    }
  }
  return out;
}
