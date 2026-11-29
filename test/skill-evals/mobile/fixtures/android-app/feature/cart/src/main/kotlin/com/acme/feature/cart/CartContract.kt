package com.acme.feature.cart

import androidx.compose.runtime.Immutable
import com.acme.core.designsystem.text.UiText
import kotlinx.collections.immutable.ImmutableList
import kotlinx.collections.immutable.persistentListOf

@Immutable
data class CartState(
    val isLoading: Boolean = true,
    val items: ImmutableList<CartLine> = persistentListOf(),
    val totalCents: Long = 0,
    val isUpdating: Boolean = false,
)

@Immutable
data class CartLine(val productId: String, val title: String, val quantity: Int, val lineTotalCents: Long)

sealed interface CartSideEffect {
    data object OpenCheckout : CartSideEffect
    data class ShowMessage(val message: UiText) : CartSideEffect
}
