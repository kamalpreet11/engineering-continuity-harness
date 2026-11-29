---
name: gourd-mobile-testing
description: "Use whenever you write or fix tests in the Android or KMP app: ViewModel tests with orbit-test, Flow and repository tests with Turbine, coroutine timing with kotlinx-coroutines-test, fakes, Compose UI tests or screenshot tests. Also use it when a test is flaky, hangs, or fails with 'unconsumed events' or 'unfinished intents', and before writing the red tests in gourd-tdd for mobile code."
---

# Testing mobile code

Tests are written first (gourd-tdd), run on every `gourd verify` through each module's `unitTests` task, and must be fast and deterministic. Three libraries cover almost everything:

| What you test | Tool | Reference |
| --- | --- | --- |
| A ViewModel (intents, onCreate, state, side effects) | `orbit-test` (built on Turbine) | `references/orbit-test.md` |
| A `Flow`, a repository, a fake's recorded calls | Turbine | `references/turbine.md` |
| Timing, dispatchers, delays, `Main` | `kotlinx-coroutines-test` | `references/coroutines-test.md` |
| A screen's UI and components | Compose UI test, screenshot tests | `references/compose-ui-test.md` |
| Platform setup (JUnit rules, Robolectric, commonTest) | | `references/android.md`, `references/kmp.md` |

## What each layer needs

| Code | Tests |
| --- | --- |
| ViewModel | One test per intent and per onCreate path: loading, success, each error, each side effect. Build it with the real use cases on fake repositories. Seed the state you need instead of replaying earlier intents. |
| Use case | Each rule, error and mapping, against repository fakes; Turbine for flows. |
| Repository (middleware impl) | Against fake data sources: mapping, caching, error translation into `DataResult`, Flow emissions with Turbine. |
| Data source | Integration tests against the real thing where it's cheap: Room in-memory or SQLDelight in-memory driver, Ktor `MockEngine` for HTTP. |
| Screen (`*Screen` composable) | UI test of the stateless screen: given a state, the right things show; clicking calls the right callback. |
| Design-system component | Screenshot test per variant and theme (gourd-mobile-design-system). |
| Navigation | ViewModel emits the navigation side effect (unit test); the graph provider maps it (covered by an end-to-end flow). |
| User journeys | Maestro flows in `engineering/e2e/maestro/` (gourd-e2e). |

## Rules

- **Fakes, not mocks**, for code you own. A fake implements the `-api` interface with in-memory behaviour and lives in the `-api`'s `testFixtures` (Android) or `<name>-testing` module (KMP), so every consumer shares one. Mocking libraries are only for third-party types you can't fake.
- **Control time and threads.** Inject dispatchers (a `DispatcherProvider` from `:core:coroutines`) and never hard-code `Dispatchers.IO`. In tests, everything runs on the `runTest` scheduler, so delays are skipped and order is deterministic.
- **Consume everything.** orbit-test and Turbine fail on unconsumed emissions. That's the point: an unexpected state change is a bug. Reach for `cancelAndIgnoreRemainingItems()` only when a source is genuinely infinite and you can't make it finite.
- **No sleeps, no real network, no real clock.** Wait on conditions; inject a `Clock`.
- **Name tests for behaviour**: `` `shows error when refresh fails` ``. Given / when / then, one behaviour per test.
- **Infinite flows**: give the ViewModel a fake whose flow is finite (emits a fixed list and completes), or join/cancel the intent's job.
- **A bug fix starts with a failing test** that reproduces it.

## Common failures

| Symptom | Cause | Fix |
| --- | --- | --- |
| "Unconsumed events found" | A state or side effect you didn't assert | Assert it, or `skipItems(n)` if it's irrelevant to this test |
| Test fails "intent still running" / times out | An intent collecting an infinite flow | Finite fake flow, or `job.join()` / `job.cancel()` |
| Initial-state assertion fails | Seeded state differs from what you expected, or onCreate ran | Initial state is checked automatically; seed it explicitly; call `runOnCreate()` only when testing onCreate |
| Flaky timing | Real dispatcher or `delay` outside the test scheduler | Inject the test dispatcher; use the `TestScope` |
| StateFlow test misses a value | StateFlow conflates equal or rapid values | Assert the final state, or test the upstream flow |
