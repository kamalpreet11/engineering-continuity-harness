package com.acme.core.designsystem.atom

import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import com.acme.core.designsystem.theme.AppTheme

@Composable
fun AppIcon(
    imageVector: ImageVector,
    contentDescription: String?,
    modifier: Modifier = Modifier,
    tint: Color = AppTheme.colors.onSurfaceVariant,
) {
    Icon(imageVector = imageVector, contentDescription = contentDescription, tint = tint, modifier = modifier)
}
