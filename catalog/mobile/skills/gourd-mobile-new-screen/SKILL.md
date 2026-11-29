---
name: gourd-mobile-new-screen
description: "Use when adding a screen or destination to an existing feature module in the Android or KMP app, or when turning a design or mockup into a working screen. Walks through the NavKey, State and SideEffect, Orbit ViewModel, route and stateless screen, graph provider entry, previews, ViewModel and UI tests, and analytics, in test-first order."
---

# Add a screen

The feature module exists (if not, use gourd-mobile-new-module). Branch and plan first (gourd-task); the plan lists the screen's states, events and analytics.

1. **Key.** Add the destination's `NavKey` to the feature's `-api` (`@Serializable`; on KMP, a new case of the feature's sealed key). Arguments are ids, not objects.
2. **Contract.** In `<screen>/<Screen>Contract.kt`: an `@Immutable` `State` with display-ready values and defaults for the first frame, and a `SideEffect` sealed interface for navigation and one-off messages.
3. **Red tests.** `<Screen>ViewModelTest` with `testWithInternalState`: onCreate loads and shows data, each error, each user event's state change or side effect. Use fakes from the `-api`'s fixtures. Run `./gradlew :feature:<name>:unitTests` and watch them fail. (gourd-mobile-testing)
4. **Use cases.** One per thing the screen loads or does (`ObserveCurrentUserUseCase`, `UpdateUserNameUseCase`) in the feature's `domain/` package, each with its own test against repository fakes. Reuse existing ones first. (gourd-mobile-domain)
5. **ViewModel.** `OrbitContainerHost<State, State, SideEffect>` whose constructor takes only use cases; onCreate observes data with `repeatOnSubscription`, one intent per user event, errors from `DataResult` mapped into state (gourd-mobile-orbit-mvi). Tests go green.
6. **UI.** `<Screen>Route` (collects state and side effects, maps side effects to callbacks) and a stateless `<Screen>Screen(state, callbacks, modifier)` built only from design-system components. Test tags on interactive elements. Previews for each state, light and dark. (gourd-mobile-compose-ui, gourd-mobile-design-system)
7. **Navigation.** Add an `entry<Key>` (Android: in the feature's `NavGraphProvider`; KMP: a `navigation<Key>` in the feature's Koin module, and confirm the key is covered by the feature's `SerializersModule`). Wire side-effect callbacks to the `Navigator`. (gourd-mobile-navigation)
8. **DI.** Register the use cases (Hilt: `@Inject constructor`; Koin: `factoryOf`) and the ViewModel: `@HiltViewModel` (assisted injection if it takes the key) or `viewModelOf` / `viewModel { (key: K) -> ... }` in Koin. (gourd-mobile-di)
9. **UI test.** A Compose test of the stateless screen for the main interaction; an end-to-end Maestro flow if this screen is on a critical journey (gourd-e2e).
10. **Analytics.** Events from the plan go in `docs/analytics/events.yaml` and are tracked from the ViewModel through the analytics wrapper (gourd-analytics).
11. **Verify and docs.** `.gourd/bin/gourd verify`; update the wiki page for the journey and the architecture overview if the flow changed (gourd-docs).
