---
name: gourd-mobile-coroutines
description: "Use when writing asynchronous Kotlin in the Android or KMP app: suspend functions, Flow, StateFlow/SharedFlow, choosing a dispatcher, launching work that outlives a screen, cancellation, timeouts, retries, or combining flows. Use it whenever you're about to type launch, async, withContext, GlobalScope, Dispatchers.IO, stateIn or shareIn."
---

# Coroutines and Flow

## Ownership

- Every coroutine has an owner whose lifetime bounds it. ViewModel work runs in Orbit intents (inside `viewModelScope`). App-wide work that must outlive a screen (sync, upload) runs in an injected `@ApplicationScope CoroutineScope` provided by the app, built on `SupervisorJob()`.
- Never `GlobalScope`, never `runBlocking` outside tests and `main()`, never a `CoroutineScope(...)` created ad hoc inside a class.
- Repositories expose `suspend fun` for one-shot work and `Flow` for streams. They don't launch coroutines of their own unless they own an injected scope for that purpose.

## Dispatchers

- Inject `DispatcherProvider` from `:core:coroutines`; never hard-code `Dispatchers.IO` / `Default`. It's what lets tests run on the virtual clock.
- **Main-safety**: every `suspend fun` is safe to call from Main. The function that does blocking I/O or heavy CPU work switches context itself with `withContext(dispatchers.io)`; callers never do.
- `Dispatchers.IO` exists on Kotlin/Native too (`import kotlinx.coroutines.IO` in common code).

## Flow

- Cold `Flow` by default. Convert to hot only at the boundary that needs sharing: `stateIn(scope, SharingStarted.WhileSubscribed(5_000), initial)` or `shareIn(...)`.
- Database and preferences observation is a `Flow` that never completes. Collect it in an Orbit intent inside `repeatOnSubscription { }`.
- Use `map`, `combine`, `distinctUntilChanged`, `flatMapLatest` rather than collecting inside collecting.
- `catch { }` upstream for expected failures and emit a value (a `DataResult.Failure`), so collectors don't crash.
- Don't expose `MutableStateFlow` / `MutableSharedFlow`; expose the read-only type.
- Debounce user input with `debounce` on a flow (search), not with `delay` in intents.

## Cancellation and errors

- Cancellation is cooperative. Long loops call `ensureActive()` or a suspending function.
- Never swallow `CancellationException`. `runCatching { }` and `catch (e: Exception)` both catch it; rethrow it, or catch only the specific exceptions you expect.
- Use `supervisorScope` when one child's failure shouldn't cancel its siblings; `coroutineScope` when it should.
- `withTimeout` throws; `withTimeoutOrNull` returns null. Prefer the second at boundaries.
- Retries: `retryWhen` with a bounded count and backoff, only for idempotent operations.

## Parallel work

`coroutineScope { val a = async { loadA() }; val b = async { loadB() }; combine(a.await(), b.await()) }`. If one fails, the other is cancelled and the error propagates.

## Testing

See gourd-mobile-testing (`references/coroutines-test.md`): `runTest`, the test dispatcher via `DispatcherProvider`, `backgroundScope` for infinite collectors.
