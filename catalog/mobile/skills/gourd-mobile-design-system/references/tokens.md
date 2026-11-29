# Tokens and theme

```kotlin
// tokens/Palette.kt
internal object Palette {
    val Blue600 = Color(0xFF1F5EFF)
    val Blue100 = Color(0xFFDCE6FF)
    val Neutral0 = Color(0xFFFFFFFF)
    val Neutral900 = Color(0xFF111318)
    val Red600 = Color(0xFFD93025)
    // ...
}

// theme/AppColors.kt
@Immutable
data class AppColors(
    val primary: Color,
    val onPrimary: Color,
    val primaryContainer: Color,
    val surface: Color,
    val onSurface: Color,
    val surfaceVariant: Color,
    val outline: Color,
    val error: Color,
    val onError: Color,
    val success: Color,
)

internal val LightColors = AppColors(primary = Palette.Blue600, onPrimary = Palette.Neutral0, /* ... */)
internal val DarkColors = AppColors(primary = Palette.Blue100, onPrimary = Palette.Neutral900, /* ... */)

// theme/AppSpacing.kt
@Immutable
data class AppSpacing(
    val xxs: Dp = 2.dp, val xs: Dp = 4.dp, val small: Dp = 8.dp, val medium: Dp = 16.dp,
    val large: Dp = 24.dp, val xl: Dp = 32.dp, val xxl: Dp = 48.dp,
)

// theme/AppTheme.kt
private val LocalAppColors = staticCompositionLocalOf { LightColors }
private val LocalAppSpacing = staticCompositionLocalOf { AppSpacing() }
private val LocalAppTypography = staticCompositionLocalOf { AppTypography() }

@Composable
fun AppTheme(darkTheme: Boolean = isSystemInDarkTheme(), content: @Composable () -> Unit) {
    val colors = if (darkTheme) DarkColors else LightColors
    CompositionLocalProvider(
        LocalAppColors provides colors,
        LocalAppSpacing provides AppSpacing(),
        LocalAppTypography provides AppTypography(),
    ) {
        MaterialTheme(colorScheme = colors.toMaterialColorScheme(darkTheme), typography = LocalAppTypography.current.toMaterial(), content = content)
    }
}

object AppTheme {
    val colors: AppColors @Composable @ReadOnlyComposable get() = LocalAppColors.current
    val spacing: AppSpacing @Composable @ReadOnlyComposable get() = LocalAppSpacing.current
    val typography: AppTypography @Composable @ReadOnlyComposable get() = LocalAppTypography.current
}
```

- Semantic names describe purpose (`surfaceVariant`, `error`), never appearance (`lightBlue`).
- Add a semantic token when a new purpose appears, not a new raw colour in a component.
- Typography: a type scale (`displayLarge` … `labelSmall`) built from the brand font, mapped onto Material's `Typography`.
- Shapes, elevation and motion (durations, easing) follow the same pattern.
