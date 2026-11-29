package com.acme.middleware.user

import com.acme.core.common.DataResult
import com.acme.core.coroutines.DispatcherProvider
import com.acme.middleware.user.api.User
import com.acme.middleware.user.api.UserRepository
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.withContext
import javax.inject.Inject

internal class DefaultUserRepository @Inject constructor(
    private val dispatchers: DispatcherProvider,
) : UserRepository {
    private val user = MutableStateFlow<User?>(User("1", "Ada Lovelace", null))
    override fun observeCurrentUser(): Flow<User> = user.filterNotNull()
    override suspend fun refresh(): DataResult<Unit> = withContext(dispatchers.io) { DataResult.Success(Unit) }
    override suspend fun updateName(name: String): DataResult<User> = withContext(dispatchers.io) {
        val updated = checkNotNull(user.value).copy(name = name)
        user.value = updated
        DataResult.Success(updated)
    }
}
