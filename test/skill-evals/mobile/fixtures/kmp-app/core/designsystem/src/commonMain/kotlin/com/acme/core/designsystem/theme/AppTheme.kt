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
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

@Immutable
data class AppColors(val primary: Color, val onPrimary: Color, val surface: Color, val onSurface: Color, val onSurfaceVariant: Color, val outline: Color)

@Immutable
data class AppSpacing(val small: Dp = 8.dp, val medium: Dp = 16.dp, val large: Dp = 24.dp)

private val Light = AppColors(Color(0xFF2B59C3), Color(0xFFFFFFFF), Color(0xFFFFFFFF), Color(0xFF15171A), Color(0xFF5F6670), Color(0xFFC4C9D0))
private val Dark = AppColors(Color(0xFFB4C8FF), Color(0xFF0F1A33), Color(0xFF15171A), Color(0xFFF1F3F5), Color(0xFFADB5BD), Color(0xFF495057))
private val LocalAppColors = staticCompositionLocalOf { Light }
private val LocalAppSpacing = staticCompositionLocalOf { AppSpacing() }

@Composable
fun AppTheme(darkTheme: Boolean = isSystemInDarkTheme(), content: @Composable () -> Unit) {
    val colors = if (darkTheme) Dark else Light
    CompositionLocalProvider(LocalAppColors provides colors) {
        MaterialTheme(colorScheme = if (darkTheme) darkColorScheme(primary = colors.primary) else lightColorScheme(primary = colors.primary), content = content)
    }
}

object AppTheme {
    val colors: AppColors @Composable @ReadOnlyComposable get() = LocalAppColors.current
    val spacing: AppSpacing @Composable @ReadOnlyComposable get() = LocalAppSpacing.current
}
