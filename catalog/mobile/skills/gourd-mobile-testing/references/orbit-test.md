# orbit-test (Orbit 12.x)

`testImplementation("org.orbit-mvi:orbit-test:<orbit version>")` (KMP: `commonTest`). It runs the real container on the `runTest` scheduler and records every state and side effect through Turbine.

## Entry points

| Function | Use when |
| --- | --- |
| `testWithInternalState(this) { }` | The host's internal and external state are the same type, or you assert internal state. **The default.** |
| `testWithExternalState(this) { }` | The host maps state with `transformState` and you assert what the UI sees. |
| `testWithInternalAndExternalState(this) { }` | You need both. |

`test(this) { }` and `expectInitialState()` are deprecated since 12.0. Don't use them.

## The pattern

```kotlin
class ProfileViewModelTest {

    private val users = FakeUserRepository()

    // Real use cases on top of the fake: the ViewModel never sees a repository.
    private fun viewModel() = ProfileViewModel(ObserveCurrentUserUseCase(users), RefreshUserUseCase(users))

    @Test
    fun `shows the current user`() = runTest {
        users.currentUser = flowOf(User(id = "1", name = "Ada", avatarUrl = null))   // finite fake flow

        viewModel().testWithInternalState(this) {
            val onCreate = runOnCreate()                    // only because onCreate is what we're testing

            expectInternalState { copy(isLoading = false, userId = "1", name = "Ada") }
            onCreate.cancel()                               // repeatOnSubscription keeps the intent alive
        }
    }

    @Test
    fun `edit click opens the editor`() = runTest {
        viewModel().testWithInternalState(this, initialState = ProfileState(isLoading = false, userId = "1", name = "Ada")) {
            containerHost.onEditClick()

            expectSideEffect(ProfileSideEffect.OpenEdit(userId = "1"))
        }
    }

    @Test
    fun `shows an error when refresh fails`() = runTest {
        users.refreshResult = DataResult.Failure(DataError.Network)

        viewModel().testWithInternalState(this, initialState = ProfileState(isLoading = false)) {
            containerHost.onRetryClick()

            expectInternalState { copy(isLoading = true) }
            expectInternalState { copy(isLoading = false, error = ProfileError.Offline) }
        }
    }
}
```

## The API

- `initialState = ...` seeds the container. Omit it to use the real initial state. The initial state is asserted automatically (`TestSettings(autoCheckInitialState = false)` turns that off).
- `runOnCreate()` runs the `orbitContainer { }` onCreate lambda. It doesn't run on its own in tests. Call it once, before any intent, and only in tests about onCreate; other tests seed the state instead.
- `containerHost.someIntent()` calls an intent. It returns a `Job`.
- `expectInternalState { copy(...) }` asserts the next state as a change from the previous one. `expectInternalState(expected)` asserts an exact value. External-state variants: `expectExternalState`.
- `awaitInternalState()` returns the next state for custom assertions (`assertIs<Ready>(awaitInternalState())`).
- `expectSideEffect(effect)` / `awaitSideEffect()`.
- `expectNoItems()` asserts nothing was emitted.
- `skipItems(n)` skips states or effects you don't care about in this test.
- `cancelAndIgnoreRemainingItems()` is the last resort.

## Strictness

The test fails if any state or side effect is left unconsumed, or if an intent is still running at the end. For intents that only touch a dependency and emit nothing, join them:

```kotlin
val job = containerHost.onLogoutClick()
job.join()
assertTrue(session.loggedOut)
```

Intents that use `repeatOnSubscription` never finish on their own, even when their flow completes, because they wait for the next subscriber. Keep the `Job` from `runOnCreate()` (or the intent call) and `cancel()` it once you've asserted what you need.

## Virtual time

Inside `runTest`, delays are skipped. To step through time (debounce, polling), pass a separate `TestScope` and advance it:

```kotlin
@Test
fun `searches after the debounce`() = runTest {
    val scope = TestScope()
    SearchViewModel(SearchUseCase(fakeSearchRepository)).testWithInternalState(scope) {
        containerHost.onQueryChange("ad")
        scope.advanceTimeBy(301)
        expectInternalState { copy(results = persistentListOf("Ada")) }
    }
}
```
