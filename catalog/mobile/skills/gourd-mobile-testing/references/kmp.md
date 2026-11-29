# Test setup on Kotlin Multiplatform

- Tests in `commonTest` with `kotlin.test` (`@Test`, `assertEquals`), so they run on JVM/Android host and iOS. `unitTests` runs `allTests`.
- Dependencies in `commonTest`: `kotlin("test")`, `kotlinx-coroutines-test`, `turbine`, `orbit-test`, the `-testing` modules you need.
- `Dispatchers.Main`: set and reset in each test class:

```kotlin
@BeforeTest fun setUp() = Dispatchers.setMain(UnconfinedTestDispatcher())
@AfterTest fun tearDown() = Dispatchers.resetMain()
```

- Fakes for `:middleware:user-api` live in `:middleware:user-testing` (`commonMain` of that module).
- Compose UI tests in `commonTest` use `runComposeUiTest { }` (add `compose.uiTest` to `commonTest`).
- Koin isn't used in unit tests; construct classes directly. Add one test per app that calls `verify()` on the assembled Koin modules (or rely on the Koin Compiler Plugin) so missing definitions fail the build.
