---
name: gourd-backend-ts
description: "Use when working in a backend module of kind backend-ts, including creating it when its folder has only a README."
---

# Backend module: TypeScript

Read `.gourd/guides/backend-ts.md` (and `.gourd/guides/postgres.md` if the module uses Postgres) before writing code here.

## Creating the module (first task only)

From the module folder (path in `.gourd/manifest.yaml`):

1. `npm init -y`, set `"type": "module"`, add `engines` and `.nvmrc`.
2. `npm i fastify zod pino` and `npm i -D typescript vitest @types/node tsx eslint typescript-eslint prettier`.
3. `tsconfig.json` with `strict`, `module`/`moduleResolution` `NodeNext`, `outDir: dist`.
4. Scripts: `"build": "tsc -p tsconfig.json"`, `"test": "vitest run"`, `"dev": "tsx watch src/server.ts"`, `"start": "node dist/server.js"`.
5. Create `src/app.ts`, `src/server.ts`, `src/config.ts`, `/healthz` and `/readyz` routes, and a test that calls `/healthz` through `app.inject()`.
6. If the manifest says `database: postgres`: add `engineering/infra/local/compose.yaml` with Postgres, the migration tool, and `/readyz` checking the pool.
7. Add a multi-stage `Dockerfile`.
8. Run `.gourd/bin/gourd verify`, then update `docs/architecture/overview.md` and `docs/wiki/getting-started.md`.

## Every task

Follow gourd-task. New endpoints get request and response schemas and an integration test; schema changes get a migration and a test that runs it.
