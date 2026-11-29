pluginManagement {
    includeBuild("build-logic")
    repositories { google(); mavenCentral(); gradlePluginPortal() }
}
dependencyResolutionManagement { repositories { google(); mavenCentral() } }
enableFeaturePreview("TYPESAFE_PROJECT_ACCESSORS")
rootProject.name = "acme-notes"

include(":composeApp", ":androidApp")
include(":core:common", ":core:coroutines", ":core:designsystem", ":core:navigation")
include(":middleware:preferences-api", ":middleware:preferences", ":middleware:preferences-testing")
include(":feature:home-api", ":feature:home")
