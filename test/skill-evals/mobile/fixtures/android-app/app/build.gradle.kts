plugins {
    alias(libs.plugins.acme.android.application)
    alias(libs.plugins.module.graph.assertion)
}

android {
    namespace = "com.acme.shop"
    defaultConfig { applicationId = "com.acme.shop" }
}

moduleGraphAssert {
    restricted = arrayOf(
        ":core:.* -X> :core:.*",
        ":core:.* -X> :(middleware|feature):.*",
        ":middleware:.* -X> :feature:.*",
        ":(middleware|feature):[a-z0-9-]+-api -X> :(middleware|feature):[a-z0-9-]*[a-z0-9](?<!-api)",
        ":middleware:[a-z0-9-]*[a-z0-9](?<!-api) -X> :middleware:[a-z0-9-]*[a-z0-9](?<!-api)",
        ":feature:[a-z0-9-]*[a-z0-9](?<!-api) -X> :(middleware|feature):[a-z0-9-]*[a-z0-9](?<!-api)",
    )
}

dependencies {
    implementation(projects.core.designsystem)
    implementation(projects.core.navigation)
    implementation(projects.middleware.user)
    implementation(projects.middleware.cart)
    implementation(projects.feature.home)
    implementation(projects.feature.cart)
}
