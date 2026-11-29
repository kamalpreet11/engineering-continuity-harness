import org.gradle.api.Plugin
import org.gradle.api.Project

/** Feature impl: Android library + Compose + Hilt + Orbit, plus :core:designsystem, :core:navigation and the feature's own -api. */
class FeatureImplConventionPlugin : Plugin<Project> {
    override fun apply(target: Project) {
        // Configuration elided in this starter; see the other convention plugins.
    }
}
