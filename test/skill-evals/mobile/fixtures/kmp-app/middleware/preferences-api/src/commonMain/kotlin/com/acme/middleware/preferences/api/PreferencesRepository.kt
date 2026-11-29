package com.acme.middleware.preferences.api

import com.acme.core.common.DataResult
import kotlinx.coroutines.flow.Flow

enum class ThemeMode { System, Light, Dark }

interface PreferencesRepository {
    /** The saved theme mode; emits on every change. Never completes. */
    fun observeThemeMode(): Flow<ThemeMode>
    suspend fun setThemeMode(mode: ThemeMode): DataResult<Unit>
}
