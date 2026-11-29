package com.acme.feature.cart

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import com.acme.core.designsystem.atom.AppText
import com.acme.core.designsystem.text.UiText
import com.acme.core.designsystem.theme.AppTheme
import org.orbitmvi.orbit.compose.collectAsState
import org.orbitmvi.orbit.compose.collectSideEffect

@Composable
internal fun CartRoute(viewModel: CartViewModel, onOpenCheckout: () -> Unit, onShowMessage: (UiText) -> Unit) {
    val state by viewModel.collectAsState()
    viewModel.collectSideEffect { effect ->
        when (effect) {
            CartSideEffect.OpenCheckout -> onOpenCheckout()
            is CartSideEffect.ShowMessage -> onShowMessage(effect.message)
        }
    }
    CartScreen(state = state)
}

@Composable
internal fun CartScreen(state: CartState, modifier: Modifier = Modifier) {
    Column(modifier.padding(AppTheme.spacing.medium)) {
        state.items.forEach { AppText("${it.quantity} x ${it.title}") }
    }
}
