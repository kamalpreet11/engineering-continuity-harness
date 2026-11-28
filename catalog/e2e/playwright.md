---
title: Playwright
last_verified: 2026-11-28
status: draft
---

# Playwright (web end-to-end)

Lives in `engineering/e2e/playwright/` with its own `package.json`, so it doesn't pull test tooling into the app.

## Setting up the suite (first UI task only)

1. In `engineering/e2e/playwright/`: `npm init -y`, `npm i -D @playwright/test`, `npx playwright install --with-deps chromium`.
2. `playwright.config.ts`:
   - `use.baseURL: process.env.BASE_URL ?? "http://localhost:5173"`
   - headless (the default); `--headed` or `--ui` only when debugging locally
   - `trace: "on-first-retry"`, `screenshot: "only-on-failure"`
   - `retries: process.env.CI ? 1 : 0`; `forbidOnly: !!process.env.CI`
   - `webServer` to start the app locally when `BASE_URL` isn't set
3. Once `playwright.config.ts` exists, `gourd verify` runs `npx playwright test`.

## Writing flows

- One user goal per test file, in `tests/<feature>.spec.ts`.
- Tag in the title: `test("share a list @smoke", ...)`. `npx playwright test --grep @smoke` runs the critical path.
- Locate with `getByTestId`, `getByRole` or `getByLabel`. Never CSS chains or text that copywriters change.
- Use web-first assertions (`await expect(locator).toBeVisible()`); never `waitForTimeout`.
- Create test data through the API in a fixture, not through the UI, unless the UI is what's under test.
- Add an `@axe-core/playwright` check to smoke flows.

## Analytics assertions

After a flow, read `.gourd/local/events.jsonl` (one JSON event per line) and assert the plan's events fired with the right properties.
