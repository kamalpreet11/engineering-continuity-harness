---
title: Android app (native)
last_verified: 2026-11-28
status: researched
sources: orbit-mvi.org (12.x), github.com/orbit-mvi/orbit-mvi, developer.android.com Navigation 3 modularization and Hilt recipes, Dagger and AndroidX Hilt release notes, AGP 9 release notes, modules-graph-assert
---

# Android app: Kotlin, Compose, Orbit MVI

This is the summary. The how-to for each part is in the `gourd-mobile-*` skills; start from the `gourd-mobile-android` skill.

## Modules

```
app/                         wiring: Application, MainActivity, NavDisplay, DI root, flavors
core/<name>/                 self-contained building blocks (logger, network, navigation, designsystem, coroutines, common, storage, analytics, testing)
middleware/<name>-api/       public contract of an app service
middleware/<name>/           its private implementation
feature/<name>-api/          a feature's NavKeys and the few interfaces others need
feature/<name>/              its screens, ViewModels, graph provider and DI
build-logic/convention/      convention plugins, one per module type
```

- Core modules depend on no internal module. Cross-core wiring happens in `:app`.
- An impl module never depends on another impl module; it uses `-api`s. `:app` is the only module that depends on impls.
- `-api` modules contain no DI code and no implementation.
- Everything in impl modules is `internal` except the DI module.
- The rules are enforced by modules-graph-assert (`./gradlew assertModuleGraph`, part of `gourd verify`).

## Stack

| Concern | Choice |
| --- | --- |
| UI | Jetpack Compose, Material 3 underneath the design system, single activity, edge-to-edge |
| Design system | `:core:designsystem`: semantic tokens over raw tokens, branding in one place, atoms → molecules → compounds |
| Presentation | Orbit MVI 12: one `OrbitContainerHost` ViewModel per screen, immutable State, side effects for navigation and messages |
| Domain | Use cases (one action each, `operator fun invoke`) between ViewModels and repositories. ViewModels never take or import a repository, data source or DAO; `gourd verify` checks it |
| Navigation | Navigation 3: `NavKey`s in `-api`, a `NavGraphProvider` per feature bound with Dagger `@IntoSet`, one `NavDisplay`, per-entry ViewModels |
| DI | Dagger via Hilt (KSP); assisted injection for NavKey arguments |
| Async | Coroutines and Flow; `DispatcherProvider` injected from `:core:coroutines` |
| Data | Repositories in middleware returning `Flow` and `DataResult`; offline-first where users revisit data |
| Build | Version catalog, convention plugins, typesafe project accessors, AGP 9 built-in Kotlin, configuration cache |
| Environments | `:app` flavors `local`, `staging`, `production` with `applicationIdSuffix`, providing `AppConfig` |

## Testing

| Layer | Tool |
| --- | --- |
| ViewModels | orbit-test (`testWithInternalState`), fakes from `-api` test fixtures |
| Flows, repositories | Turbine |
| Time and dispatchers | kotlinx-coroutines-test, `MainDispatcherRule` |
| Screens and components | Compose UI tests (Robolectric on the host), screenshot tests |
| Journeys | Maestro (`engineering/e2e/maestro/`) |

`gourd verify` runs `./gradlew :app:assembleLocalDebug` and `./gradlew unitTests assertModuleGraph`.

## CI

Build, unit tests and the module rules on Ubuntu. Emulator tests need Ubuntu x86_64 runners with KVM; macOS arm64 and Linux ARM runners on GitHub can't accelerate the emulator. Local Apple Silicon machines use arm64 images, so native libraries must ship both ABIs.

## Official Android skills

Google publishes agent skills at github.com/android/skills (AGP 9 upgrade, Navigation 3 migration, edge-to-edge, R8 analysis). They complement these skills for one-off migrations.
