plugins {
    alias(libs.plugins.acme.kmp.app)
    alias(libs.plugins.module.graph.assertion)
}

kotlin {
    sourceSets {
        commonMain.dependencies {
            implementation(projects.core.designsystem)
            implementation(projects.core.navigation)
            implementation(projects.middleware.preferences)
            implementation(projects.feature.home)
        }
    }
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
