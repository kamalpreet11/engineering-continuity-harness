---
name: gourd-mobile-kmp
description: "Use when working in a mobile module of kind mobile-kmp, including creating the Kotlin Multiplatform app when its folder has only a README."
---

# Mobile module: Kotlin Multiplatform

Read `.gourd/guides/mobile-kmp.md` before writing code here.

## Creating the module (first task only)

In the module folder (path, platforms and `app_id` in `.gourd/manifest.yaml`):

1. Generate the project with the Kotlin Multiplatform wizard (kmp.jetbrains.com) or the IDE template: Android plus iOS if the manifest lists it, shared UI with Compose Multiplatform. Ask the user to download it if you can't, then unpack it here.
2. Set `applicationId`/`namespace` and the iOS bundle ID from `app_id`.
3. Add Android flavors `local`, `staging`, `production` with `applicationIdSuffix`, and per-environment API URLs.
4. Add Koin, Ktor, kotlinx.serialization and the KMP ViewModel, and one `commonTest` test for a ViewModel.
5. Check `./gradlew :composeApp:assembleLocalDebug` and `./gradlew allTests` pass; these are what `gourd verify` runs.
6. Add a first Maestro smoke flow (gourd-e2e).
7. Run `.gourd/bin/gourd verify`, then update `docs/architecture/overview.md` and `docs/wiki/getting-started.md`.

## Every task

Follow gourd-task. Put code in `commonMain` unless it truly needs a platform API, and test it in `commonTest`.
