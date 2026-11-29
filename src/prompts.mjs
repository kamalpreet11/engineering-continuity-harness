// Terminal prompts with no dependencies.
//
// In a real terminal, choices are picked with the keyboard: up/down (or k/j)
// to move, space to toggle, enter to confirm. When stdin or stdout is not a
// terminal (answers piped in, as the simulation does), the same questions fall
// back to numbered, line-based answers. Set BITTERGOURD_PLAIN_PROMPTS=1 to
// force the line-based mode in a terminal.

import { createInterface, emitKeypressEvents } from "node:readline";

const ESC = "\x1b[";
const style = (on, code, s) => (on ? `${ESC}${code}m${s}${ESC}0m` : s);

export function createPrompter({ input = process.stdin, output = process.stdout, env = process.env } = {}) {
  const interactive = Boolean(input.isTTY && output.isTTY && typeof input.setRawMode === "function" && !env.BITTERGOURD_PLAIN_PROMPTS);
  return interactive ? keyboardPrompter(input, output) : linePrompter(input, output);
}

// Shared answer checks, so both modes accept and refuse the same things.
function checkPicks(values, { min = 0, validate } = {}) {
  if (values.length < min) return min === 1 ? "Pick at least one." : `Pick at least ${min}.`;
  return validate?.(values) || null;
}

function confirmText(v, initial) {
  v = v.toLowerCase();
  if (v === "") return initial;
  if (["y", "yes"].includes(v)) return true;
  if (["n", "no"].includes(v)) return false;
  return null;
}

// ---------------------------------------------------------------------------
// Line mode: numbered answers, one per line. Works with piped stdin.

function linePrompter(input, output) {
  const rl = createInterface({ input, terminal: false });
  const queue = [];
  const waiters = [];
  let closed = false;
  rl.on("line", (line) => (waiters.length ? waiters.shift()(line) : queue.push(line)));
  rl.on("close", () => { closed = true; while (waiters.length) waiters.shift()(null); });

  const say = (s = "") => output.write(s + "\n");
  const nextLine = () =>
    queue.length ? Promise.resolve(queue.shift()) : closed ? Promise.resolve(null) : new Promise((r) => waiters.push(r));

  async function ask(label) {
    output.write(label);
    const line = await nextLine();
    if (line === null) throw new Error("input ended before the wizard finished");
    if (!output.isTTY) output.write("\n");
    return line.trim();
  }

  const list = (options) => options.forEach((o, i) => say(`  ${i + 1}) ${o.label}${o.hint ? `  - ${o.hint}` : ""}`));

  return {
    say,
    async text(message, { initial = "", validate } = {}) {
      for (;;) {
        const v = (await ask(`? ${message}${initial ? ` (${initial})` : ""}: `)) || initial;
        const err = validate?.(v);
        if (!err) return v;
        say(`  ${err}`);
      }
    },
    async select(message, options, { initial = 0 } = {}) {
      say(`? ${message}`);
      list(options);
      for (;;) {
        const v = await ask(`  Choose 1-${options.length} (${initial + 1}): `);
        const n = v === "" ? initial + 1 : Number(v);
        if (Number.isInteger(n) && n >= 1 && n <= options.length) return options[n - 1].value;
        say("  Enter one of the numbers above.");
      }
    },
    async multiselect(message, options, { initial = [], min = 0, validate } = {}) {
      say(`? ${message}`);
      list(options);
      const defaults = options.map((o, i) => (initial.includes(o.value) ? i + 1 : null)).filter(Boolean);
      for (;;) {
        const v = await ask(`  Choose numbers, comma-separated${defaults.length ? ` (${defaults.join(",")})` : min ? "" : ", or blank for none"}: `);
        const picks = v === "" ? defaults : v.split(/[\s,]+/).filter(Boolean).map(Number);
        if (!picks.every((n) => Number.isInteger(n) && n >= 1 && n <= options.length)) { say("  Use the numbers above."); continue; }
        const values = [...new Set(picks)].sort((a, b) => a - b).map((n) => options[n - 1].value);
        const err = checkPicks(values, { min, validate });
        if (!err) return values;
        say(`  ${err}`);
      }
    },
    async confirm(message, { initial = true } = {}) {
      for (;;) {
        const v = confirmText(await ask(`? ${message} (${initial ? "Y/n" : "y/N"}): `), initial);
        if (v !== null) return v;
        say("  Answer y or n.");
      }
    },
    close() { rl.close(); },
  };
}

// ---------------------------------------------------------------------------
// Keyboard mode: arrow keys, space and enter. Needs a real terminal.

