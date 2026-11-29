# kotlinx-coroutines-test

- Every coroutine test is `= runTest { }`. Delays are skipped on its virtual clock.
- `StandardTestDispatcher` (the default inside `runTest`) queues work until the test yields or calls `advanceUntilIdle()` / `runCurrent()`. Use it so ordering is explicit.
- `UnconfinedTestDispatcher` runs coroutines eagerly. Use it for collectors that must start before the code under test emits.
- `advanceTimeBy(ms)` and `advanceUntilIdle()` move virtual time; `currentTime` reads it.
- Long-running collectors started by the test go in `backgroundScope`, which is cancelled when the test ends.

## Dispatchers

Production code takes dispatchers from `:core:coroutines`:

```kotlin
interface DispatcherProvider {
    val main: CoroutineDispatcher
    val io: CoroutineDispatcher
    val default: CoroutineDispatcher
}
```

Tests pass one that returns the test dispatcher for all three:

```kotlin
class TestDispatchers(scope: TestScope) : DispatcherProvider {
    private val d = StandardTestDispatcher(scope.testScheduler)
    override val main = d; override val io = d; override val default = d
}
```

## Dispatchers.Main

`viewModelScope` uses `Dispatchers.Main.immediate`, which doesn't exist on the JVM test host. Replace it for each test with the `MainDispatcherRule` from `:core:testing` (Android) or `Dispatchers.setMain` / `resetMain` in `@BeforeTest` / `@AfterTest` (KMP). orbit-test sets its own dispatcher for the container, but other `viewModelScope` work still needs Main.
