---
name: gourd-mobile-kmp
description: "Use for any work in a mobile-kmp module (the Kotlin Multiplatform app with Compose Multiplatform for Android and iOS): creating the app, adding or changing a screen, feature, service, component, test or build setting. Start here; it explains the architecture (modular core/middleware/feature with -api and impl, Orbit MVI, Compose Multiplatform, Navigation 3 with per-feature Koin graphs, Koin, coroutines, Turbine) and sends you to the right skill."
---

# Kotlin Multiplatform app

Read `.gourd/guides/mobile-kmp.md` once; it's the summary of how this app is built. Then use the skill for the job at hand.

## The architecture in one screen

- **Modules** (gourd-mobile-modules): `core/*` self-contained; `middleware/<x>-api` + `middleware/<x>` (+ `<x>-testing` fakes); `feature/<x>-api` + `feature/<x>`; `:composeApp` (shared app), `:androidApp` (Android entry), `iosApp` (Xcode). Impl never depends on impl; `assertModuleGraph` enforces it.
- **Shared by default**: code lives in `commonMain`; platform code behind interfaces bound in Koin.
- **UI**: Compose Multiplatform, screens built only from `:core:designsystem` components (atoms, molecules, compounds).
- **Presentation**: Orbit MVI 12 on the multiplatform ViewModel.
- **Use cases**: ViewModels depend only on use cases; only use cases call repositories. `gourd verify` fails a ViewModel that takes or imports a repository, data source or DAO.
- **Navigation**: Navigation 3 (Compose Multiplatform). Sealed `NavKey`s per feature in `-api`; each feature's Koin module contributes `navigation<Key>` entries and a `SerializersModule` for its keys; one `NavDisplay` in `App()`.
- **DI**: Koin 4.2, one public module value per impl module, assembled in `:composeApp`.
- **Async**: coroutines and Flow with injected dispatchers.
- **Tests**: `commonTest` with orbit-test, Turbine, kotlinx-coroutines-test and `kotlin.test`; Compose UI tests with `runComposeUiTest`; Maestro for journeys on both platforms.

## Which skill

| Task | Skill |
| --- | --- |
| New feature, middleware service or core module | gourd-mobile-new-module |
| New screen in an existing feature | gourd-mobile-new-screen |
| New reusable component or variant | gourd-mobile-new-component |
| Screen logic, ViewModel, State, side effects | gourd-mobile-orbit-mvi |
| Use cases: what a ViewModel loads, saves or validates | gourd-mobile-domain |
| Composables, previews, performance, accessibility | gourd-mobile-compose-ui |
| Theme, tokens, branding, components | gourd-mobile-design-system |
| Moving between screens, deep links, back stack, iOS restore | gourd-mobile-navigation |
| Koin modules, platform bindings, ViewModel parameters | gourd-mobile-di |
| Repositories, HTTP, database, caching, errors | gourd-mobile-data |
| async, Flow, dispatchers, cancellation | gourd-mobile-coroutines |
| Any test, flaky tests | gourd-mobile-testing |
| Gradle, convention plugins, targets, versions, module rules | gourd-mobile-build-logic |
| Lint, performance, security, release checks | gourd-mobile-quality |

Each topic skill has `references/kmp.md` with the multiplatform-specific code.

## Creating the app (first task only)

The module folder has only a README. Create the skeleton in it (path, platforms and `app_id` in `.gourd/manifest.yaml`):

1. Gradle wrapper, `settings.gradle.kts` (typesafe project accessors, `includeBuild("build-logic")`), `gradle/libs.versions.toml` (versions table in gourd-mobile-build-logic), `gradle.properties` with configuration and build cache.
2. `build-logic/convention` with the KMP convention plugins (gourd-mobile-build-logic `references/kmp.md`), each registering `unitTests`.
3. `:composeApp` (KMP library, Android KMP library plugin): `App()` that starts Koin and hosts `NavDisplay`; the iOS framework export; modules-graph-assert rules.
4. `:androidApp` (`com.android.application`): `applicationId` = the manifest's `app_id`, flavors `local`/`staging`/`production` providing `AppConfig`, `MainActivity` calling `App()`.
5. `iosApp` Xcode project embedding the framework, with configurations matching the environments and bundle ids derived from `app_id`; only if the manifest lists `ios`.
6. Core modules the first feature needs: `:core:designsystem`, `:core:navigation`, `:core:coroutines`, `:core:common`.
7. A first feature with one screen via gourd-mobile-new-module, test first.
8. `./gradlew :androidApp:assembleLocalDebug` and `./gradlew unitTests assertModuleGraph` pass; these are what `gourd verify` runs.
9. A first Maestro smoke flow (gourd-e2e), and ADRs for the choices made. Update `docs/architecture/overview.md` and `docs/wiki/getting-started.md`.
