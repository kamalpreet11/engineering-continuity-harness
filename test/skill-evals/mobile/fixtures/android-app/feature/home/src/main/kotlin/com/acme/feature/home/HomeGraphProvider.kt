package com.acme.feature.home

import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import com.acme.core.designsystem.atom.AppText
import com.acme.core.navigation.NavGraphProvider
import com.acme.core.navigation.Navigator
import com.acme.feature.home.api.HomeKey
import dagger.Binds
import dagger.Module
import dagger.hilt.InstallIn
import dagger.hilt.android.components.ActivityRetainedComponent
import dagger.multibindings.IntoSet
import javax.inject.Inject

internal class HomeGraphProvider @Inject constructor(private val navigator: Navigator) : NavGraphProvider {
    override fun EntryProviderScope<NavKey>.register() {
        entry<HomeKey> { AppText("Home") }
    }
}

@Module
@InstallIn(ActivityRetainedComponent::class)
abstract class HomeNavigationModule {
    @Binds @IntoSet internal abstract fun bindGraph(provider: HomeGraphProvider): NavGraphProvider
}
