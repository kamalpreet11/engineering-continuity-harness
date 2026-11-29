plugins { alias(libs.plugins.acme.android.application) }
android {
    namespace = "com.acme.notes.android"
    defaultConfig { applicationId = "com.acme.notes" }
}
dependencies { implementation(projects.composeApp) }
