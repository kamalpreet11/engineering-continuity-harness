// Line-based terminal prompts with no dependencies. They work the same in a
// real terminal and with answers piped on stdin, which is how the simulation
// drives the wizard.

import { createInterface } from "node:readline";

export function createPrompter({ input = process.stdin, output = process.stdout } = {}) {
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
      options.forEach((o, i) => say(`  ${i + 1}) ${o.label}${o.hint ? `  - ${o.hint}` : ""}`));
      for (;;) {
        const v = await ask(`  Choose 1-${options.length} (${initial + 1}): `);
        const n = v === "" ? initial + 1 : Number(v);
        if (Number.isInteger(n) && n >= 1 && n <= options.length) return options[n - 1].value;
        say("  Enter one of the numbers above.");
      }
    },
    async multiselect(message, options, { initial = [], min = 0 } = {}) {
      say(`? ${message}`);
      options.forEach((o, i) => say(`  ${i + 1}) ${o.label}${o.hint ? `  - ${o.hint}` : ""}`));
      const defaults = options.map((o, i) => (initial.includes(o.value) ? i + 1 : null)).filter(Boolean);
      for (;;) {
        const v = await ask(`  Choose numbers, comma-separated${defaults.length ? ` (${defaults.join(",")})` : min ? "" : ", or blank for none"}: `);
        const picks = v === "" ? defaults : v.split(/[\s,]+/).filter(Boolean).map(Number);
        const valid = picks.every((n) => Number.isInteger(n) && n >= 1 && n <= options.length);
        if (valid && new Set(picks).size >= min) return [...new Set(picks)].sort((a, b) => a - b).map((n) => options[n - 1].value);
        say(min ? `  Pick at least ${min}, using the numbers above.` : "  Use the numbers above.");
      }
    },
    async confirm(message, { initial = true } = {}) {
      for (;;) {
        const v = (await ask(`? ${message} (${initial ? "Y/n" : "y/N"}): `)).toLowerCase();
        if (v === "") return initial;
        if (["y", "yes"].includes(v)) return true;
        if (["n", "no"].includes(v)) return false;
        say("  Answer y or n.");
      }
    },
    close() { rl.close(); },
  };
}
