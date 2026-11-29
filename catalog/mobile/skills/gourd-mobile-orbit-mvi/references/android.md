# Orbit on Android native

## ViewModel with Hilt

```kotlin
@HiltViewModel
internal class ProfileViewModel @Inject constructor(
    private val observeCurrentUser: ObserveCurrentUserUseCase,
    private val refreshUser: RefreshUserUseCase,
) : ViewModel(), OrbitContainerHost<ProfileState, ProfileState, ProfileSideEffect> {
    override val container = orbitContainer<ProfileState, ProfileSideEffect>(ProfileState()) { observeUser() }
    // ...
}
```

Resolve it in the route with `hiltViewModel()` from `androidx.hilt:hilt-lifecycle-viewmodel-compose`. With Navigation 3, add `rememberViewModelStoreNavEntryDecorator()` to `NavDisplay` so each back stack entry gets its own ViewModel (gourd-mobile-navigation).

## NavKey arguments: assisted injection

```kotlin
@HiltViewModel(assistedFactory = EditProfileViewModel.Factory::class)
internal class EditProfileViewModel @AssistedInject constructor(
    @Assisted private val key: EditProfileKey,
    private val updateUserName: UpdateUserNameUseCase,
) : ViewModel(), OrbitContainerHost<EditProfileState, EditProfileState, EditProfileSideEffect> {

    override val container = orbitContainer<EditProfileState, EditProfileSideEffect>(EditProfileState(userId = key.userId))

    @AssistedFactory
    interface Factory { fun create(key: EditProfileKey): EditProfileViewModel }
}

// In the graph provider:
entry<EditProfileKey> { key ->
    EditProfileRoute(
        viewModel = hiltViewModel<EditProfileViewModel, EditProfileViewModel.Factory>(
            creationCallback = { factory -> factory.create(key) },
        ),
        onDone = navigator::goBack,
    )
}
```

## Saved state

Pass `savedStateHandle` to `orbitContainer` and make the state `@Parcelize ... : Parcelable` only when the screen must restore small UI state (a draft, a selected tab). Keep it small; large data belongs in Room or DataStore.

```kotlin
override val container = orbitContainer<DraftState, Nothing>(
    initialState = DraftState(),
    savedStateHandle = savedStateHandle,
)
```
