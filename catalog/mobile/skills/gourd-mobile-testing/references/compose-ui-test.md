# Compose UI and screenshot tests

## Test the stateless screen

UI tests target `ProfileScreen(state, callbacks)`, not the route, so they need no ViewModel, DI or network.

```kotlin
@Test
fun `shows retry when offline`() = runComposeUiTest {       // KMP: androidx.compose.ui.test.runComposeUiTest
    var retried = false
    setContent {
        AppTheme {
            ProfileScreen(state = ProfileState(isLoading = false, error = ProfileError.Offline), onEditClick = {}, onRetryClick = { retried = true })
        }
    }
    onNodeWithTag("profile-retry-button").performClick()
    assertTrue(retried)
}
```

On Android you can also use `createComposeRule()` with Robolectric for host tests.

- Find nodes by test tag (`Modifier.testTag("screen-element")`) or by semantics (role, content description). Not by text that copywriters change.
- Assert behaviour (a callback fired, a node is shown), not layout details.

## Screenshot tests

Each design-system component and each screen state worth seeing gets a screenshot test, light and dark, at font scale 1.0 and 1.5. Roborazzi runs on the JVM host (Android, and Compose Multiplatform desktop); Android's Compose Preview Screenshot Testing renders existing `@Preview`s. Pick one per project and record it in an ADR. Recorded images are committed; a diff fails the build until someone re-records on purpose.
