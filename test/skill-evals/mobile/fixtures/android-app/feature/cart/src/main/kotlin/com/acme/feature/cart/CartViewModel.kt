package com.acme.feature.cart

import androidx.lifecycle.ViewModel
import com.acme.core.common.DataResult
import com.acme.core.designsystem.text.UiText
import com.acme.feature.cart.domain.AddToCartUseCase
import com.acme.feature.cart.domain.ObserveCartUseCase
import com.acme.feature.cart.domain.RemoveFromCartUseCase
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.collections.immutable.toImmutableList
import org.orbitmvi.orbit.OrbitContainerHost
import org.orbitmvi.orbit.viewmodel.orbitContainer
import javax.inject.Inject

@HiltViewModel
internal class CartViewModel @Inject constructor(
    private val observeCart: ObserveCartUseCase,
    private val addToCart: AddToCartUseCase,
    private val removeFromCart: RemoveFromCartUseCase,
) : ViewModel(), OrbitContainerHost<CartState, CartState, CartSideEffect> {

    override val container = orbitContainer<CartState, CartSideEffect>(CartState()) {
        observeCartLines()
    }

    private suspend fun observeCartLines() = subIntent {
        repeatOnSubscription {
            observeCart().collect { items ->
                val lines = items.map { CartLine(it.productId, it.title, it.quantity, it.unitPriceCents * it.quantity) }
                reduce { state.copy(isLoading = false, items = lines.toImmutableList(), totalCents = lines.sumOf { it.lineTotalCents }) }
            }
        }
    }

    fun onAddClick(productId: String) = intent {
        reduce { state.copy(isUpdating = true) }
        val result = addToCart(productId)
        reduce { state.copy(isUpdating = false) }
        if (result is DataResult.Failure) postSideEffect(CartSideEffect.ShowMessage(UiText.Raw("Couldn't add the item")))
    }

    fun onRemoveClick(productId: String) = intent {
        reduce { state.copy(isUpdating = true) }
        val result = removeFromCart(productId)
        reduce { state.copy(isUpdating = false) }
        if (result is DataResult.Failure) postSideEffect(CartSideEffect.ShowMessage(UiText.Raw("Couldn't remove the item")))
    }

    fun onCheckoutClick() = intent {
        if (state.items.isEmpty()) {
            postSideEffect(CartSideEffect.ShowMessage(UiText.Raw("Your cart is empty")))
        } else {
            postSideEffect(CartSideEffect.OpenCheckout)
        }
    }
}
