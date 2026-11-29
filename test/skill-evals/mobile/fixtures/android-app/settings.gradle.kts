pluginManagement {
    includeBuild("build-logic")
    repositories { google(); mavenCentral(); gradlePluginPortal() }
}
dependencyResolutionManagement { repositories { google(); mavenCentral() } }
enableFeaturePreview("TYPESAFE_PROJECT_ACCESSORS")
rootProject.name = "acme-shop"

include(":app")
include(":core:common", ":core:coroutines", ":core:designsystem", ":core:navigation", ":core:testing")
include(":middleware:user-api", ":middleware:user")
include(":middleware:cart-api", ":middleware:cart")
include(":feature:home-api", ":feature:home")
include(":feature:cart-api", ":feature:cart")
