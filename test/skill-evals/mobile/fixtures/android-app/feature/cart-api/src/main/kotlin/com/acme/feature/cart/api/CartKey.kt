package com.acme.feature.cart.api

import androidx.navigation3.runtime.NavKey
import kotlinx.serialization.Serializable

@Serializable data object CartKey : NavKey
@Serializable data object CheckoutKey : NavKey
