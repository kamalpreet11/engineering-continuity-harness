---
title: Android app (native)
last_verified: 2026-11-28
status: draft
---

# Android app: Kotlin and Jetpack Compose

## Tooling

- Kotlin with the Compose compiler Gradle plugin; Gradle Kotlin DSL; dependency versions only in `gradle/libs.versions.toml`.
- Target and compile SDK: the latest stable API level. Choose `minSdk` on purpose and record it in an ADR.
- JDK: the version the Android Gradle Plugin requires, set through the Gradle toolchain, not the machine's default.
- Static analysis: Android Lint, detekt and ktlint (or Spotless). Warnings that matter are errors in CI.

## Structure

Single activity, Compose everywhere. Split into Gradle modules once the app grows past a handful of screens:

```
app/                  entry point, DI graph, navigation host
core/ (data, network, database, designsystem, analytics, testing)
feature/<name>/       screens, ViewModels and their tests
build-logic/          convention plugins, so module build files stay short
```

## Practices

- **Architecture:** unidirectional data flow. A ViewModel exposes one `StateFlow<UiState>` and takes events; composables render state and send events. Repositories are the single source of truth, with the local database first and the network syncing into it.
- **Async:** coroutines and Flow. Inject dispatchers so tests can control them; never use `GlobalScope`.
- **DI:** Hilt, or manual constructor injection in small apps.
- **Navigation:** Navigation Compose with type-safe routes.
- **Data:** Room for local storage, DataStore for preferences, Retrofit or Ktor with kotlinx.serialization for HTTP.
- **Lifecycle:** collect state with `collectAsStateWithLifecycle()`.
- **UI:** Material 3, edge-to-edge, dark theme, dynamic type. Every interactive element has a content description or label, and a `Modifier.testTag("screen-element")` if a flow touches it.
- **Environments:** product flavors `local`, `staging`, `production` in one `environment` dimension, each with `applicationIdSuffix` (`.local`, `.staging`) and its own `API_URL` in `BuildConfig`, so all three install side by side. Local points at `10.0.2.2` for the host's backend.
- **Release builds:** R8 with minify and resource shrinking, baseline profiles for startup, signing keys only in CI secrets.
- **Strict mode** in debug builds, so disk and network on the main thread show up early.

## Testing

- Unit: JUnit, `kotlinx-coroutines-test`, Turbine for flows, fakes for repositories.
- UI: Compose UI tests on the semantics tree using test tags, plus Roborazzi or Paparazzi screenshots if visuals matter.
- End-to-end: Maestro flows in `engineering/e2e/maestro/` (gourd-e2e).

## CI

Build and unit tests on Ubuntu. Emulator tests need Ubuntu x86_64 runners with KVM; macOS arm64 and Linux ARM runners on GitHub can't accelerate the emulator. Local Apple Silicon machines use arm64 images, so native libraries must ship both ABIs.
