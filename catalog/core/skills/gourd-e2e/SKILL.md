---
name: gourd-e2e
description: "Use when a task touches a screen, page or user flow. Write the Playwright or Maestro flow first, using the shared conventions for test IDs, tags and environment variables."
---

# End-to-end flows

End-to-end tests live in `engineering/e2e/` and cover what a user does across surfaces. Write the flow before the UI code, run it, and confirm it fails.

## Conventions for both suites

- **Selectors:** stable test IDs, never visible text or layout. Web: `data-testid`. Compose: `Modifier.testTag`. SwiftUI: `.accessibilityIdentifier`. Name them `screen-element` (`list-share-button`).
- **Tags:** every flow is `smoke` (critical path, runs after each deploy) or `regression` (everything else).
- **Environment:** the target comes from environment variables, so one suite runs against local and staging. Web: `BASE_URL`. Mobile: `-e API_URL=...`.
- **Data:** each flow creates what it needs and doesn't depend on another flow having run.
- **Headless** by default. Headed mode is for local debugging only.
- **Analytics:** if the plan lists events, assert them by reading the local event file (`.gourd/local/events.jsonl`) after the flow.

## Suites

- Web: Playwright in `engineering/e2e/playwright/`. Details: `.gourd/guides/playwright.md`.
- Mobile: Maestro in `engineering/e2e/maestro/`. Details: `.gourd/guides/maestro.md`.

If the suite folder has no config yet, create it as the guide describes; `gourd verify` starts running it as soon as the config file exists.
