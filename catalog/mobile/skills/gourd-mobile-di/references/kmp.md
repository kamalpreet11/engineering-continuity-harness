# Koin on Kotlin Multiplatform

Koin 4.2. The Koin Compiler Plugin (`io.insert-koin.compiler.plugin`) checks the graph at compile time for both the DSL and annotations; the old KSP processor is deprecated.

## One public module value per impl module

```kotlin
// :middleware:user, commonMain
val userModule = module {
    singleOf(::DefaultUserRepository) bind UserRepository::class
    singleOf(::UserApi)
    single { UserDao(get()) }
}

// :feature:profile, commonMain
val profileModule = module {
    factoryOf(::ObserveCurrentUserUseCase)
    factoryOf(::UpdateUserNameUseCase)
    viewModelOf(::ProfileViewModel)
    viewModel { (key: ProfileKey.Edit) -> EditProfileViewModel(key, updateUserName = get()) }
    navigation<ProfileKey.Overview> { /* see gourd-mobile-navigation */ }
}
```

Implementation classes stay `internal`; the `val ...Module` is the only public declaration.

## Platform bindings

Platform-specific implementations go in a platform module value next to the common one:

```kotlin
// commonMain
expect val platformStorageModule: Module

// androidMain
actual val platformStorageModule = module { single<SecureStore> { AndroidSecureStore(androidContext()) } }

// iosMain
actual val platformStorageModule = module { single<SecureStore> { KeychainSecureStore() } }
```

## Starting Koin

`:composeApp` lists every module once:

```kotlin
val appModules = listOf(
    appModule,                    // AppConfig, DispatcherProvider, Navigator, MessageHost, core adapters
    loggerModule, networkModule,
    userModule, authModule,
    profileModule, settingsModule,
)
```

- Android: `startKoin { androidContext(this@AcmeApp); modules(appModules) }` in `Application.onCreate`, or `KoinApplication(koinConfiguration { ... })` around `App()`.
- iOS: start Koin once from `MainViewController()` (or Swift's `App.init`) before `App()` composes; pass platform values (bundle config) into `appModule`.

## Rules

- No Koin imports in `-api` modules.
- Don't call `get()` / `inject()` from business classes; take dependencies as constructor parameters.
- `factory` for stateless helpers, `single` for shared state, `viewModel` for ViewModels; no `scoped` unless you have a real scope.
- With the compiler plugin off, keep one test that starts Koin with `appModules` (or calls `verify()`), so a missing definition fails the build instead of the app.
