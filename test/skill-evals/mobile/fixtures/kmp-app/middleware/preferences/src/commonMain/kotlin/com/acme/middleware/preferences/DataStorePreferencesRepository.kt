package com.acme.middleware.preferences

import com.acme.core.common.DataResult
import com.acme.middleware.preferences.api.PreferencesRepository
import com.acme.middleware.preferences.api.ThemeMode
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import org.koin.dsl.bind
import org.koin.dsl.module
import org.koin.core.module.dsl.singleOf

internal class DataStorePreferencesRepository : PreferencesRepository {
    private val mode = MutableStateFlow(ThemeMode.System)   // DataStore wiring elided in the starter
    override fun observeThemeMode(): Flow<ThemeMode> = mode
    override suspend fun setThemeMode(mode: ThemeMode): DataResult<Unit> { this.mode.value = mode; return DataResult.Success(Unit) }
}

val preferencesModule = module {
    singleOf(::DataStorePreferencesRepository) bind PreferencesRepository::class
}
