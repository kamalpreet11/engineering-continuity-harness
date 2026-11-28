---
name: gourd-mobile-android
description: "Use when working in a mobile module of kind mobile-android, including creating the Android app when its folder has only a README."
---

# Mobile module: native Android

Read `.gourd/guides/mobile-android.md` before writing code here.

## Creating the module (first task only)

In the module folder (path and `app_id` in `.gourd/manifest.yaml`):

1. Create a Compose app project with Gradle Kotlin DSL and a version catalog (Android Studio's "Empty Activity" template, or write `settings.gradle.kts`, `build.gradle.kts`, `app/build.gradle.kts` and `gradle/libs.versions.toml` by hand). Use the manifest's `app_id` as `applicationId` and `namespace`.
2. Add the Gradle wrapper (`gradle wrapper`), and commit `gradlew` and `gradle/wrapper/`.
3. Add the `environment` flavor dimension with `local`, `staging`, `production`, each with its `applicationIdSuffix` and `buildConfigField("String", "API_URL", ...)`.
4. Add one ViewModel unit test and one Compose UI test.
5. Check that `./gradlew assembleLocalDebug` and `./gradlew testLocalDebugUnitTest` pass; these are what `gourd verify` runs.
6. Add a first Maestro smoke flow (gourd-e2e).
7. Run `.gourd/bin/gourd verify`, then update `docs/architecture/overview.md` and `docs/wiki/getting-started.md`.

## Every task

Follow gourd-task. State in the ViewModel, rendering in composables, test tags on everything a flow touches.
