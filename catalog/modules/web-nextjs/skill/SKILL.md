---
name: gourd-web-nextjs
description: "Use when working in a web module of kind web-nextjs, including creating it when its folder has only a README."
---

# Web module: Next.js

Read `.gourd/guides/web-nextjs.md` before writing code here.

## Creating the module (first task only)

From the module folder (path in `.gourd/manifest.yaml`); check `--help` if a flag has changed:

1. `npx create-next-app@latest . --ts --eslint --app --src-dir --import-alias "@/*"`
2. `npm i -D vitest @vitejs/plugin-react @testing-library/react @testing-library/user-event jsdom` and add `vitest.config.ts`.
3. Scripts: `"build": "next build"`, `"test": "vitest run"`. These are what `gourd verify` runs.
4. Set `output: "standalone"` in `next.config`.
5. Add `.nvmrc`, `src/lib/config.ts` (validated env), the analytics wrapper, and one passing test.
6. Run `.gourd/bin/gourd verify`, then update `docs/architecture/overview.md` and `docs/wiki/getting-started.md`.

## Every task

Follow gourd-task. Default to Server Components, validate every Server Action's input, and keep secrets in server-only modules.
