---
title: Mobile app (Kotlin Multiplatform)
last_verified: 2026-11-28
status: researched
sources: orbit-mvi.org (12.x) and its Compose Multiplatform sample, kotlinlang.org Navigation 3 in Compose Multiplatform, insert-koin.io (4.2) Navigation 3 and Compiler Plugin docs, AGP 9 KMP migration guide, modules-graph-assert
---

# Mobile app: Kotlin Multiplatform and Compose Multiplatform

This is the summary. The how-to for each part is in the `gourd-mobile-*` skills; start from the `gourd-mobile-kmp` skill.

## Modules

```
composeApp/                  shared app: App(), Koin start, NavDisplay (KMP library)
androidApp/                  Android entry point and flavors (com.android.application)
iosApp/                      Xcode project embedding the composeApp framework
core/<name>/                 self-contained building blocks
middleware/<name>-api/       public contract of an app service
middleware/<name>/           its private implementation
middleware/<name>-testing/   fakes for the -api, for commonTest only
feature/<name>-api/          sealed NavKeys and the few interfaces others need
feature/<name>/              screens, ViewModels, Koin module (with its navigation entries)
build-logic/convention/      convention plugins
```

- Same dependency rules as the Android app: core is self-contained, impl never depends on impl, `-api` has no DI code, everything in impls is `internal` except the Koin module value. modules-graph-assert enforces it.
- With AGP 9, shared modules use the Android KMP library plugin (`com.android.kotlin.multiplatform.library`) and the Android app is its own `:androidApp` module.
- Code lives in `commonMain`. Platform APIs sit behind interfaces, implemented in `androidMain` / `iosMain` and bound in Koin.

## Stack

| Concern | Choice |
| --- | --- |
| UI | Compose Multiplatform; Compose resources; common `@Preview` |
| Design system | `:core:designsystem` in `commonMain`: tokens, branding, atoms → molecules → compounds |
| Presentation | Orbit MVI 12 on the multiplatform `ViewModel` |
| Domain | Use cases (one action each, `operator fun invoke`) between ViewModels and repositories. ViewModels never take or import a repository, data source or DAO; `gourd verify` checks it |
| Navigation | Navigation 3 for Compose Multiplatform: sealed `NavKey` per feature, `navigation<Key>` entries in each feature's Koin module, `koinEntryProvider()`, a `SerializersModule` per feature so the back stack restores on iOS |
| DI | Koin 4.2; Koin Compiler Plugin for compile-time checks |
| Async | Coroutines and Flow; injected `DispatcherProvider` |
| Data | Ktor client, kotlinx.serialization, Room (KMP) or SQLDelight, DataStore |
| Environments | `:androidApp` flavors and iOS configurations provide `AppConfig` to Koin; the KMP library plugin itself has no flavors |

## Testing

All in `commonTest` with `kotlin.test`: orbit-test for ViewModels, Turbine for flows, kotlinx-coroutines-test with `Dispatchers.setMain`, `runComposeUiTest` for screens. `./gradlew unitTests` runs `allTests` (iOS targets only on macOS). Maestro flows cover journeys on both platforms. `gourd verify` runs `./gradlew :androidApp:assembleLocalDebug` and `./gradlew unitTests assertModuleGraph`.
