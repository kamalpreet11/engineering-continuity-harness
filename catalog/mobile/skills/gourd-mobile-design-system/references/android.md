# Design system on Android native

- `:core:designsystem` is an Android library with Compose and Material 3 (`acme.core.compose`).
- Strings, fonts (`res/font`) and drawables are this module's resources; prefix string ids with `ds_` so they never clash with feature resources.
- Icons: a single `AppIcons` object exposing `ImageVector`s (from Material Symbols or the brand's set).
- Previews: a multipreview annotation
  ```kotlin
  @Preview(name = "Light") @Preview(name = "Dark", uiMode = Configuration.UI_MODE_NIGHT_YES)
  @Preview(name = "Large font", fontScale = 1.5f)
  annotation class ThemePreviews
  ```
- Screenshot tests: Roborazzi with Robolectric on the JVM host, or Compose Preview Screenshot Testing (`com.android.compose.screenshot`), which renders the existing `@Preview`s. Pick one and record it in an ADR.
- Dynamic colour (`dynamicLightColorScheme`) only if the brand allows it; when on, keep brand colours for primary actions.
