# Turbine

`app.cash.turbine:turbine` (multiplatform). Use it for any `Flow` that isn't a ViewModel: repositories, data sources, use cases, and fakes that record calls.

```kotlin
@Test
fun `emits cached user then refreshed user`() = runTest {
    val repo = DefaultUserRepository(local = FakeUserDao(cached), remote = FakeUserApi(fresh), dispatchers = TestDispatchers(this))

    repo.observeCurrentUser().test {
        assertEquals(cached.toDomain(), awaitItem())
        repo.refresh()
        assertEquals(fresh.toDomain(), awaitItem())
        cancelAndIgnoreRemainingEvents()      // the DB flow never completes on its own
    }
}
```

- `awaitItem()`, `awaitComplete()`, `awaitError()`, `expectNoEvents()`, `skipItems(n)`.
- End with `awaitComplete()` for finite flows. For infinite ones (`StateFlow`, database observation) `cancelAndIgnoreRemainingEvents()` is fine once you've asserted what matters.
- Several flows at once: `turbineScope { val a = flowA.testIn(backgroundScope); val b = flowB.testIn(backgroundScope); ... }`.
- `StateFlow` conflates: two quick updates may arrive as one. Assert the final value, or test the upstream flow.

## Recording calls in fakes

A standalone `Turbine<T>()` is a channel you can assert on, which keeps fakes simple:

```kotlin
class FakeAnalytics : Analytics {
    val events = Turbine<AnalyticsEvent>()
    override fun track(event: AnalyticsEvent) { events.add(event) }
}

// in a test
assertEquals(AnalyticsEvent("profile_viewed"), analytics.events.awaitItem())
analytics.events.expectNoEvents()
```