function keyboardPrompter(input, output) {
  const color = !process.env.NO_COLOR;
  const cyan = (s) => style(color, "36", s);
  const dim = (s) => style(color, "2", s);
  const red = (s) => style(color, "31", s);
  const bold = (s) => style(color, "1", s);
  const say = (s = "") => output.write(s + "\n");

  // Restore the terminal if the process exits mid-question.
  let raw = false;
  const restore = () => {
    if (raw) { try { input.setRawMode(false); } catch {} raw = false; }
    output.write(`${ESC}?25h`);
  };
  process.on("exit", restore);

  async function line(label) {
    const rl = createInterface({ input, output, terminal: true });
    const answer = await new Promise((resolve) => {
      rl.on("SIGINT", () => { rl.close(); restore(); output.write("\n"); process.exit(130); });
      rl.question(label, resolve);
    });
    rl.close();
    return answer.trim();
  }

  // Draws a list and handles keys until onKey returns a result.
  function pick({ message, help, options, render, onKey }) {
    return new Promise((resolve) => {
      let error = "";
      let drawn = 0;
      const width = () => Math.max(20, (output.columns || 80) - 1);

      const draw = (final) => {
        if (drawn) output.write(`${ESC}${drawn}A\r${ESC}J`);
        if (final !== undefined) {
          output.write(`${cyan("?")} ${bold(message)} ${cyan(final)}\n`);
          drawn = 0;
          return;
        }
        const w = width();
        const cut = (t) => (t.length > w ? t.slice(0, w - 1) + "…" : t);
        const rows = [`${cyan("?")} ${bold(cut(message).slice(0, w - 2))}`];
        options.forEach((o, i) => rows.push(render(o, i, w)));
        rows.push(error ? red(cut(`  ${error}`)) : dim(cut(`  ${help}`)));
        output.write(rows.join("\n") + "\n");
        drawn = rows.length;
      };

      emitKeypressEvents(input);
      input.setRawMode(true);
      raw = true;
      input.resume();
      output.write(`${ESC}?25l`);

      const done = (value, summary) => {
        input.removeListener("keypress", handler);
        input.setRawMode(false);
        raw = false;
        input.pause();
        draw(summary);
        output.write(`${ESC}?25h`);
        resolve(value);
      };

      const handler = (str, key = {}) => {
        if (key.ctrl && key.name === "c") { restore(); output.write("\n"); process.exit(130); }
        const result = onKey(str, key);
        if (result?.error !== undefined) error = result.error;
        else error = "";
        if (result?.done) return done(result.value, result.summary);
        draw();
      };
      input.on("keypress", handler);
      draw();
    });
  }

  const move = (key, str, cursor, n) => {
    if (key.name === "up" || str === "k") return (cursor - 1 + n) % n;
    if (key.name === "down" || str === "j" || key.name === "tab") return (cursor + 1) % n;
    if (key.name === "home") return 0;
    if (key.name === "end") return n - 1;
    return cursor;
  };
  // One option row, cut to the terminal width so a long hint never wraps
  // (a wrapped row would break the redraw).
  const row = (prefix, prefixLen, label, labelStyle, hintText, width) => {
    let room = width - prefixLen;
    if (label.length > room) return prefix + labelStyle(label.slice(0, Math.max(1, room - 1)) + "…");
    room -= label.length;
    let h = hintText ? `  ${hintText}` : "";
    if (h.length > room) h = room > 3 ? h.slice(0, room - 1) + "…" : "";
    return prefix + labelStyle(label) + dim(h);
  };

  return {
    say,
    async text(message, { initial = "", validate } = {}) {
      for (;;) {
        const v = (await line(`${cyan("?")} ${bold(message)}${initial ? dim(` (${initial})`) : ""}: `)) || initial;
        const err = validate?.(v);
        if (!err) return v;
        say(red(`  ${err}`));
      }
    },
    select(message, options, { initial = 0 } = {}) {
      let cursor = initial;
      return pick({
        message,
        help: "up/down to move, enter to choose",
        options,
        render: (o, i, width) => {
          const here = i === cursor;
          return row(`${here ? cyan("›") : " "} `, 2, o.label, here ? cyan : (x) => x, o.hint, width);
        },
        onKey: (str, key) => {
          if (key.name === "return" || key.name === "enter") return { done: true, value: options[cursor].value, summary: options[cursor].label };
          const n = Number(str);
          if (Number.isInteger(n) && n >= 1 && n <= options.length) cursor = n - 1;
          else cursor = move(key, str, cursor, options.length);
          return null;
        },
      });
    },
    multiselect(message, options, { initial = [], min = 0, validate } = {}) {
      let cursor = 0;
      const on = new Set(options.map((o, i) => (initial.includes(o.value) ? i : -1)).filter((i) => i >= 0));
      return pick({
        message,
        help: "up/down to move, space to toggle, a for all, enter to confirm",
        options,
        render: (o, i, width) => {
          const here = i === cursor;
          const box = on.has(i) ? "[x]" : "[ ]";
          return row(`${here ? cyan("›") : " "} ${on.has(i) ? cyan(box) : box} `, 6, o.label, here ? cyan : (x) => x, o.hint, width);
        },
        onKey: (str, key) => {
          if (key.name === "space" || str === " ") { on.has(cursor) ? on.delete(cursor) : on.add(cursor); return null; }
          if (str === "a") { if (on.size === options.length) on.clear(); else options.forEach((_, i) => on.add(i)); return null; }
          if (key.name === "return" || key.name === "enter") {
            const picked = options.filter((_, i) => on.has(i));
            const values = picked.map((o) => o.value);
            const err = checkPicks(values, { min, validate });
            if (err) return { error: min && !values.length ? `${err} Press space to select, then enter.` : err };
            return { done: true, value: values, summary: picked.map((o) => o.label).join(", ") || "none" };
          }
          cursor = move(key, str, cursor, options.length);
          return null;
        },
      });
    },
    async confirm(message, { initial = true } = {}) {
      for (;;) {
        const v = confirmText(await line(`${cyan("?")} ${bold(message)} ${dim(initial ? "(Y/n)" : "(y/N)")}: `), initial);
        if (v !== null) return v;
        say(red("  Answer y or n."));
      }
    },
    close() { restore(); process.removeListener("exit", restore); },
  };
}
