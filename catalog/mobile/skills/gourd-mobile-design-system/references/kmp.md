# Design system on Kotlin Multiplatform

- `:core:designsystem` is a KMP module with Compose Multiplatform (`acme.kmp.compose`), all in `commonMain`.
- Resources through Compose Multiplatform resources: `src/commonMain/composeResources/{values,font,drawable}`, accessed as `Res.string.ds_clear_search`, `Res.font.brand_regular`, `Res.drawable.logo`. Set `compose.resources { publicResClass = true; packageOfResClass = "com.acme.designsystem.resources" }` so features can use shared strings if they need them.
- Fonts: `FontFamily(Font(Res.font.brand_regular), Font(Res.font.brand_bold, FontWeight.Bold))`, built inside a `@Composable` because resource fonts load in composition.
- `isSystemInDarkTheme()` works on all targets. Dynamic colour is Android-only: expose it through an `expect fun dynamicColorScheme(dark: Boolean): ColorScheme?` that returns null on iOS.
- Previews: the common `@Preview` from `androidx.compose.ui.tooling.preview.Preview` (Compose Multiplatform 1.10+).
- Screenshot tests: Roborazzi on the JVM/desktop target renders common composables; run them in `jvmTest` or the Android host test.
