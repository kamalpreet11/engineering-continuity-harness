# Modules on Android native

## Layout

```
engineering/src/mobile/android/        the Gradle build root (path from .gourd/manifest.yaml)
  settings.gradle.kts
  gradle/libs.versions.toml
  build-logic/convention/
  app/                                 com.android.application
  core/logger/  core/network/  core/navigation/  core/designsystem/  core/coroutines/  core/analytics/  core/testing/
  middleware/user-api/  middleware/user/
  feature/profile-api/  feature/profile/
```

## Module types and their convention plugins

Plugin ids use the project slug as prefix (`acme.` below). See gourd-mobile-build-logic for what each one applies.

| Module | Plugin | Notes |
| --- | --- | --- |
| `:app` | `acme.android.application` | Hilt app, `MainActivity` with `NavDisplay`, product flavors `local`/`staging`/`production` |
| `:core:<x>` | `acme.core` (Android library) or `acme.core.jvm` (pure Kotlin) | Prefer pure Kotlin where no Android API is needed: faster builds and tests |
| `:core:designsystem` | `acme.core.compose` | Compose + Material 3 |
| `:middleware:<x>-api` | `acme.middleware.api` | Pure Kotlin (JVM) library when possible |
| `:middleware:<x>` | `acme.middleware.impl` | Hilt, coroutines, its own `-api` added automatically |
| `:feature:<x>-api` | `acme.feature.api` | Needs `navigation3-runtime` for `NavKey` and kotlinx.serialization |
| `:feature:<x>` | `acme.feature.impl` | Compose, Hilt, Orbit, `:core:designsystem`, `:core:navigation`, its own `-api` |

## Fakes

Fakes for an `-api` go in its `testFixtures` source set (`android { testFixtures { enable = true } }` for Android libraries, the `java-test-fixtures` plugin for JVM libraries). Consumers add `testImplementation(testFixtures(projects.middleware.userApi))`.

## Hilt and visibility

Implementation classes are `internal`. Bind them from a public Hilt module with an `internal` binding function:

```kotlin
@Module
@InstallIn(SingletonComponent::class)
abstract class UserModule {
    @Binds
    @Singleton
    internal abstract fun bindUserRepository(impl: DefaultUserRepository): UserRepository
}
```

`:app` depends on every impl module so Hilt can see their modules; nothing else does.
