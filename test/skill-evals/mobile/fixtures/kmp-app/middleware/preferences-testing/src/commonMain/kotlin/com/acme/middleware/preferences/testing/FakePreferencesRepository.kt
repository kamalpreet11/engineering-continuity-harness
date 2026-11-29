package com.acme.middleware.preferences.testing

import com.acme.core.common.DataResult
import com.acme.middleware.preferences.api.PreferencesRepository
import com.acme.middleware.preferences.api.ThemeMode
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.emptyFlow

class FakePreferencesRepository : PreferencesRepository {
    var themeMode: Flow<ThemeMode> = emptyFlow()
    var setResult: DataResult<Unit> = DataResult.Success(Unit)
    val savedModes = mutableListOf<ThemeMode>()

    override fun observeThemeMode(): Flow<ThemeMode> = themeMode
    override suspend fun setThemeMode(mode: ThemeMode): DataResult<Unit> { savedModes += mode; return setResult }
}
