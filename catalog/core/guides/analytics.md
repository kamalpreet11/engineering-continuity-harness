---
title: Analytics
last_verified: 2026-11-28
status: draft
---

# Analytics

The harness defines what good analytics looks like. The user decides where data goes (`.gourd/providers/analytics/destinations.yaml`), and "later" is a valid answer.

## Kinds

| Kind | Covers |
| --- | --- |
| `product_events` | What users do in the app |
| `traffic` | Page views, sources, referrers |
| `crashes` | Crash reports and handled errors |
| `performance` | App start time, web vitals, API latency |
| `attribution` | UTM tags and campaign conversions |

## Rules

- **One tracking plan:** `docs/analytics/events.yaml`. Every event has `name`, `purpose`, `owner` and typed `properties` (`string`, `number`, `integer`, `boolean`, `datetime`, `enum`), and every property declares `pii`.
- **One naming convention:** `object_action` in snake_case, past tense: `list_created`, `invite_sent`.
- **Common properties** on every event: `env`, `platform`, `app_version`, `anonymous_id`. The wrapper adds them; callers don't.
- **One internal API:** code calls `analytics.track(name, properties)` only. Vendor adapters sit behind it, and one event can go to several destinations.
- **Safe defaults:** local writes JSON lines to `.gourd/local/events.jsonl`; staging goes to a separate destination or nowhere; only production sends real data.
- **No personal data.** No names, emails, phone numbers, precise location or free text. Use the anonymous ID.
- **Consent first.** Nothing is tracked until the user opts in (GDPR, Quebec Law 25). The wrapper drops events until consent is recorded.
- **Tested.** Plans list the events a feature must emit; end-to-end tests read the local event file to check them.

## The wrapper

Each module that tracks events has one small `analytics` module with:

- `track(name, props)`: validates the name against a generated list of known events in debug builds, adds common properties, checks consent, and fans out to adapters.
- `setConsent(granted)`.
- A `LocalFileAdapter` for local, a `NoopAdapter` for staging, and one adapter per production destination.

## Gates

`gourd verify` fails when code tracks an event that isn't in the plan, when a name breaks the convention, or when a property is flagged `pii: true`.
