plugins { alias(libs.plugins.acme.kmp.testing) }
kotlin { sourceSets { commonMain.dependencies { implementation(projects.middleware.preferencesApi) } } }
