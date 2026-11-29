# Orbit on Kotlin Multiplatform

## ViewModel in commonMain

ViewModels extend the multiplatform `androidx.lifecycle.ViewModel` (`org.jetbrains.androidx.lifecycle:lifecycle-viewmodel`) and live in `commonMain`. No annotations; Koin builds them.

```kotlin
internal class ProfileViewModel(
    private val observeCurrentUser: ObserveCurrentUserUseCase,
    private val refreshUser: RefreshUserUseCase,
) : ViewModel(), OrbitContainerHost<ProfileState, ProfileState, ProfileSideEffect> {
    override val container = orbitContainer<ProfileState, ProfileSideEffect>(ProfileState()) { observeUser() }
}
```

Register it in the feature's Koin module and resolve it in the navigation entry:

```kotlin
val profileModule = module {
    factoryOf(::ObserveCurrentUserUseCase)
    factoryOf(::RefreshUserUseCase)
    factoryOf(::UpdateUserNameUseCase)
    viewModelOf(::ProfileViewModel)
    viewModel { (key: ProfileKey.Edit) -> EditProfileViewModel(key, updateUserName = get()) }

    navigation<ProfileKey.Overview> {
        ProfileRoute(viewModel = koinViewModel(), onOpenEdit = { userId -> get<Navigator>().goTo(ProfileKey.Edit(userId)) }, onShowMessage = get<MessageHost>()::show)
    }
    navigation<ProfileKey.Edit> { key ->
        EditProfileRoute(viewModel = koinViewModel { parametersOf(key) }, onDone = { get<Navigator>().goBack() })
    }
}
```

## Saved state

Shared code saves state with kotlinx.serialization: make the state `@Serializable` and pass both the handle and the serializer.

```kotlin
internal class DraftViewModel(savedStateHandle: SavedStateHandle) :
    ViewModel(), OrbitContainerHost<DraftState, DraftState, Nothing> {
    override val container = orbitContainer<DraftState, Nothing>(
        initialState = DraftState(),
        savedStateHandle = savedStateHandle,
        serializer = DraftState.serializer(),
    )
}
```

Keep `@Serializable` state free of `ImmutableList` unless you register a serializer for it; a plain `List` in a serializable draft is fine.

## Compose

`collectAsState()` and `collectSideEffect {}` from `orbit-compose` work in Compose Multiplatform the same way as on Android.
