package com.acme.core.designsystem.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.acme.core.designsystem.tokens.Palette

@Immutable
data class AppColors(
    val primary: Color, val onPrimary: Color, val primaryContainer: Color,
    val surface: Color, val onSurface: Color, val surfaceVariant: Color, val onSurfaceVariant: Color,
    val outline: Color, val error: Color, val onError: Color,
)

@Immutable
data class AppSpacing(val xs: Dp = 4.dp, val small: Dp = 8.dp, val medium: Dp = 16.dp, val large: Dp = 24.dp, val xl: Dp = 32.dp)

@Immutable
data class AppShapes(val small: Dp = 4.dp, val medium: Dp = 8.dp, val large: Dp = 16.dp)

@Immutable
data class AppTypography(
    val titleLarge: TextStyle = TextStyle(fontSize = 22.sp, fontWeight = FontWeight.SemiBold),
    val bodyLarge: TextStyle = TextStyle(fontSize = 16.sp),
    val bodyMedium: TextStyle = TextStyle(fontSize = 14.sp),
    val labelLarge: TextStyle = TextStyle(fontSize = 14.sp, fontWeight = FontWeight.Medium),
)

internal val LightColors = AppColors(Palette.Orange600, Palette.Neutral0, Palette.Orange100, Palette.Neutral0, Palette.Neutral900, Palette.Neutral100, Palette.Neutral500, Palette.Neutral500, Palette.Red600, Palette.Neutral0)
internal val DarkColors = AppColors(Palette.Orange100, Palette.Neutral900, Palette.Orange600, Palette.Neutral900, Palette.Neutral0, Palette.Neutral500, Palette.Neutral100, Palette.Neutral500, Palette.Red600, Palette.Neutral0)

private val LocalAppColors = staticCompositionLocalOf { LightColors }
private val LocalAppSpacing = staticCompositionLocalOf { AppSpacing() }
private val LocalAppShapes = staticCompositionLocalOf { AppShapes() }
private val LocalAppTypography = staticCompositionLocalOf { AppTypography() }

@Composable
fun AppTheme(darkTheme: Boolean = isSystemInDarkTheme(), content: @Composable () -> Unit) {
    val colors = if (darkTheme) DarkColors else LightColors
    CompositionLocalProvider(LocalAppColors provides colors) {
        MaterialTheme(
            colorScheme = if (darkTheme) darkColorScheme(primary = colors.primary, onPrimary = colors.onPrimary) else lightColorScheme(primary = colors.primary, onPrimary = colors.onPrimary),
            content = content,
        )
    }
}

object AppTheme {
    val colors: AppColors @Composable @ReadOnlyComposable get() = LocalAppColors.current
    val spacing: AppSpacing @Composable @ReadOnlyComposable get() = LocalAppSpacing.current
    val shapes: AppShapes @Composable @ReadOnlyComposable get() = LocalAppShapes.current
    val typography: AppTypography @Composable @ReadOnlyComposable get() = LocalAppTypography.current
}
