// The manifest (.gourd/manifest.yaml) is the single source of truth for a project.
// Answers from the wizard, or from `--config answers.yaml`, are normalized into it.

import { join } from "node:path";
import { parseYaml, stringifyYaml } from "./yaml.mjs";
import { readText, writeManaged } from "./fsutil.mjs";

export const MANIFEST_PATH = ".gourd/manifest.yaml";
export const COMPONENTS = ["web", "backend", "mobile"];
export const AGENTS = ["claude", "codex", "cursor", "copilot"];
export const HOSTING = ["caddy", "none"];
export const CI = ["github", "none"];
export const ANALYTICS_KINDS = {
  product_events: "Product events (what users do in the app)",
  traffic: "Traffic (page views, sources, referrers)",
  crashes: "Crashes and errors",
  performance: "Performance (start time, web vitals, API latency)",
  attribution: "Marketing attribution (UTM tags, campaign conversions)",
};
export const ENVS = ["local", "staging", "production"];

export const WEB_FRAMEWORKS = { "react-vite": "web-react-vite", nextjs: "web-nextjs" };
export const BACKEND_LANGUAGES = { typescript: "backend-ts" };
export const DATABASES = ["postgres", "none"];
export const MOBILE_APPROACHES = ["native", "kmp"];
export const PLATFORMS = ["android", "ios"];

// E2E suites are shared across surfaces, so they hang off components, not modules.
export const SUITES = {
  playwright: { component: "web", path: "engineering/e2e/playwright" },
  maestro: { component: "mobile", path: "engineering/e2e/maestro" },
};

