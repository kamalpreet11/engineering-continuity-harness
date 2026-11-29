plugins { `kotlin-dsl` }
gradlePlugin {
    plugins {
        register("androidApplication") { id = "acme.android.application"; implementationClass = "ApplicationConventionPlugin" }
        register("core") { id = "acme.core"; implementationClass = "CoreConventionPlugin" }
        register("coreCompose") { id = "acme.core.compose"; implementationClass = "CoreComposeConventionPlugin" }
        register("middlewareApi") { id = "acme.middleware.api"; implementationClass = "MiddlewareApiConventionPlugin" }
        register("middlewareImpl") { id = "acme.middleware.impl"; implementationClass = "MiddlewareImplConventionPlugin" }
        register("featureApi") { id = "acme.feature.api"; implementationClass = "FeatureApiConventionPlugin" }
        register("featureImpl") { id = "acme.feature.impl"; implementationClass = "FeatureImplConventionPlugin" }
    }
}
