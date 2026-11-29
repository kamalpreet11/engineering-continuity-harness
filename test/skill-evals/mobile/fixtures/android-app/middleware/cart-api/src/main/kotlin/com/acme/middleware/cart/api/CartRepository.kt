package com.acme.middleware.cart.api

import com.acme.core.common.DataResult
import kotlinx.coroutines.flow.Flow

data class CartItem(val productId: String, val title: String, val unitPriceCents: Long, val quantity: Int)

interface CartRepository {
    /** Current cart contents; emits on every change. Never completes. */
    fun observeCart(): Flow<List<CartItem>>
    suspend fun add(productId: String): DataResult<Unit>
    suspend fun remove(productId: String): DataResult<Unit>
}