export function slugify(name) {
  return String(name || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function defaultAppId(slug) {
  const parts = slug.split("-").filter(Boolean);
  return parts.length > 1 ? `com.${parts[0]}.${parts.slice(1).join("")}` : `com.example.${parts[0] || "app"}`;
}

// Turn one component's follow-up answers into module entries.
export function modulesFor(component, opts = {}, name = component) {
  const base = name === component ? component : name;
  if (component === "web") {
    const framework = opts.framework || "react-vite";
    return [{ name: base, component, kind: WEB_FRAMEWORKS[framework] || `web-${framework}`, path: `engineering/src/${base}`, framework }];
  }
  if (component === "backend") {
    const language = opts.language || "typescript";
    return [{ name: base, component, kind: BACKEND_LANGUAGES[language] || `backend-${language}`, path: `engineering/src/${base}`, language, database: opts.database || "none" }];
  }
  if (component === "mobile") {
    const approach = opts.approach || "native";
    const platforms = opts.platforms?.length ? opts.platforms : ["android"];
    const app_id = opts.app_id;
    if (approach === "kmp") {
      return [{ name: base, component, kind: "mobile-kmp", path: `engineering/src/${base}`, approach, platforms, app_id }];
    }
    return platforms.map((p) => ({
      name: name === component ? p : `${base}-${p}`,
      component,
      kind: `mobile-${p}`,
      path: `engineering/src/${base}/${p}`,
      approach,
      platforms: [p],
      app_id,
    }));
  }
  throw new Error(`Unknown component "${component}"`);
}

// Accepts the answers.yaml shape (components + per-component sections) or a
// manifest that already lists modules. Returns { manifest, errors }.
export function normalize(raw) {
  const errors = [];
  const src = raw || {};
  const projectName = src.project?.name ?? src.name;
  const slug = src.project?.slug || slugify(projectName);
  if (!projectName) errors.push("project.name is required");
  else if (!slug) errors.push("project.slug could not be derived; set it explicitly");
  else if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) errors.push(`project.slug "${slug}" must be lowercase letters, digits and dashes`);

  let modules = [];
  if (Array.isArray(src.modules) && src.modules.length) {
    modules = src.modules.map((m) => ({ ...m }));
  } else {
    const components = src.components || [];
    if (!Array.isArray(components) || !components.length) errors.push("components: pick at least one of web, backend, mobile");
    for (const c of components) {
      if (!COMPONENTS.includes(c)) { errors.push(`components: unknown "${c}"`); continue; }
      const opts = { ...(src[c] || {}) };
      if (c === "mobile" && !opts.app_id && slug) opts.app_id = defaultAppId(slug);
      try { modules.push(...modulesFor(c, opts)); } catch (e) { errors.push(e.message); }
    }
  }

  for (const m of modules) {
    if (m.component === "web" && m.framework && !WEB_FRAMEWORKS[m.framework]) errors.push(`web.framework must be one of ${Object.keys(WEB_FRAMEWORKS).join(", ")}`);
    if (m.component === "backend" && m.language && !BACKEND_LANGUAGES[m.language]) errors.push(`backend.language "${m.language}" is not available yet (v1: typescript)`);
    if (m.component === "backend" && m.database && !DATABASES.includes(m.database)) errors.push(`backend.database must be one of ${DATABASES.join(", ")}`);
    if (m.component === "mobile") {
      if (!MOBILE_APPROACHES.includes(m.approach)) errors.push(`mobile.approach must be one of ${MOBILE_APPROACHES.join(", ")}`);
      for (const p of m.platforms || []) if (!PLATFORMS.includes(p)) errors.push(`mobile.platforms: unknown "${p}"`);
      if (m.app_id && !/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(m.app_id)) errors.push(`mobile.app_id "${m.app_id}" must look like com.acme.notes`);
    }
  }
  const names = modules.map((m) => m.name);
  const dupes = names.filter((n, i) => names.indexOf(n) !== i);
  if (dupes.length) errors.push(`module names must be unique: ${[...new Set(dupes)].join(", ")}`);

  // Without an answer, projects that deploy something (web or backend) get
  // Caddy; mobile-only projects get no hosting target.
  const hosting = src.hosting || (modules.some((m) => m.component === "web" || m.component === "backend") ? "caddy" : "none");
  if (!HOSTING.includes(hosting)) errors.push(`hosting must be one of ${HOSTING.join(", ")} (more targets come later)`);

  // CI is opt-in: without it, the checks run only in the local git hooks.
  const ci = src.ci || "none";
  if (!CI.includes(ci)) errors.push(`ci must be one of ${CI.join(", ")}`);

  // analytics: true turns on every kind with the tool decided later; false or
  // missing turns it off. A map sets a tool per kind.
  const analytics = {};
  const rawAnalytics = src.analytics === true ? Object.fromEntries(Object.keys(ANALYTICS_KINDS).map((k) => [k, "later"])) : src.analytics || {};
  if (typeof rawAnalytics !== "object") errors.push("analytics must be true, false, or a map of kind to tool");
  for (const [k, v] of Object.entries(typeof rawAnalytics === "object" ? rawAnalytics : {})) {
    if (!ANALYTICS_KINDS[k]) { errors.push(`analytics: unknown kind "${k}" (use ${Object.keys(ANALYTICS_KINDS).join(", ")})`); continue; }
    analytics[k] = v === null || v === undefined || v === "" ? "later" : String(v);
  }

  const agents = src.agents ?? ["claude"];
  for (const a of agents) if (!AGENTS.includes(a)) errors.push(`agents: unknown "${a}" (use ${AGENTS.join(", ")})`);

  const remote = src.remote || null;

  const skills = [];
  for (const s of src.skills || []) {
    if (!s?.name || !/^[a-z0-9][a-z0-9-]*$/.test(s.name)) { errors.push(`skills: each entry needs a lowercase name (got ${JSON.stringify(s?.name)})`); continue; }
    if (!s.source) { errors.push(`skills.${s.name}: source (a git URL) is required`); continue; }
    if (s.name.startsWith("gourd-")) { errors.push(`skills.${s.name}: the gourd- prefix is reserved for Bittergourd's own skills`); continue; }
    skills.push({ name: s.name, source: s.source, ref: s.ref || "main", ...(s.path ? { path: s.path } : {}), files: s.files || ["SKILL.md", "LICENSE"], ...(s.required ? { required: true } : {}), ...(s.commit ? { commit: s.commit } : {}), ...(s.version ? { version: s.version } : {}) });
  }

  return {
    errors,
    manifest: {
      project: { name: projectName, slug },
      remote,
      modules,
      hosting,
      ci,
      analytics,
      agents,
      skills,
      envs: ENVS,
    },
  };
}

export function suitesFor(manifest) {
  const comps = new Set(manifest.modules.map((m) => m.component));
  return Object.entries(SUITES)
    .filter(([, s]) => comps.has(s.component))
    .map(([name, s]) => ({ name, ...s }));
}

export function loadManifest(root) {
  const text = readText(join(root, MANIFEST_PATH));
  if (text === null) return null;
  return parseYaml(text);
}

export function saveManifest(root, manifest) {
  const header = "# Bittergourd manifest. Single source of truth for this project's harness.\n# Edit with `gourd add` or by hand, then run `gourd sync`.\n";
  return writeManaged(join(root, MANIFEST_PATH), header + stringifyYaml(manifest));
}
