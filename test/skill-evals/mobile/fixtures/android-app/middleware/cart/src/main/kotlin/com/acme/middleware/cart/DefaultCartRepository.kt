package com.acme.middleware.cart

import com.acme.core.common.DataResult
import com.acme.middleware.cart.api.CartItem
import com.acme.middleware.cart.api.CartRepository
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import javax.inject.Inject

internal class DefaultCartRepository @Inject constructor() : CartRepository {
    private val items = MutableStateFlow<List<CartItem>>(emptyList())
    override fun observeCart(): Flow<List<CartItem>> = items
    override suspend fun add(productId: String): DataResult<Unit> = DataResult.Success(Unit)
    override suspend fun remove(productId: String): DataResult<Unit> = DataResult.Success(Unit)
}
