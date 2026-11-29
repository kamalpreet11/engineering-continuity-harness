---
name: gourd-mobile-build-logic
description: "Use when changing how the Android or KMP app builds: convention plugins in build-logic/, the version catalog (libs.versions.toml), adding or upgrading a library, AGP or Kotlin upgrades, Gradle performance, the unitTests task gourd verify runs, or the assertModuleGraph rules. Use it before editing any build.gradle.kts by hand."
---

# Build logic

Every module's `build.gradle.kts` should be a few lines: one convention plugin and the module's own dependencies. All shared configuration lives in `build-logic/convention`, so a change to SDK levels, Compose, Hilt or test setup happens in one place and can't drift between modules.

```kotlin
// feature/profile/build.gradle.kts
plugins { alias(libs.plugins.acme.feature.impl) }

android { namespace = "com.acme.feature.profile" }   // KMP: set in the kotlin { android { } } block

dependencies {
    implementation(projects.feature.settingsApi)
    implementation(projects.middleware.userApi)
}
```

## Rules

- **One version catalog**, `gradle/libs.versions.toml`. No version numbers anywhere else. Plugins are declared there too, including the convention plugins (`acme-feature-impl = { id = "acme.feature.impl" }`).
- **One convention plugin per module type**, matching gourd-mobile-modules: core, middleware api/impl, feature api/impl, app. A layer plugin adds the dependencies every module of that layer needs (a feature impl always gets Compose, Orbit, `:core:designsystem`, `:core:navigation` and its own `-api`), so module build files only list what's specific to them.
- **Typesafe project accessors** (`enableFeaturePreview("TYPESAFE_PROJECT_ACCESSORS")` in `settings.gradle.kts`): `projects.middleware.userApi`, never `project(":middleware:user-api")`.
- **`implementation`, not `api`**, for internal modules. `api` leaks a module's dependencies to everyone who uses it and breaks the layer rules silently.
- **Every module registers a `unitTests` task** wired to the right test task for its type. `gourd verify` runs `./gradlew unitTests assertModuleGraph`, so a module without it is not tested by the gate.
- **The module rules are enforced** by the modules-graph-assert plugin applied to the app module. Its `restricted` list is the table in gourd-mobile-modules, written as regexes. Never remove a rule to get a build through.
- **Gradle performance:** configuration cache and build cache on (`org.gradle.configuration-cache=true`, `org.gradle.caching=true`), parallel builds, no `allprojects {}` / `subprojects {}` blocks, no work at configuration time.
- **Upgrades** are their own task and branch: bump the catalog, build, run `gourd verify`, read the release notes for breaking changes, record anything significant in an ADR. For AGP major upgrades, the official Android `agp-9-upgrade` skill (github.com/android/skills) covers the migration steps.

## Versions checked on 2026-11-28

Confirm each before pinning; these were current when the skill was written.

| Library | Version | Notes |
| --- | --- | --- |
| Kotlin | 2.4.x | Compose compiler plugin ships with Kotlin |
| Android Gradle Plugin | 9.x (9.2+ for compileSdk 37) | Built-in Kotlin; KMP needs `com.android.kotlin.multiplatform.library` |
| kotlinx.coroutines | 1.11.0 | |
| Orbit MVI | 12.0.1 | `orbit-core`, `orbit-viewmodel`, `orbit-compose`, `orbit-test` |
| Turbine | 1.2.1 | |
| Navigation 3 (Android) | 1.2.x | `androidx.navigation3:navigation3-runtime`, `navigation3-ui` |
| Navigation 3 (Compose Multiplatform) | 1.1.x | `org.jetbrains.androidx.navigation3:navigation3-ui` |
| Dagger / Hilt | 2.59.x | Hilt Gradle plugin requires AGP 9 |
| AndroidX Hilt | 1.4.0 | `hiltViewModel()` with assisted injection |
| Koin | 4.2.2 | Koin Compiler Plugin replaces the deprecated KSP processor |
| Compose Multiplatform | 1.11.x | |
| modules-graph-assert | 2.9.0 | `com.jraska.module.graph.assertion` |

## Platform details

- Android native convention plugins, the graph rules and `unitTests`: `references/android.md`
- KMP convention plugins and targets: `references/kmp.md`
