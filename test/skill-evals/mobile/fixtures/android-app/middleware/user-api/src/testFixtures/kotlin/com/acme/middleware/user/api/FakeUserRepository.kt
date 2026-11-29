package com.acme.middleware.user.api

import com.acme.core.common.DataResult
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.emptyFlow

class FakeUserRepository : UserRepository {
    var currentUser: Flow<User> = emptyFlow()
    var refreshResult: DataResult<Unit> = DataResult.Success(Unit)
    var updateNameResult: (String) -> DataResult<User> = { DataResult.Success(User("1", it, null)) }
    val updatedNames = mutableListOf<String>()

    override fun observeCurrentUser(): Flow<User> = currentUser
    override suspend fun refresh(): DataResult<Unit> = refreshResult
    override suspend fun updateName(name: String): DataResult<User> { updatedNames += name; return updateNameResult(name) }
}
