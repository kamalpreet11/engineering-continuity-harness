package com.acme.core.designsystem.atom

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import com.acme.core.designsystem.theme.AppTheme

@Composable
fun AppText(text: String, modifier: Modifier = Modifier) {
    Text(text = text, color = AppTheme.colors.onSurface, modifier = modifier)
}
