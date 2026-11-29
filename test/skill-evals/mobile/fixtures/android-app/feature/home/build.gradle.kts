plugins { alias(libs.plugins.acme.feature.impl) }
android { namespace = "com.acme.feature.home" }
dependencies { implementation(projects.feature.cartApi) }
