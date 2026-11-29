---
name: gourd-mobile-orbit-mvi
description: "Use whenever you write or change screen logic in the Android or KMP app: a ViewModel, its State or SideEffect, an intent, loading/error handling, observing a repository Flow, or wiring a screen to its ViewModel with collectAsState and collectSideEffect. All presentation logic uses Orbit MVI 12; use this even if the task only says 'add a button that does X' or 'fix the loading spinner'."
---

# Orbit MVI

Every screen has one ViewModel that is an `OrbitContainerHost`. The screen renders `State`, sends user events to the ViewModel as intents, and reacts to one-off `SideEffect`s. The ViewModel gets its data and does its work only through **use cases**, never repositories (gourd-mobile-domain; `gourd verify` fails otherwise). Presentation logic lives only in the ViewModel, so it can be tested without UI (gourd-mobile-testing) and the UI stays a pure function of state (gourd-mobile-compose-ui).

API here is Orbit **12.x** (`org.orbit-mvi:orbit-core`, `orbit-viewmodel`, `orbit-compose`, `orbit-test`). Older names still compile as deprecated aliases (`ContainerHost`, `container()`); don't use them in new code.

## The shape of a screen

```kotlin
// feature/profile/.../overview/ProfileContract.kt
@Immutable
data class ProfileState(
    val isLoading: Boolean = true,
    val userId: String = "",
    val name: String = "",
    val avatarUrl: String? = null,
    val error: ProfileError? = null,
)

sealed interface ProfileSideEffect {
    data class OpenEdit(val userId: String) : ProfileSideEffect
    data class ShowMessage(val message: UiText) : ProfileSideEffect
}
```

```kotlin
// feature/profile/.../overview/ProfileViewModel.kt
internal class ProfileViewModel(
    private val observeCurrentUser: ObserveCurrentUserUseCase,
    private val refreshUser: RefreshUserUseCase,
) : ViewModel(), OrbitContainerHost<ProfileState, ProfileState, ProfileSideEffect> {

    override val container = orbitContainer<ProfileState, ProfileSideEffect>(ProfileState()) {
        // onCreate: runs once, when the state or side effects are first observed
        observeUser()
    }

    private suspend fun observeUser() = subIntent {
        repeatOnSubscription {
            observeCurrentUser().collect { user ->
                reduce { state.copy(isLoading = false, userId = user.id, name = user.name, avatarUrl = user.avatarUrl, error = null) }
            }
        }
    }

    fun onEditClick() = intent { postSideEffect(ProfileSideEffect.OpenEdit(state.userId)) }

    fun onRetryClick() = intent {
        reduce { state.copy(isLoading = true, error = null) }
        when (val result = refreshUser()) {
            is DataResult.Success -> Unit                       // the observed Flow delivers the new user
            is DataResult.Failure -> reduce { state.copy(isLoading = false, error = result.error.toProfileError()) }
        }
    }
}
```

DI annotations and `SavedStateHandle` differ per platform; see the references.

## Rules

**State**
- One immutable `data class` (or a `sealed interface` when the screen has truly different modes: `Loading` / `Ready` / `Error`). Mark it `@Immutable`; use `ImmutableList` from kotlinx.collections.immutable for lists so Compose can skip.
- State holds what the UI shows, already formatted. If the container needs extra data the UI shouldn't see, use a separate external state type and pass `transformState` to `orbitContainer`; the UI then observes only the external type.
- Errors the user should see are part of state (`error: ProfileError?`), not exceptions.

**Intents**
- Public functions on the ViewModel, one per user event, named for the event: `onEditClick()`, `onRetryClick()`, `onQueryChange()`. Each is `= intent { ... }`.
- Do suspend work first, then `reduce`. `reduce { }` can't suspend, and the state inside it is captured once.
- Never block inside an intent; intents share an event loop. Suspending calls are fine; switch context in the repository, not the ViewModel.
- Split big intents with `private suspend fun x() = subIntent { ... }`. Start long-lived collection from the `orbitContainer` onCreate lambda by calling subIntents.
- Infinite flows (database observation, location) go inside `repeatOnSubscription { }` so they stop when nobody is looking.
- Text input: don't send every keystroke through an intent (Orbit's docs warn input gets lost). Put a `TextFieldState` in the state and observe it with `snapshotFlow` in the container.

**Side effects**
- For things that happen once: navigation, snackbars, haptics, opening a share sheet. Never for something the screen must still show after rotation; that's state.
- Navigation is always a side effect. The ViewModel never holds a `Navigator`; the route composable maps the side effect to a navigation callback (gourd-mobile-navigation). That keeps the ViewModel testable with `expectSideEffect`.
- Default `SideEffectMode.FAN_OUT` delivers each effect to one collector, cached until someone collects. Collect side effects in exactly one place: the route composable.

**Dependencies**
- Constructor parameters are use cases (and, on Android, `SavedStateHandle` or an assisted NavKey). Never a `*Repository`, `*DataSource` or `*Dao`, and no imports of them; the `architecture` gate in `gourd verify` fails on either.
- Validation and business rules go in use cases too. The ViewModel decides what the screen shows, not what the business allows.

**Errors**
- Orbit doesn't catch exceptions. Use cases return typed results (`DataResult`, see gourd-mobile-data), so ViewModels branch on values instead of try/catch.
- If you must catch, never swallow `CancellationException`. `runCatching` catches it; prefer catching specific exception types.
- Set a logging `exceptionHandler` once at startup with `Orbit.configureDefaults { exceptionHandler = CoroutineExceptionHandler { _, t -> logger.error(t) } }` so unexpected failures are visible. Tests ignore global defaults.

**Lifecycle and saved state**
- The container lives in `viewModelScope`. Save only small UI state (ids, a selected tab) through `SavedStateHandle`; reload data from repositories.

## Connecting the UI

```kotlin
@Composable
internal fun ProfileRoute(
    viewModel: ProfileViewModel,
    onOpenEdit: (userId: String) -> Unit,
    onShowMessage: (UiText) -> Unit,      // the app scaffold shows it in its snackbar host
) {
    val state by viewModel.collectAsState()
    viewModel.collectSideEffect { effect ->
        when (effect) {
            is ProfileSideEffect.OpenEdit -> onOpenEdit(effect.userId)
            is ProfileSideEffect.ShowMessage -> onShowMessage(effect.message)
        }
    }
    ProfileScreen(state = state, onEditClick = viewModel::onEditClick, onRetryClick = viewModel::onRetryClick)
}
```

`UiText` is a small sealed type in `:core:designsystem` (a string resource or raw text) with a `@Composable asString()`, so ViewModels never hold a `Context` or resolved strings.

`collectAsState()` and `collectSideEffect {}` are lifecycle-aware (they collect while the UI is at least STARTED). Only the route touches the ViewModel; `ProfileScreen` is stateless and previewable.

## Tests

Every intent and the onCreate path get an Orbit test with `testWithInternalState`, built with real use cases on fake repositories. See gourd-mobile-testing.

## Platform details

- Android (Hilt, assisted injection for NavKey arguments, Parcelable saved state): `references/android.md`
- KMP (Koin, common ViewModel, kotlinx.serialization saved state): `references/kmp.md`
