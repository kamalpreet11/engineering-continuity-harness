package com.acme.feature.cart

import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import com.acme.core.designsystem.text.MessageHost
import com.acme.core.navigation.NavGraphProvider
import com.acme.core.navigation.Navigator
import com.acme.feature.cart.api.CartKey
import com.acme.feature.cart.api.CheckoutKey
import dagger.Binds
import dagger.Module
import dagger.hilt.InstallIn
import dagger.hilt.android.components.ActivityRetainedComponent
import dagger.multibindings.IntoSet
import javax.inject.Inject

internal class CartGraphProvider @Inject constructor(
    private val navigator: Navigator,
    private val messageHost: MessageHost,
) : NavGraphProvider {
    override fun EntryProviderScope<NavKey>.register() {
        entry<CartKey> {
            CartRoute(viewModel = hiltViewModel(), onOpenCheckout = { navigator.goTo(CheckoutKey) }, onShowMessage = messageHost::show)
        }
    }
}

@Module
@InstallIn(ActivityRetainedComponent::class)
abstract class CartNavigationModule {
    @Binds @IntoSet internal abstract fun bindGraph(provider: CartGraphProvider): NavGraphProvider
}
