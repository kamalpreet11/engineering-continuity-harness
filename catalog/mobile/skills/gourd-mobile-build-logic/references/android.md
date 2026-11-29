# Build logic on Android native

## build-logic layout

```
build-logic/
  settings.gradle.kts            dependencyResolutionManagement { versionCatalogs { create("libs") { from(files("../gradle/libs.versions.toml")) } } }
  convention/build.gradle.kts    `kotlin-dsl`; compileOnly the AGP, Kotlin, KSP, Hilt and Compose compiler Gradle plugins
  convention/src/main/kotlin/
    AndroidLibraryConventionPlugin.kt
    ComposeConventionPlugin.kt
    HiltConventionPlugin.kt
    CoreConventionPlugin.kt
    MiddlewareApiConventionPlugin.kt
    MiddlewareImplConventionPlugin.kt
    FeatureApiConventionPlugin.kt
    FeatureImplConventionPlugin.kt
    ApplicationConventionPlugin.kt
    UnitTestsTask.kt
```

Root `settings.gradle.kts`: `pluginManagement { includeBuild("build-logic") }`.

## A layer plugin

```kotlin
class FeatureImplConventionPlugin : Plugin<Project> {
    override fun apply(target: Project) = with(target) {
        pluginManager.apply("acme.android.library")
        pluginManager.apply("acme.android.compose")
        pluginManager.apply("acme.android.hilt")
        pluginManager.apply("org.jetbrains.kotlin.plugin.serialization")

        val libs = extensions.getByType<VersionCatalogsExtension>().named("libs")
        dependencies {
            // Its own -api: :feature:profile -> :feature:profile-api
            add("implementation", project("${path}-api"))
            add("implementation", project(":core:designsystem"))
            add("implementation", project(":core:navigation"))
            add("implementation", libs.findLibrary("orbit-viewmodel").get())
            add("implementation", libs.findLibrary("orbit-compose").get())
            add("implementation", libs.findLibrary("androidx-hilt-lifecycle-viewmodel-compose").get())
            add("implementation", libs.findLibrary("androidx-navigation3-runtime").get())

            add("testImplementation", project(":core:testing"))
            add("testImplementation", libs.findLibrary("orbit-test").get())
            add("testImplementation", libs.findLibrary("turbine").get())
            add("testImplementation", libs.findLibrary("kotlinx-coroutines-test").get())
        }
        registerUnitTests("testDebugUnitTest")
    }
}
```

AGP 9 compiles Kotlin itself (built-in Kotlin), so convention plugins don't apply `org.jetbrains.kotlin.android`.

## unitTests

```kotlin
fun Project.registerUnitTests(vararg testTasks: String) {
    tasks.register("unitTests") {
        group = "verification"
        description = "Unit tests for this module, as run by gourd verify"
        dependsOn(*testTasks)
    }
}
```

| Module type | `unitTests` depends on |
| --- | --- |
| Android library | `testDebugUnitTest` |
| JVM library | `test` |
| `:app` (flavors) | `testLocalDebugUnitTest` |

## Module graph rules (in `app/build.gradle.kts`)

```kotlin
plugins {
    alias(libs.plugins.acme.android.application)
    alias(libs.plugins.module.graph.assertion)
}

moduleGraphAssert {
    restricted = arrayOf(
        ":core:.* -X> :core:.*",                                                   // core modules are leaves
        ":core:.* -X> :(middleware|feature):.*",                                   // core knows nothing above it
        ":middleware:.* -X> :feature:.*",                                          // middleware never knows features
        ":(middleware|feature):[a-z0-9-]+-api -X> :(middleware|feature):[a-z0-9-]*[a-z0-9](?<!-api)", // api never depends on impl
        ":middleware:[a-z0-9-]*[a-z0-9](?<!-api) -X> :middleware:[a-z0-9-]*[a-z0-9](?<!-api)",         // middleware impl -/-> impl
        ":feature:[a-z0-9-]*[a-z0-9](?<!-api) -X> :(middleware|feature):[a-z0-9-]*[a-z0-9](?<!-api)",  // feature impl -/-> any impl
    )
}
```

`./gradlew assertModuleGraph` checks `api` and `implementation` edges, so test-only dependencies on fakes are allowed.

## Flavors

Only `:app` has the `environment` flavor dimension (`local`, `staging`, `production`, with `applicationIdSuffix` `.local` and `.staging`). Libraries read environment values through DI (an `AppConfig` provided by the app), not through their own flavors.
