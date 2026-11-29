# Navigation on Kotlin Multiplatform

Dependencies in `commonMain`: `org.jetbrains.androidx.navigation3:navigation3-ui`, `org.jetbrains.androidx.lifecycle:lifecycle-viewmodel-navigation3`, `io.insert-koin:koin-compose-navigation3`, kotlinx.serialization. The Koin Navigation 3 APIs are marked `@KoinExperimentalAPI`; opt in at the module level.

## Keys (`:feature:profile-api`): sealed per feature

iOS and web have no reflection, so every `NavKey` must be registered for polymorphic serialization. A sealed interface per feature makes that one line.

```kotlin
@Serializable
sealed interface ProfileKey : NavKey {
    @Serializable data object Overview : ProfileKey
    @Serializable data class Edit(val userId: String) : ProfileKey
}
```

## Provider (`:feature:profile`): the feature's Koin module

```kotlin
@OptIn(KoinExperimentalAPI::class, ExperimentalSerializationApi::class)
val profileModule = module {
    factoryOf(::ObserveCurrentUserUseCase)
    factoryOf(::UpdateUserNameUseCase)
    viewModelOf(::ProfileViewModel)
    viewModel { (key: ProfileKey.Edit) -> EditProfileViewModel(key, updateUserName = get()) }

    navigation<ProfileKey.Overview> {
        val navigator = get<Navigator>()
        ProfileRoute(
            viewModel = koinViewModel(),
            onOpenEdit = { userId -> navigator.goTo(ProfileKey.Edit(userId)) },
            onOpenSettings = { navigator.goTo(SettingsKey.Main) },
            onShowMessage = get<MessageHost>()::show,
        )
    }
    navigation<ProfileKey.Edit> { key ->
        EditProfileRoute(viewModel = koinViewModel { parametersOf(key) }, onDone = { get<Navigator>().goBack() })
    }

    // This feature's keys, so the app can save and restore the back stack on every platform.
    single(named<ProfileKey>()) {
        SerializersModule { polymorphic(NavKey::class) { subclassesOfSealed<ProfileKey>() } }
    }
}
```

In KMP the "graph provider" is the feature's Koin module: its `navigation<T>` entries are the graph, and its `SerializersModule` registers the keys.

## App (`:composeApp`, commonMain)

```kotlin
val navigationModule = module { single { Navigator() } }

@OptIn(KoinExperimentalAPI::class)
@Composable
fun App() {
    KoinApplication(koinConfiguration({ modules(navigationModule, coreModules, middlewareModules, profileModule, settingsModule) })) {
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
                entryDecorators = listOf(
                    rememberSaveableStateHolderNavEntryDecorator(),
                    rememberViewModelStoreNavEntryDecorator(),
                ),
                entryProvider = koinEntryProvider<NavKey>(),
            )
        }
    }
}
```

`koinEntryProvider<NavKey>()` collects every `navigation<T>` entry from the loaded modules. Its type argument must match the back stack's element type. A key that has an entry but no serializer registration works on Android and crashes on iOS when the back stack is saved; the KMP test suite should include one test that builds the `SavedStateConfiguration` from the real modules and encodes every key.

`:androidApp`'s `MainActivity` and the iOS `MainViewController` both just call `App()`.
