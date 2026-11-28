---
title: Web app (Next.js)
last_verified: 2026-11-28
status: draft
---

# Web app: Next.js

A Next.js app using the App Router, in TypeScript, self-hosted as a Node server behind Caddy.

## Tooling

- Node: the current Active LTS, pinned in `.nvmrc` and `engines`. Commit the lockfile; CI runs `npm ci`.
- TypeScript `strict`. ESLint with the Next.js config; Prettier for formatting.
- `next.config` sets `output: "standalone"` so the Docker image carries only what the server needs.
- Scripts the harness relies on: `build` (`next build`) and `test` (`vitest run`).

## Structure

```
src/
  app/            routes: page.tsx, layout.tsx, loading.tsx, error.tsx, route.ts
  features/       feature logic and components, with tests
  lib/            server-only code (db, auth, analytics server side), marked with "server-only"
  components/ui/  shared primitives
```

## Practices

- **Server Components by default.** Add `"use client"` only to the leaf that needs state, effects or browser APIs.
- **Data:** fetch in Server Components or route handlers. Be explicit about caching on every fetch and route (`cache`, `revalidate`, `dynamic`) rather than relying on defaults, which have changed between versions.
- **Mutations:** Server Actions or route handlers, always validating input with Zod and checking auth inside the action. A Server Action is a public endpoint.
- **Secrets** stay on the server. Only `NEXT_PUBLIC_` variables reach the browser. Import `server-only` in modules that must never be bundled for the client.
- **Errors and loading:** `error.tsx` and `loading.tsx` per route segment that fetches.
- **Metadata** through the Metadata API; images through `next/image` with explicit sizes.
- **Accessibility and test IDs** as in the React guide: semantic HTML, labels, `data-testid="screen-element"`.
- **Middleware** stays small: redirects and auth checks only.

## Testing

- Vitest + React Testing Library for components and pure logic. Async Server Components are covered by Playwright flows rather than unit tests.
- End-to-end flows in `engineering/e2e/playwright/`, with `BASE_URL` pointing at `next start` locally or at staging.

## Hosting

Build once with `next build`, package `.next/standalone` plus `public/` and `.next/static` in a Docker image, run it behind Caddy. Runtime config comes from environment variables, so the same image promotes from staging to production.
