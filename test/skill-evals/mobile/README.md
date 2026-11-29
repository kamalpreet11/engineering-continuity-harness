# Mobile skill evals

Four cases that compare an agent working with the Kotlin mobile skills against the same agent with only the previous `gourd-mobile-android` / `gourd-mobile-kmp` skill.

| Case | Starter app | Checks |
| --- | --- | --- |
| `android-profile-feature` | Android | -api/impl split, NavKeys in -api, Orbit 12, @IntoSet graph provider, testWithInternalState, no Navigator in ViewModels, design-system UI |
| `kmp-settings-theme` | KMP | commonMain, sealed serializable NavKey, Koin navigation entry, SerializersModule for iOS restore, Orbit, commonTest, no Hilt |
| `android-cart-viewmodel-tests` | Android | orbit-test API, fakes, coverage of every intent and onCreate, handling the never-finishing repeatOnSubscription intent |
| `android-design-system-search` | Android | atom/molecule placement, tokens only, modifier parameters, previews, accessible clear button, docs entry |

- `evals/<case>/`: prompt, case description and one grader file per assertion (the layout `claude plugin eval` reads).
- `fixtures/build-fixtures.sh` builds the starter apps (`fixtures/android-app`, `fixtures/kmp-app`) inside freshly generated Bittergourd projects, with and without the new skills.
- `grade.py <iteration-dir>` checks every assertion against what a run changed and writes `grading.json`.

Results on 2026-11-28 (one run per configuration): 33/33 with the skills, 29/33 without; about 17% more tokens with the skills. Those runs predate the use-case rule (ADR 0005); the cases now carry one more assertion each for it and the starter cart feature uses use cases, so a re-run is needed to score them.
