---
name: gourd-web-react-vite
description: "Use when working in a web module of kind web-react-vite, including creating it when its folder has only a README."
---

# Web module: React + Vite

Read `.gourd/guides/web-react-vite.md` before writing code here.

## Creating the module (first task only)

Run these from the module folder (its path is in `.gourd/manifest.yaml`). Check each tool's `--help` if a flag has changed.

1. `npm create vite@latest . -- --template react-ts`
2. Add the test stack: `npm i -D vitest @testing-library/react @testing-library/user-event @testing-library/jest-dom jsdom msw`.
3. Set scripts: `"build": "tsc -b && vite build"`, `"test": "vitest run"`, `"lint": "eslint ."`. These are what `gourd verify` runs.
4. Turn on `strict` and `noUncheckedIndexedAccess` in `tsconfig`.
5. Add `.nvmrc` with the Node LTS major, and `engines` in `package.json`.
6. Create `src/config.ts` (validated env), `src/shared/analytics.ts` (the wrapper from `.gourd/guides/analytics.md`) and one passing smoke test.
7. Run `.gourd/bin/gourd verify`; the module now builds and tests instead of being skipped.
8. Update `docs/architecture/overview.md` and `docs/wiki/getting-started.md` with how to run it.

## Every task

Follow gourd-task. Keep features in `src/features/<name>/` with their tests, and put `data-testid` on anything a flow touches.
