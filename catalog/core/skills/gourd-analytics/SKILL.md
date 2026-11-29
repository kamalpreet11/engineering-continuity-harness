---
name: gourd-analytics
description: "Use when a task adds or changes behaviour users can see. Updates the tracking plan, the analytics.track() calls and the tests together."
---

# Analytics

Rules: `.gourd/guides/analytics.md`. Destinations: `.gourd/providers/analytics/destinations.yaml`.

**Check first whether analytics is on.** If `kinds` in the destinations file is empty, the user turned analytics off at setup. Don't add events or tracking code; write "none" under the plan's analytics events. If the user asks for analytics later, it's turned on with `analytics: true` in `.gourd/manifest.yaml` and `.gourd/bin/gourd upgrade`.

**Tools are often "later".** A kind whose destination is `later` has no tool yet: track through the wrapper, and events go to the local file only. When the user picks a tool, set it under `analytics` in the manifest, run `gourd upgrade`, and write that tool's adapter behind the wrapper.

1. Decide which events the change needs. Name them `object_action` in snake_case (`list_shared`). Reuse an existing event with a new property before inventing a new one.
2. Add each event to `docs/analytics/events.yaml` with `purpose`, `owner` and typed `properties`. Every property says `pii: true` or `pii: false`, and none may be `true`: personal data never goes to analytics.
3. In code, call only the module's `analytics.track("event_name", { ... })` wrapper. Never call a vendor SDK directly. If the module has no wrapper yet, create one as the guide describes.
4. Nothing is tracked before the user opts in.
5. Add the events to the plan's acceptance criteria, and assert them in the end-to-end flow by reading `.gourd/local/events.jsonl`.

## Gate

`gourd verify` fails when code tracks an event missing from the plan, when an event name breaks the convention, or when a property is flagged as PII.
