package com.acme.core.designsystem.atom

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import com.acme.core.designsystem.theme.AppTheme

@Composable
fun AppText(
    text: String,
    modifier: Modifier = Modifier,
    style: TextStyle = AppTheme.typography.bodyLarge,
    color: Color = AppTheme.colors.onSurface,
) {
    Text(text = text, style = style, color = color, modifier = modifier)
}
