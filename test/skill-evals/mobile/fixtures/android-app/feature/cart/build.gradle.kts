plugins { alias(libs.plugins.acme.feature.impl) }
android { namespace = "com.acme.feature.cart" }
dependencies { implementation(projects.middleware.cartApi) }
