plugins { alias(libs.plugins.acme.kmp.middleware.impl) }
kotlin { sourceSets { commonMain.dependencies { implementation(libs.androidx.datastore.preferences) } } }
