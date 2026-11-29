---
name: gourd-mobile-android
description: "Use for any work in a mobile-android module (the native Android app): creating the app, adding or changing a screen, feature, service, component, test or build setting. Start here; it explains the architecture (modular core/middleware/feature with -api and impl, Orbit MVI, Jetpack Compose, Navigation 3 with graph providers, Dagger/Hilt, coroutines, Turbine) and sends you to the right skill for the job."
---

# Android app

Read `.gourd/guides/mobile-android.md` once; it's the summary of how this app is built. Then use the skill for the job at hand.

## The architecture in one screen

- **Modules** (gourd-mobile-modules): `core/*` self-contained building blocks; `middleware/<x>-api` + `middleware/<x>` app services; `feature/<x>-api` + `feature/<x>` screens; `:app` wires everything. Impl modules never depend on other impl modules. `assertModuleGraph` enforces it.
- **UI**: Jetpack Compose, single activity, screens built only from `:core:designsystem` components (atoms, molecules, compounds).
- **Presentation**: Orbit MVI 12. One `OrbitContainerHost` ViewModel per screen; State, intents, side effects.
- **Use cases**: ViewModels depend only on use cases; only use cases call repositories. `gourd verify` fails a ViewModel that takes or imports a repository, data source or DAO.
- **Navigation**: Navigation 3. `NavKey`s in feature `-api`s; each feature contributes a `NavGraphProvider` via Dagger `@IntoSet`; one `NavDisplay` in `MainActivity`.
- **DI**: Dagger via Hilt. Bindings live in impl modules; `-api` modules are framework-free.
- **Async**: coroutines and Flow with injected dispatchers.
- **Tests**: orbit-test for ViewModels, Turbine for flows, kotlinx-coroutines-test for time, Compose UI and screenshot tests, Maestro for journeys.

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
| Moving between screens, deep links, back stack | gourd-mobile-navigation |
| Bindings, scopes, ViewModel arguments | gourd-mobile-di |
| Repositories, HTTP, database, caching, errors | gourd-mobile-data |
| async, Flow, dispatchers, cancellation | gourd-mobile-coroutines |
| Any test, flaky tests | gourd-mobile-testing |
| Gradle, convention plugins, versions, module rules | gourd-mobile-build-logic |
| Lint, performance, security, release checks | gourd-mobile-quality |

Each topic skill has `references/android.md` with the Android-specific code.

## Creating the app (first task only)

The module folder has only a README. Create the multi-module skeleton in it (path and `app_id` in `.gourd/manifest.yaml`):

1. Gradle wrapper, `settings.gradle.kts` (typesafe project accessors on, `includeBuild("build-logic")`), `gradle/libs.versions.toml` with the versions table from gourd-mobile-build-logic, `gradle.properties` with configuration cache and build cache on.
2. `build-logic/convention` with the convention plugins (gourd-mobile-build-logic `references/android.md`), each registering `unitTests`.
3. `:app` with `applicationId` = the manifest's `app_id`, flavors `local`/`staging`/`production`, `@HiltAndroidApp` application, `MainActivity` with `NavDisplay`, and the modules-graph-assert rules.
4. Core modules the first feature needs: `:core:designsystem` (theme, a few atoms), `:core:navigation` (`Navigator`, `NavGraphProvider`), `:core:coroutines` (`DispatcherProvider`), `:core:common` (`DataResult`), `:core:testing` (`MainDispatcherRule`).
5. A first feature with one screen via gourd-mobile-new-module, test first.
6. `./gradlew :app:assembleLocalDebug` and `./gradlew unitTests assertModuleGraph` pass; these are what `gourd verify` runs.
7. A first Maestro smoke flow (gourd-e2e).
8. ADRs for the choices made (minSdk, screenshot-test tool, any library picks), then update `docs/architecture/overview.md` with the module diagram and `docs/wiki/getting-started.md` with how to build and run.
