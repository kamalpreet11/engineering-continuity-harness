package com.acme.core.navigation

import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey

class Navigator {
    private var backStack: MutableList<NavKey>? = null

    fun attach(stack: MutableList<NavKey>) { backStack = stack }
    fun detach(stack: MutableList<NavKey>) { if (backStack === stack) backStack = null }

    fun goTo(key: NavKey) { checkNotNull(backStack) { "Navigator not attached" }.add(key) }
    fun goBack() { backStack?.removeLastOrNull() }
}

/** Each feature contributes its destinations to the single NavDisplay through one of these. */
interface NavGraphProvider {
    fun EntryProviderScope<NavKey>.register()
}
