---
name: gourd-mobile-data
description: "Use when the Android or KMP app needs data: adding a repository to a middleware module, calling an HTTP API, storing data locally (Room, SQLDelight, DataStore), caching or offline support, mapping DTOs to domain models, error handling across the data layer, or exposing data to ViewModels as Flow or suspend functions."
---

# Data layer

Data lives in **middleware**. The `-api` module declares what the app can ask for; the impl module decides how. Features only see the `-api` interface, and inside a feature only **use cases** call it; ViewModels never do (gourd-mobile-domain).

```
middleware/user-api/   UserRepository (interface), User (domain model), UserError
middleware/user/       DefaultUserRepository, UserApi (remote), UserDao or UserQueries (local), UserDto, mappers, DI
core/network/          HTTP client factory, JSON config, auth/logging hooks (no app knowledge)
core/storage/          database and DataStore factories (no app knowledge)
core/common/           DataResult, DataError
```

## The contract (`-api`)

```kotlin
interface UserRepository {
    fun observeCurrentUser(): Flow<User>                  // streams: Flow, never completes while observed
    suspend fun refresh(): DataResult<Unit>               // one-shot work: suspend + typed result
    suspend fun updateName(name: String): DataResult<User>
}

data class User(val id: String, val name: String, val avatarUrl: String?)
```

```kotlin
// :core:common
sealed interface DataResult<out T> {
    data class Success<T>(val value: T) : DataResult<T>
    data class Failure(val error: DataError) : DataResult<Nothing>
}

sealed interface DataError {
    data object Network : DataError                       // offline, timeout
    data object Unauthorized : DataError
    data class Server(val code: Int) : DataError
    data class Validation(val field: String) : DataError
    data object Unknown : DataError
}
```

## Rules

- **Domain models in `-api`, DTOs and entities `internal` in the impl.** Map at the boundary; nothing outside the impl sees a DTO, an entity or a library type (`Response`, `HttpResponse`).
- **No exceptions across the module boundary.** The impl catches I/O and serialization exceptions and returns `DataResult.Failure` with a `DataError`. It never catches `CancellationException`.
- **Offline-first for anything the user sees repeatedly**: the local database is the source of truth; screens observe it; `refresh()` fetches from the network and writes locally; the observed `Flow` delivers the update. Pure one-shot calls (submit an order) go straight to the network.
- **Main-safe**: repositories switch to `dispatchers.io` themselves.
- **Serialization**: kotlinx.serialization, with `ignoreUnknownKeys = true` and explicit `@SerialName`s so backend renames don't break old app versions.
- **Pagination**: Paging 3 on Android or a cursor-based `Flow` in common code; the repository owns page fetching.
- **Secrets and tokens** never go in DataStore or the database in plain text; see gourd-mobile-quality.
- **Tests**: repository tests with fake data sources and Turbine; data source tests against in-memory databases and a mock HTTP engine (gourd-mobile-testing).

## Platform details

- Android native and KMP library choices: `references/libraries.md`
