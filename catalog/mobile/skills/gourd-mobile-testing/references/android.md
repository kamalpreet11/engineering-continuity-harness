# Test setup on Android native

- Unit tests in `src/test`, JUnit 4 (or JUnit 5 with the android-junit5 plugin; pick one in an ADR). `unitTests` runs `testDebugUnitTest`.
- `:core:testing` provides `MainDispatcherRule`:

```kotlin
class MainDispatcherRule(val dispatcher: TestDispatcher = UnconfinedTestDispatcher()) : TestWatcher() {
    override fun starting(description: Description) = Dispatchers.setMain(dispatcher)
    override fun finished(description: Description) = Dispatchers.resetMain()
}
```

- Fakes for `:middleware:user-api` live in `middleware/user-api/src/testFixtures/kotlin/`; consumers use `testImplementation(testFixtures(projects.middleware.userApi))`.
- Compose UI host tests: Robolectric + `createComposeRule()`. Device tests (`src/androidTest`) only for what can't run on the host.
- Hilt isn't used in unit tests: construct the ViewModel directly with fakes.
