package com.acme.notes

import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import androidx.lifecycle.viewmodel.navigation3.rememberViewModelStoreNavEntryDecorator
import androidx.navigation3.runtime.NavKey
import androidx.navigation3.runtime.rememberNavBackStack
import androidx.navigation3.runtime.rememberSaveableStateHolderNavEntryDecorator
import androidx.navigation3.ui.NavDisplay
import androidx.savedstate.serialization.SavedStateConfiguration
import com.acme.core.designsystem.theme.AppTheme
import com.acme.core.navigation.Navigator
import com.acme.feature.home.api.HomeKey
import com.acme.feature.home.homeModule
import com.acme.middleware.preferences.preferencesModule
import kotlinx.serialization.modules.EmptySerializersModule
import kotlinx.serialization.modules.SerializersModule
import kotlinx.serialization.modules.plus
import org.koin.compose.KoinApplication
import org.koin.compose.getKoin
import org.koin.compose.koinInject
import org.koin.compose.navigation3.koinEntryProvider
import org.koin.core.annotation.KoinExperimentalAPI
import org.koin.dsl.koinConfiguration
import org.koin.dsl.module

val appModule = module {
    single { Navigator() }
}

val appModules = listOf(appModule, preferencesModule, homeModule)

@OptIn(KoinExperimentalAPI::class)
@Composable
fun App() {
    KoinApplication(koinConfiguration({ modules(appModules) })) {
        AppTheme {
            val koin = getKoin()
            val savedStateConfig = remember {
                SavedStateConfiguration {
                    serializersModule = koin.getAll<SerializersModule>().fold(EmptySerializersModule()) { acc, m -> acc + m }
                }
            }
            val backStack = rememberNavBackStack(savedStateConfig, HomeKey.Main)
            val navigator = koinInject<Navigator>()
            DisposableEffect(backStack) {
                navigator.attach(backStack)
                onDispose { navigator.detach(backStack) }
            }
            NavDisplay(
                backStack = backStack,
                onBack = navigator::goBack,
                entryDecorators = listOf(rememberSaveableStateHolderNavEntryDecorator(), rememberViewModelStoreNavEntryDecorator()),
                entryProvider = koinEntryProvider<NavKey>(),
            )
        }
    }
}
