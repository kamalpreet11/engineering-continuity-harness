// The opening banner: BITTER / GOURD in a shaded block font, in greens, with
// the author line under it. Shown only in a terminal wide enough to hold it;
// piped runs and narrow terminals get the one-line version instead.

const GLYPHS = {
  B: ["██████╗ ", "██╔══██╗", "██████╔╝", "██╔══██╗", "██████╔╝", "╚═════╝ "],
  I: ["██╗", "██║", "██║", "██║", "██║", "╚═╝"],
  T: ["████████╗", "╚══██╔══╝", "   ██║   ", "   ██║   ", "   ██║   ", "   ╚═╝   "],
  E: ["███████╗", "██╔════╝", "█████╗  ", "██╔══╝  ", "███████╗", "╚══════╝"],
  R: ["██████╗ ", "██╔══██╗", "██████╔╝", "██╔══██╗", "██║  ██║", "╚═╝  ╚═╝"],
  G: [" ██████╗ ", "██╔════╝ ", "██║  ███╗", "██║   ██║", "╚██████╔╝", " ╚═════╝ "],
  O: [" ██████╗ ", "██╔═══██╗", "██║   ██║", "██║   ██║", "╚██████╔╝", " ╚═════╝ "],
  U: ["██╗   ██╗", "██║   ██║", "██║   ██║", "██║   ██║", "╚██████╔╝", " ╚═════╝ "],
  D: ["██████╗ ", "██╔══██╗", "██║  ██║", "██║  ██║", "██████╔╝", "╚═════╝ "],
};

// Light to deep green, one shade per row, like the ridges of a bitter gourd.
const GREENS = [156, 120, 84, 77, 71, 65];

export const AUTHOR = "Kamalpreet Singh";

export function wordRows(word) {
  return GLYPHS[word[0]].map((_, row) => [...word].map((ch) => GLYPHS[ch][row]).join(" ").trimEnd());
}

export function bannerWidth() {
  return Math.max(...["BITTER", "GOURD"].flatMap(wordRows).map((r) => [...r].length));
}

export function banner({ version, color = true, indent = "  " } = {}) {
  const paint = (code, s) => (color ? `\x1b[38;5;${code}m${s}\x1b[0m` : s);
  const dim = (s) => (color ? `\x1b[2m${s}\x1b[0m` : s);
  const lines = [""];
  for (const word of ["BITTER", "GOURD"]) wordRows(word).forEach((r, i) => lines.push(indent + paint(GREENS[i], r)));
  lines.push("");
  lines.push(indent + dim(`v${version}  ·  created by ${AUTHOR}`));
  lines.push("");
  return lines.join("\n");
}

// The banner when there is room for it, otherwise the plain version line.
export function opening({ version, output = process.stdout, env = process.env }) {
  const fits = output.isTTY && (output.columns || 80) >= bannerWidth() + 4;
  if (!fits || env.BITTERGOURD_PLAIN_PROMPTS) return `create-bittergourd v${version}  ·  created by ${AUTHOR}`;
  return banner({ version, color: !env.NO_COLOR });
}

// What Bittergourd is, shown before the first question. Kept under 76
// columns so it reads cleanly in a standard terminal.
export function intro({ color = true } = {}) {
  const bold = (s) => (color ? `\x1b[1m${s}\x1b[0m` : s);
  const dim = (s) => (color ? `\x1b[2m${s}\x1b[0m` : s);
  return [
    "  Bittergourd turns this empty folder into a project that AI coding agents",
    "  can work in safely from the first commit. It works with Claude Code,",
    "  Codex, Cursor and GitHub Copilot.",
    "",
    `  ${bold("What you get")}`,
    "  - Folders for each part you build: web, backend, mobile.",
    "  - A .gourd/ folder of instructions for your agents: skills for planning,",
    "    test-first work, docs and releases, and best-practice guides for the",
    "    stacks you pick.",
    "  - Git hooks and checks that keep the rules: no commits on main, a plan",
    "    before code, tests with every change, docs that match the code.",
    "",
    `  ${bold("What it doesn't do")}`,
    "  It installs no packages and writes no app code. Your coding agent writes",
    "  the code later, following the instructions.",
    "",
    `  ${bold("How it works")}`,
    "  A few questions, about two minutes, then a summary. Nothing is written",
    "  until you confirm it.",
    dim("  Press Ctrl-C to quit at any time."),
    "",
  ].join("\n");
}
