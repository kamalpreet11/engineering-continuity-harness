# Dagger with Hilt on Android native

Apply the convention plugin `acme.android.hilt` (Hilt Gradle plugin + KSP + `hilt-android` / `hilt-compiler`). The Hilt Gradle plugin needs AGP 9 from Dagger 2.59.

## Middleware impl

```kotlin
internal class DefaultUserRepository @Inject constructor(
    private val api: UserApi,
    private val dao: UserDao,
    private val dispatchers: DispatcherProvider,
) : UserRepository { /* ... */ }

@Module
@InstallIn(SingletonComponent::class)
abstract class UserModule {
    @Binds @Singleton
    internal abstract fun bindUserRepository(impl: DefaultUserRepository): UserRepository

    companion object {
        @Provides
        internal fun userApi(client: HttpClientFactory): UserApi = client.create(UserApi::class)
    }
}
```

## Feature impl

```kotlin
internal class ObserveCurrentUserUseCase @Inject constructor(
    private val users: UserRepository,               // from :middleware:user-api, bound in :middleware:user
) {
    operator fun invoke(): Flow<User> = users.observeCurrentUser()
}

@HiltViewModel
internal class ProfileViewModel @Inject constructor(
    private val observeCurrentUser: ObserveCurrentUserUseCase,
    private val refreshUser: RefreshUserUseCase,
) : ViewModel(), OrbitContainerHost<ProfileState, ProfileState, ProfileSideEffect> { /* ... */ }
```

NavKey arguments use assisted injection (see gourd-mobile-orbit-mvi `references/android.md`). Graph providers bind into a set in `ActivityRetainedComponent` (see gourd-mobile-navigation).

## App

- `@HiltAndroidApp class AcmeApp : Application()`.
- `MainActivity` is `@AndroidEntryPoint`.
- The app's DI modules provide `AppConfig` per flavor, the `@ApplicationScope CoroutineScope`, `DispatcherProvider`, the `Navigator`, and the adapters that connect core modules to each other.

## Rules

- No `@Module` in `-api` modules.
- Prefer `@Binds` over `@Provides` for interface bindings.
- Qualifiers (`@IoDispatcher`, `@ApplicationScope`) live in `:core:coroutines` or the module that owns the concept.
- Plain Dagger components without Hilt follow the same api/impl rules; only the wiring syntax changes. Switching is an ADR.
