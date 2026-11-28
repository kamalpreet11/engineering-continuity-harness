---
title: Mobile app (Kotlin Multiplatform)
last_verified: 2026-11-28
status: draft
---

# Mobile app: Kotlin Multiplatform and Compose Multiplatform

One Kotlin codebase for Android and iOS, with shared UI in Compose Multiplatform.

## Tooling

- Kotlin Multiplatform Gradle plugin and the Compose Multiplatform plugin, versions only in `gradle/libs.versions.toml`, kept on a combination JetBrains documents as compatible.
- Android targets build anywhere; iOS targets need macOS with Xcode.
- detekt and ktlint (or Spotless) on all source sets.

## Structure

```
composeApp/
  src/commonMain/     shared UI, ViewModels, navigation
  src/androidMain/    Android entry point and platform code
  src/iosMain/        iOS entry point (MainViewController) and platform code
  src/commonTest/     shared tests
shared/ (optional)    domain and data layers, if you want UI-free sharing
iosApp/               thin Xcode wrapper project that hosts the Compose UI
```

## Practices

- **Share by default.** Domain, data, ViewModels and UI live in `commonMain`. Platform code is the exception.
- **Platform APIs** behind interfaces in common code with implementations per platform, injected with Koin. Use `expect`/`actual` sparingly, for small factory functions.
- **Libraries that work in common code:** Ktor client, kotlinx.serialization, kotlinx.coroutines, kotlinx-datetime, SQLDelight or Room (KMP) for storage, Multiplatform Settings or DataStore for preferences, AndroidX Lifecycle ViewModel and Navigation Compose for KMP.
- **Architecture:** unidirectional data flow, as on Android. ViewModels expose `StateFlow<UiState>`.
- **iOS interop:** expose a small, Swift-friendly API from Kotlin when Swift code must call it; SKIE improves Flow and suspend interop if you need it.
- **Resources** through Compose Multiplatform resources (`composeResources/`), not platform folders.
- **Environments:** Android flavors `local`, `staging`, `production` with `applicationIdSuffix`; iOS configurations with matching bundle IDs; the API URL injected per environment (BuildKonfig or a generated `AppConfig`), never hard-coded in common code.
- **Test tags:** `Modifier.testTag("screen-element")`, and on iOS set `testTagsAsResourceId` or accessibility identifiers so Maestro can find them.

## Testing

- `commonTest` with `kotlin.test` and `kotlinx-coroutines-test`, plus Turbine for flows. These run on every target; `./gradlew allTests` runs them all (iOS targets only on macOS).
- Platform-specific tests in `androidUnitTest` and `iosTest`.
- Compose UI tests with `runComposeUiTest` in common code.
- End-to-end: Maestro flows in `engineering/e2e/maestro/`, shared by both platforms.
