// Drives the keyboard prompts through a fake terminal: a stream that says it
// is a TTY and accepts raw mode. Each step waits for its question to appear,
// then types keys. Prints the answers as JSON. Used by simulate.mjs.

import { PassThrough, Writable } from "node:stream";
import { createPrompter } from "../src/prompts.mjs";
import { askAgents, askCi, CI_INTRO } from "../src/wizard.mjs";

const UP = "\x1b[A", DOWN = "\x1b[B", SPACE = " ", ENTER = "\r";

const input = new PassThrough();
input.isTTY = true;
input.setRawMode = () => input;
let screen = "";
const listeners = [];
const output = new Writable({
  write(chunk, _enc, cb) {
    screen += chunk.toString();
    for (const l of [...listeners]) l();
    cb();
  },
});
output.isTTY = true;
output.columns = 60;

// Types keys once the screen shows `marker` past `from`, one key per tick so
// each lands in its own prompt the way a person's keystrokes do.
function typeWhen(marker, keys) {
  const from = screen.length;
  return new Promise((resolve) => {
    const check = async () => {
      if (!screen.slice(from).includes(marker)) return;
      listeners.splice(listeners.indexOf(check), 1);
      for (const k of keys) { input.write(k); await new Promise((r) => setTimeout(r, 5)); }
      resolve();
    };
    listeners.push(check);
    check();
  });
}

const p = createPrompter({ input, output, env: {} });
const result = {};

// Agents: Claude is on by default; move down to Codex and toggle it on.
let typing = typeWhen("Coding agents to support", [DOWN, SPACE, ENTER]);
result.agentsAdded = await askAgents(p);
await typing;

// Agents: clear Claude, press enter with nothing picked, then pick Cursor.
typing = typeWhen("Coding agents to support", [SPACE, ENTER, DOWN, DOWN, SPACE, ENTER]);
result.cursorOnly = await askAgents(p);
await typing;
result.sawEmptyError = screen.includes("Pick at least one. Press space to select");

// CI: no GitHub remote, so No is the default; move up to Yes.
typing = typeWhen("Run the checks on GitHub Actions too?", [UP, ENTER]);
result.ci = await askCi(p, null);
await typing;

// Single select: three options, down twice lands on the third.
typing = typeWhen("Pick one", [DOWN, DOWN, ENTER]);
result.select = await p.select("Pick one", [{ value: "a", label: "A" }, { value: "b", label: "B" }, { value: "c", label: "C" }]);
await typing;

// Multiselect defaults stay on; "a" toggles all, a second "a" clears all.
typing = typeWhen("Agents", ["a", "a", SPACE, ENTER]);
result.agents = await p.multiselect("Agents", [{ value: "claude", label: "Claude Code" }, { value: "codex", label: "Codex" }], { initial: ["claude"], min: 1 });
await typing;

// Long hints are cut to the terminal width so prompt rows never wrap. The CI
// intro is plain text printed once, not a prompt row, so it isn't measured.
const intro = new Set(CI_INTRO.split("\n"));
const rows = screen.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "").split(/\r?\n|\r/).filter((r) => !intro.has(r));
result.widest = Math.max(...rows.map((r) => r.length));
result.summaryShown = /Coding agents to support.*Claude Code, Codex/.test(screen.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, ""));

p.close();
process.stdout.write(JSON.stringify(result));
process.exit(0);
