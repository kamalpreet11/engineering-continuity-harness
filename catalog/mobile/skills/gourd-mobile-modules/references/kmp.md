# Modules on Kotlin Multiplatform

## Layout

```
engineering/src/mobile/                the Gradle build root (path from .gourd/manifest.yaml)
  settings.gradle.kts
  gradle/libs.versions.toml
  build-logic/convention/
  composeApp/                          KMP library: App() composable, Koin start, NavDisplay (commonMain)
  androidApp/                          com.android.application: MainActivity, Application, flavors
  iosApp/                              Xcode project hosting the composeApp framework
  core/logger/  core/network/  core/navigation/  core/designsystem/  core/coroutines/  core/analytics/
  middleware/user-api/  middleware/user/  middleware/user-testing/
  feature/profile-api/  feature/profile/
```

With AGP 9, a module can't apply the Kotlin Multiplatform plugin together with `com.android.application`, so the Android app is its own `:androidApp` module and every shared module uses the Android KMP library plugin (`com.android.kotlin.multiplatform.library`).

## Source sets

- Put code in `commonMain` unless it needs a platform API.
- Platform code sits behind an interface in `commonMain`, implemented in `androidMain` / `iosMain` and bound in the module's Koin `module`. Use `expect`/`actual` only for small factory functions.
- Tests go in `commonTest` so they run on every target.

## Module types and their convention plugins

| Module | Plugin | Notes |
| --- | --- | --- |
| `:composeApp` | `acme.kmp.app` | Depends on every impl module, starts Koin, hosts `NavDisplay` |
| `:androidApp` | `acme.android.application` | Thin: calls into `composeApp` |
| `:core:<x>` | `acme.kmp.core` | `:core:designsystem` uses `acme.kmp.compose` |
| `:middleware:<x>-api` | `acme.kmp.middleware.api` | No Koin, no Compose |
| `:middleware:<x>` | `acme.kmp.middleware.impl` | Koin, coroutines |
| `:middleware:<x>-testing` | `acme.kmp.testing` | Fakes for the `-api`; only used via `commonTest` dependencies |
| `:feature:<x>-api` | `acme.kmp.feature.api` | `NavKey`s (sealed per feature), kotlinx.serialization |
| `:feature:<x>` | `acme.kmp.feature.impl` | Compose Multiplatform, Koin, Orbit, `:core:designsystem`, `:core:navigation` |

## Fakes

KMP has no `testFixtures`, so each `-api` that other modules need to fake gets a `<name>-testing` module that depends only on `<name>-api`. Consumers add it to `commonTest.dependencies`.

## Koin and visibility

Implementation classes are `internal`; the module exposes one public Koin `module` value (`val userModule = module { ... }`) and nothing else. `composeApp` lists every impl module's Koin module when it starts Koin.
