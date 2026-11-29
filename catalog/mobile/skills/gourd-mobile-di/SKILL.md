---
name: gourd-mobile-di
description: "Use whenever a class needs a dependency, a new implementation must be bound to an -api interface, a ViewModel needs constructor arguments or NavKey parameters, or the dependency graph fails at compile or start time in the Android or KMP app. Android uses Dagger through Hilt; KMP uses Koin. Covers modules per layer, scopes, multibinding graph providers, and how DI respects the api/impl split."
---

# Dependency injection

The dependency graph mirrors the module graph (gourd-mobile-modules):

- `-api` modules declare interfaces and models. **No DI framework code** in them, so they stay plain Kotlin and any implementation can be bound.
- Each impl module binds its own implementations to its own `-api` interfaces, in one DI module, and keeps the implementation classes `internal`.
- Only the app assembles the graph: it depends on every impl module so their bindings are visible.
- ViewModels receive use cases, never repositories (gourd-mobile-domain).
- Constructor injection everywhere. No service locators in business code, no `lateinit var` injected fields outside Android entry points (activities, services).

| | Android native | Kotlin Multiplatform |
| --- | --- | --- |
| Framework | Dagger via Hilt (`com.google.dagger:hilt-android`, KSP) | Koin 4.2 (`koin-core`, `koin-compose-viewmodel`, `koin-compose-navigation3`) |
| Binding an implementation | `@Binds` in an `@InstallIn` module | `singleOf(::DefaultUserRepository) bind UserRepository::class` |
| Use case | `@Inject constructor` on the class; `@Binds` for middleware use case interfaces | `factoryOf(::UpdateUserNameUseCase)` |
| ViewModel (use cases only) | `@HiltViewModel` + `@Inject constructor`; `hiltViewModel()` | `viewModelOf(::ProfileViewModel)`; `koinViewModel()` |
| NavKey arguments | Assisted injection (`@AssistedInject`, `creationCallback`) | `viewModel { (key: K) -> ... }` + `parametersOf(key)` |
| Graph providers | `@Binds @IntoSet NavGraphProvider` | `navigation<Key> { }` entries in the feature's Koin module |
| Graph checks | Compile time (Dagger) | Koin Compiler Plugin at compile time, or a `verify()` test |

## Scopes

- **Singleton** for stateless services and repositories that cache (one instance app-wide).
- **Activity-retained** (Android) for navigation state: the `Navigator` and graph providers.
- **ViewModel** scope comes from the ViewModel itself; don't inject per-screen state elsewhere.
- **Unscoped / factory** for cheap stateless helpers (mappers, formatters).

Scope the implementation, not the interface, and only as wide as the state it holds requires.

## Core modules and DI

Core modules are self-contained, so they don't install DI modules of their own unless they need to. The usual pattern: core exposes classes with plain constructors (or `@Inject constructor` on Android), and the app's DI module provides them with their configuration (base URL, logger adapter, `DispatcherProvider`). Cross-core wiring, such as giving `:core:network` a logger backed by `:core:logger`, happens only in the app.

## Environment configuration

The app provides an `AppConfig` (API base URL, analytics destination, feature flag defaults) for the current environment. Libraries and features inject it; they never read flavors or build config themselves.

## Testing

Unit tests don't use DI: construct the class with fakes. One app-level check proves the graph is complete: Dagger fails the build on its own; on KMP, add the Koin Compiler Plugin or a `verify()` test over the app's modules.

## Platform details

- Android native (Hilt modules, assisted injection, internal bindings): `references/android.md`
- KMP (Koin modules per layer, startup on Android and iOS, compiler plugin): `references/kmp.md`
