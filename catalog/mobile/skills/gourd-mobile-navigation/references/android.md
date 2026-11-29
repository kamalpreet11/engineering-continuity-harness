# Navigation on Android native

Dependencies (catalog names): `androidx-navigation3-runtime`, `androidx-navigation3-ui`, `androidx-lifecycle-viewmodel-navigation3`, plus kotlinx.serialization.

## Keys (`:feature:profile-api`)

```kotlin
@Serializable data object ProfileKey : NavKey
@Serializable data class EditProfileKey(val userId: String) : NavKey
```

## Provider (`:feature:profile`)

```kotlin
internal class ProfileGraphProvider @Inject constructor(
    private val navigator: Navigator,
    private val messageHost: MessageHost,
) : NavGraphProvider {
    override fun EntryProviderScope<NavKey>.register() {
        entry<ProfileKey> {
            ProfileRoute(
                viewModel = hiltViewModel(),
                onOpenEdit = { userId -> navigator.goTo(EditProfileKey(userId)) },
                onOpenSettings = { navigator.goTo(SettingsKey) },          // from :feature:settings-api
                onShowMessage = messageHost::show,
            )
        }
        entry<EditProfileKey> { key ->
            EditProfileRoute(
                viewModel = hiltViewModel<EditProfileViewModel, EditProfileViewModel.Factory>(creationCallback = { it.create(key) }),
                onDone = navigator::goBack,
            )
        }
    }
}

@Module
@InstallIn(ActivityRetainedComponent::class)
abstract class ProfileNavigationModule {
    @Binds @IntoSet
    internal abstract fun bindGraph(provider: ProfileGraphProvider): NavGraphProvider
}
```

## App (`:app`)

```kotlin
@Module
@InstallIn(ActivityRetainedComponent::class)
object NavigationModule {
    @Provides @ActivityRetainedScoped
    fun navigator(): Navigator = Navigator()
}

@AndroidEntryPoint
class MainActivity : ComponentActivity() {
    @Inject lateinit var navigator: Navigator
    @Inject lateinit var graphProviders: Set<@JvmSuppressWildcards NavGraphProvider>

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            AppTheme {
                val backStack = rememberNavBackStack(HomeKey)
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
                    entryProvider = entryProvider { graphProviders.forEach { with(it) { register() } } },
                )
            }
        }
    }
}
```

## Deep links

Each feature contributes a matcher into a `Set<BackStackMatcher<*, NavKey>>` with `@IntoSet`, built with `UriDeepLinkMatcher(DeepLinkUri("https://acme.example/profile/{userId}"), EditProfileKey.serializer()).withBackStack { listOf(HomeKey, ProfileKey, it.key) }`. The activity matches the incoming `Intent` (`DeepLinkRequest(intent)`) against the set in `onCreate` and `onNewIntent`, then calls `navigator.replaceAll(...)`. Declare the intent filter in the app manifest.
