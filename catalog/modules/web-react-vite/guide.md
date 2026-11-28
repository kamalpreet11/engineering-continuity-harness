---
title: Web app (React + Vite)
last_verified: 2026-11-28
status: draft
---

# Web app: React + Vite

A single-page app built with Vite, written in TypeScript. It talks to the backend over HTTP and is served as static files behind Caddy.

## Tooling

- Node: the current Active LTS, pinned in `.nvmrc` and `package.json` `engines`. Commit `package-lock.json`; CI runs `npm ci`.
- TypeScript with `strict: true` and `noUncheckedIndexedAccess: true`. No `any` without a comment saying why.
- ESLint (flat config) with `typescript-eslint` and `eslint-plugin-react-hooks`; Prettier for formatting. Lint is part of `npm test` or its own script that CI runs.
- Scripts the harness relies on: `build` (`tsc -b && vite build`) and `test` (`vitest run`). Keep these names.

## Structure

```
src/
  app/          entry, router, providers, error boundary
  features/     one folder per feature: components, hooks, api, tests together
  shared/       UI primitives, utilities, the analytics wrapper
  config.ts     reads import.meta.env once, validates it
```

Organise by feature, not by file type. A feature folder owns its components, hooks, API calls and tests.

## Practices

- **Server state** with TanStack Query: caching, retries and invalidation in one place. Component state with `useState`/`useReducer`. Add a global store only when two distant features share client-only state.
- **Routing** with React Router (data routers) or TanStack Router, routes lazy-loaded so each page is its own chunk.
- **Forms** with React Hook Form and a Zod schema shared with the API types where possible.
- **API calls** go through one typed client in `shared/api`. Base URL comes from `VITE_API_URL`.
- **Config:** only `VITE_`-prefixed variables reach the browser, so never put a secret there. Validate config at startup and fail loudly.
- **Errors:** an error boundary per route, and a user-facing message for every failed request.
- **Accessibility:** semantic HTML first, labels on every input, visible focus, keyboard reachable. Run axe in the Playwright smoke flow.
- **Test IDs:** `data-testid="screen-element"` on anything an end-to-end flow touches.
- **Performance:** watch the bundle (`vite build` reports chunk sizes), lazy-load heavy routes, use responsive images.

## Testing

- Vitest + React Testing Library + `@testing-library/user-event`, jsdom environment. Query by role and label, the way users find things.
- Mock the network at the edge with MSW, not by mocking your own modules.
- End-to-end flows live in `engineering/e2e/playwright/` (gourd-e2e).

## Environments

`.env.local`, `.env.staging`, `.env.production` are never committed; `engineering/infra/<env>/.env.example` lists the keys. One build per environment, or one build with runtime config served from `/config.json` if you want to promote the exact same artifact (preferred).
