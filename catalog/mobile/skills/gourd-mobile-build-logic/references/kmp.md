# Build logic on Kotlin Multiplatform

## Shared module plugin

Every shared module (core, middleware, feature, composeApp) applies Kotlin Multiplatform plus the Android KMP library plugin. AGP 9 doesn't allow `com.android.library` or `com.android.application` in a KMP module.

```kotlin
class KmpLibraryConventionPlugin : Plugin<Project> {
    override fun apply(target: Project) = with(target) {
        pluginManager.apply("org.jetbrains.kotlin.multiplatform")
        pluginManager.apply("com.android.kotlin.multiplatform.library")

        extensions.configure<KotlinMultiplatformExtension> {
            // The Android target from the Android KMP library plugin. The docs call this block
            // androidLibrary { }; newer AGP versions also accept android { }. Use whichever your AGP documents.
            androidLibrary {
                namespace = "com.acme." + path.removePrefix(":").replace(':', '.').replace('-', '_')
                compileSdk = 37
                minSdk = 26
                withHostTestBuilder {}.configure {}     // JVM host tests for androidMain (task: testAndroidHostTest)
            }
            iosArm64()
            iosSimulatorArm64()
            jvmToolchain(17)
        }
        registerUnitTests("allTests")
    }
}
```

Layer plugins (`acme.kmp.feature.impl` and so on) apply this one and add their default `commonMain` / `commonTest` dependencies, the same way the Android ones do: Compose Multiplatform, Orbit, Koin (`koin-core`, `koin-compose-viewmodel`, `koin-compose-navigation3`), `:core:designsystem`, `:core:navigation` and the module's own `-api` for feature impls; `orbit-test`, `turbine`, `kotlinx-coroutines-test` and `kotlin-test` in `commonTest`.

This plugin has no build types or product flavors (it's single-variant) and no `BuildConfig`. Environment values reach shared code through an `AppConfig` provided by `:androidApp` and `iosApp` into Koin, or through a generator such as BuildKonfig.

## unitTests

KMP modules point `unitTests` at `allTests`, which runs every target the host can run (iOS tests only on macOS). `:androidApp` points it at `testLocalDebugUnitTest`.

## Koin Compiler Plugin

If the team uses the Koin Compiler Plugin for compile-time checking (recommended with Koin 4.2), apply `io.insert-koin.compiler.plugin` in the impl layer plugins. Don't add the old `koin-ksp-compiler`; it's deprecated.

## Module graph rules

Apply modules-graph-assert to `:composeApp` with the same `restricted` list as on Android (see the Android reference). It sees the whole graph because `:composeApp` depends on every impl.

## iOS

`composeApp` builds a static framework (`binaries.framework { baseName = "ComposeApp"; isStatic = true }`) that `iosApp` embeds. Only `composeApp` exports a framework; other modules are linked into it.
