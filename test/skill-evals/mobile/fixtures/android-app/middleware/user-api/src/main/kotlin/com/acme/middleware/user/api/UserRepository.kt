package com.acme.middleware.user.api

import com.acme.core.common.DataResult
import kotlinx.coroutines.flow.Flow

data class User(val id: String, val name: String, val avatarUrl: String?)

interface UserRepository {
    /** The signed-in user; emits again whenever it changes. Never completes. */
    fun observeCurrentUser(): Flow<User>
    suspend fun refresh(): DataResult<Unit>
    suspend fun updateName(name: String): DataResult<User>
}
