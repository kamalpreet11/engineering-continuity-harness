package com.acme.feature.home.api

import androidx.navigation3.runtime.NavKey
import kotlinx.serialization.Serializable

@Serializable
sealed interface HomeKey : NavKey {
    @Serializable data object Main : HomeKey
}
