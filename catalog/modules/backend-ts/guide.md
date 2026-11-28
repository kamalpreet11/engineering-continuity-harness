---
title: Backend API (TypeScript)
last_verified: 2026-11-28
status: draft
---

# Backend API: TypeScript

An HTTP API on Node in TypeScript, packaged as a Docker image and run behind Caddy.

## Tooling

- Node: the current Active LTS, pinned in `.nvmrc`, `engines` and the Docker base image. Commit the lockfile; CI runs `npm ci`.
- TypeScript `strict`, ES modules. Build with `tsc` (or `tsup`) to `dist/`; run `node dist/server.js` in production, never a TypeScript runner.
- ESLint with `typescript-eslint`, Prettier.
- Scripts the harness relies on: `build` and `test` (`vitest run`).

## Structure

```
src/
  server.ts        starts the app, handles SIGTERM
  app.ts           builds the app (routes, plugins) so tests can create it without listening
  config.ts        reads and validates env once at startup
  modules/<name>/  routes.ts, service.ts, repository.ts, schema.ts, *.test.ts
  db/              connection, migrations
  lib/             logging, errors, analytics
```

Routes handle HTTP only. Services hold the rules. Repositories are the only code that talks to the database.

## Practices

- **Framework:** Fastify, for its schema-first validation, speed and plugin model. Every route declares request and response schemas (Zod or TypeBox); the OpenAPI document is generated from them.
- **Config** validated with Zod at startup. A missing or malformed variable stops the process with a clear message.
- **Errors:** one error handler returning `application/problem+json`. Never leak stack traces or SQL errors to clients.
- **Logging:** structured JSON (pino) with a request ID on every line. No personal data in logs.
- **Health:** `GET /healthz` (process is up) and `GET /readyz` (dependencies reachable). Caddy and the deploy script use them.
- **Shutdown:** on SIGTERM stop accepting requests, finish in-flight ones, close the database pool, then exit.
- **Security:** validate all input; parameterised queries only; rate-limit auth and write routes; CORS allow-list, not `*`; security headers; use a maintained auth library or provider, never home-made crypto; run `npm audit` in CI.
- **API evolution:** additive changes only on a published version. Mobile apps stay installed for months, so breaking changes need a new version path or field.
- **Time:** store and send UTC (ISO 8601); convert at the edge.

## Testing

- Vitest. Unit-test services with fake repositories.
- Integration tests call the app through `app.inject()` against a real Postgres in Docker (Compose or Testcontainers), each test in a transaction or a fresh schema.
- Contract: response schemas are enforced in tests, so a breaking change fails a test.

## Docker

Multi-stage: build with dev dependencies, run with `npm ci --omit=dev` on a slim Node image, as a non-root user, with `HEALTHCHECK` on `/healthz`. One image, promoted from staging to production.
