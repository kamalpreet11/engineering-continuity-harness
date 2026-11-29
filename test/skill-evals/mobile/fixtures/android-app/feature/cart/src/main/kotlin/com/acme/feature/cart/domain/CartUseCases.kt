package com.acme.feature.cart.domain

import com.acme.core.common.DataResult
import com.acme.middleware.cart.api.CartItem
import com.acme.middleware.cart.api.CartRepository
import kotlinx.coroutines.flow.Flow
import javax.inject.Inject

internal class ObserveCartUseCase @Inject constructor(private val cart: CartRepository) {
    operator fun invoke(): Flow<List<CartItem>> = cart.observeCart()
}

internal class AddToCartUseCase @Inject constructor(private val cart: CartRepository) {
    suspend operator fun invoke(productId: String): DataResult<Unit> = cart.add(productId)
}

internal class RemoveFromCartUseCase @Inject constructor(private val cart: CartRepository) {
    suspend operator fun invoke(productId: String): DataResult<Unit> = cart.remove(productId)
}
