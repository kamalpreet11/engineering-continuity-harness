---
name: gourd-mobile-domain
description: "Use whenever a ViewModel in the Android or KMP app needs data or needs to do something: loading, observing, saving, validating, combining data from several services. ViewModels never use a repository, data source or DAO directly; they call use cases. Use this to write, place, inject and test use cases, and to fix an 'architecture' failure from gourd verify."
---

# Use cases

**A ViewModel never deals with a repository.** It calls use cases, and only use cases call repositories. `gourd verify` enforces this: a ViewModel that takes or imports a `*Repository`, `*DataSource` or `*Dao` fails the `architecture` check, on Android and KMP alike.

Why: the ViewModel stays about presentation (state, intents, side effects), while business rules (validation, combining sources, deciding what to save) live in small classes that are easy to test, reuse between screens, and keep identical on Android and iOS.

```
ViewModel  ──▶  use cases  ──▶  repositories (middleware -api)  ──▶  data sources (middleware impl)
```

## Writing one

One class per action. The name is what it does, a verb first: `ObserveCurrentUserUseCase`, `UpdateUserNameUseCase`, `AddToCartUseCase`, `ValidateEmailUseCase`. One public `operator fun invoke`, so call sites read like functions.

```kotlin
internal class ObserveCurrentUserUseCase(
    private val users: UserRepository,
) {
    operator fun invoke(): Flow<User> = users.observeCurrentUser()
}

internal class UpdateUserNameUseCase(
    private val users: UserRepository,
) {
    suspend operator fun invoke(name: String): DataResult<User> {
        val trimmed = name.trim()
        if (trimmed.isEmpty()) return DataResult.Failure(DataError.Validation("name"))
        return users.updateName(trimmed)
    }
}
```

- **Return** a `Flow<T>` for streams and `DataResult<T>` for one-shot work, like repositories (gourd-mobile-data). Never throw for expected failures.
- **Main-safe and platform-free**: no Android, UIKit or Compose types, no `Context`, no dispatchers in the signature. Repositories already switch threads; a use case that does heavy computing itself switches with an injected `DispatcherProvider`.
- **Stateless**: no fields that change. A use case can be created per injection.
- **Pass-through use cases are fine.** `ObserveCurrentUserUseCase` above only forwards a call. Keep it anyway: the rule stays simple and enforceable, and logic has an obvious home when it arrives.
- **Combine, don't chain ViewModels**: a use case can depend on several repositories or on other use cases (`GetCheckoutSummaryUseCase` uses `ObserveCartUseCase` and `GetShippingOptionsUseCase`).

## Where they live

| Used by | Lives in | Visibility |
| --- | --- | --- |
| One feature | `feature/<x>/.../domain/` in the feature impl | `internal` class |
| Several features | interface in `middleware/<x>-api/.../domain/`, implementation in `middleware/<x>/.../domain/` | interface public, implementation `internal` |

Start in the feature. Move a use case to middleware the second time another feature needs it, with its interface in `-api` so features still depend only on `-api` modules (gourd-mobile-modules).

## Injecting them

- Android (Hilt): `internal class UpdateUserNameUseCase @Inject constructor(private val users: UserRepository)`. No module needed for concrete classes; middleware use cases bind their interface with `@Binds` like repositories.
- KMP (Koin): `factoryOf(::UpdateUserNameUseCase)` in the feature's Koin module; middleware ones `factoryOf(::DefaultUpdateUserNameUseCase) bind UpdateUserNameUseCase::class`.
- The ViewModel's constructor lists use cases only:

```kotlin
internal class ProfileViewModel(
    private val observeCurrentUser: ObserveCurrentUserUseCase,
    private val refreshUser: RefreshUserUseCase,
) : ViewModel(), OrbitContainerHost<ProfileState, ProfileState, ProfileSideEffect>
```

## Testing

- **Use case tests** with the repository fakes from the `-api`'s fixtures: each rule, each error, each mapping. Turbine for `Flow`s (gourd-mobile-testing).
- **ViewModel tests** build the real use cases on top of the same fakes: `ProfileViewModel(ObserveCurrentUserUseCase(fakeUsers), RefreshUserUseCase(fakeUsers))`. That tests the screen's behaviour end to end without mocking, and keeps one set of fakes. Fake a use case only when its own setup would drown the test, and then implement its interface (middleware use cases) or wrap it in a `fun interface` seam.

## Fixing an `architecture` failure

The message names the ViewModel and the type (`ProfileViewModel takes UserRepository`). Add a use case for each repository call the ViewModel makes, inject the use cases instead, and move any logic that was in the ViewModel into them. Don't rename the repository to dodge the check.
