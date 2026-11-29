// Drives the keyboard prompts through a fake terminal: a stream that says it
// is a TTY and accepts raw mode. Each step waits for its question to appear,
// then types keys. Prints the answers as JSON. Used by simulate.mjs.

import { PassThrough, Writable } from "node:stream";
import { createPrompter } from "../src/prompts.mjs";
import { askComponentFollowUps } from "../src/wizard.mjs";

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

// Mobile: Android native only (move to it, toggle), then App ID default.
let typing = typeWhen("Which mobile apps?", [SPACE, ENTER]);
typeWhen("App ID", [ENTER]);
result.androidOnly = await askComponentFollowUps(p, "mobile", "pocket-garden");
await typing;

// Mobile: iOS native only, by moving down once.
typing = typeWhen("Which mobile apps?", [DOWN, SPACE, ENTER]);
typeWhen("App ID", ["com.acme.ios", ENTER]);
result.iosOnly = await askComponentFollowUps(p, "mobile", "pocket-garden");
await typing;

// Mobile: enter with nothing picked, then KMP plus Android (refused), then
// untoggle Android and confirm KMP alone.
typing = typeWhen("Which mobile apps?", [ENTER, SPACE, UP, SPACE, ENTER, DOWN, SPACE, ENTER]);
typeWhen("App ID", [ENTER]);
result.kmp = await askComponentFollowUps(p, "mobile", "pocket-garden");
await typing;
result.sawEmptyError = screen.includes("Pick at least one. Press space to select");
result.sawKmpError = screen.includes("Kotlin Multiplatform already covers");

// Single select: three options, down twice lands on the third.
typing = typeWhen("Pick one", [DOWN, DOWN, ENTER]);
result.select = await p.select("Pick one", [{ value: "a", label: "A" }, { value: "b", label: "B" }, { value: "c", label: "C" }]);
await typing;

// Multiselect defaults stay on; "a" toggles all, a second "a" clears all.
typing = typeWhen("Agents", ["a", "a", SPACE, ENTER]);
result.agents = await p.multiselect("Agents", [{ value: "claude", label: "Claude Code" }, { value: "codex", label: "Codex" }], { initial: ["claude"], min: 1 });
await typing;

// Long hints are cut to the terminal width so rows never wrap.
const rows = screen.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "").split(/\r?\n|\r/);
result.widest = Math.max(...rows.map((r) => r.length));
result.summaryShown = screen.includes("Which mobile apps?") && /Which mobile apps\?.*Android \(native\)/.test(screen.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, ""));

p.close();
process.stdout.write(JSON.stringify(result));
process.exit(0);
