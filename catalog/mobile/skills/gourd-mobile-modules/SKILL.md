---
name: gourd-mobile-modules
description: "Use whenever you create, move, split or add a dependency between Gradle modules in the Android or KMP app: deciding if code belongs in core, middleware or a feature, splitting a module into -api and impl, adding implementation(projects...) lines, or fixing an assertModuleGraph failure. Read it before touching settings.gradle.kts or any module's dependencies block."
---

# Module structure

The app is split into three layers of Gradle modules, plus the app module that wires them together. The rules exist so that any feature can be built, tested and changed without touching another one, and so that build times stay flat as the app grows. `assertModuleGraph` (see gourd-mobile-build-logic) fails the build when a rule is broken, so follow them from the first line.

```
app/                      wiring only: entry point, DI root, NavDisplay       (KMP: composeApp + androidApp + iosApp)
core/<name>/              self-contained building blocks; depend on nothing internal
middleware/<name>-api/    public contract of an app service (interfaces, models)
middleware/<name>/        private implementation of that service
feature/<name>-api/       public contract of a feature (NavKeys, small interfaces)
feature/<name>/           private implementation: screens, ViewModels, DI, graph provider
build-logic/              convention plugins
```

Gradle paths follow the folders: `:core:network`, `:middleware:user-api`, `:middleware:user`, `:feature:profile-api`, `:feature:profile`. Use typesafe project accessors (`projects.middleware.userApi`).

## The layers

**core** holds building blocks every app needs and no app owns: `logger`, `network`, `navigation`, `designsystem`, `coroutines` (dispatchers), `storage`, `analytics` (the `track()` wrapper), `testing` (test helpers, test-only). A core module depends on **no other internal module**, not even another core module. That keeps each one reusable and lets it build in parallel. When one core module needs another's behaviour, it declares a small interface or lambda for it, and the app wires the two together. Example: `core:network` takes a `fun interface HttpLogger` instead of depending on `core:logger`; the app passes a logger-backed implementation.

**middleware** holds the services the app is built on: `auth`, `session`, `user`, `config` (remote config, feature flags), `preferences`, `sync`. Each is a pair:
- `<name>-api`: interfaces, domain models, errors, and interfaces for use cases several features share. No DI annotations, no Android framework types unless unavoidable, no implementation.
- `<name>`: the implementation, data sources, DTOs, mappers and DI bindings. Everything is `internal` except the DI module.

**feature** holds what users see: `profile`, `settings`, `checkout`. Same pair:
- `<name>-api`: the feature's `NavKey`s and any interface another feature needs (for example a `ProfileCardProvider`). Keep it tiny.
- `<name>`: screens, ViewModels, the feature's use cases (`domain/`), the graph provider and DI. Everything `internal` except the DI module. ViewModels call use cases; use cases call `-api` repositories (gourd-mobile-domain).

## Dependency rules

| Module | May depend on | Never on |
| --- | --- | --- |
| `:app` | everything (it wires impls into the DI graph) | |
| `:feature:<x>` | its own `-api`, other `:feature:*-api`, `:middleware:*-api`, `:core:*` | any other impl (`:feature:<y>`, `:middleware:<y>`) |
| `:feature:<x>-api` | `:core:*`, `:middleware:*-api`, other `-api` when a key needs a shared type | any impl |
| `:middleware:<x>` | its own `-api`, other `:middleware:*-api`, `:core:*` | any impl, anything under `:feature` |
| `:middleware:<x>-api` | `:core:*`, other `:middleware:*-api` | any impl, anything under `:feature` |
| `:core:<x>` | external libraries only | any internal module |

Test-only helpers are the one exception: fakes for an `-api` live in that module's `testFixtures` (Android) or in a `<name>-testing` module (KMP), and are only ever added with `testImplementation`.

Why impl never depends on impl: the moment `:feature:profile` imports a class from `:feature:settings`, a change in settings rebuilds and can break profile, and the two can no longer be owned, tested or removed separately. Going through `-api` keeps the contract explicit and small.

## Where does this code go?

1. Is it UI that a user navigates to? → a feature.
2. Is it a capability several features need (data, session, config)? → middleware, with its interface in `-api`.
3. Is it generic and app-agnostic (could be copied into another app unchanged)? → core.
4. Is it a visual component or token? → `core:designsystem` (gourd-mobile-design-system).
5. Do two features need to talk? → one feature's `-api` exposes a `NavKey` or an interface; the other depends on that `-api` only.

When a module grows past one clear responsibility, split it. When two modules always change together, merge them. Record either choice in an ADR (gourd-adr).

## Visibility

Default to `internal` in every impl module. A public class in an impl module is a leak: nothing outside should be able to name it, because nothing outside may depend on the module except `:app`. The only public declarations in an impl module are its DI module (Hilt) or Koin `module` value, and on Android the graph-provider binding inside it.

## Adding a module

Use **gourd-mobile-new-module**: it creates the folders, applies the right convention plugin, registers the module in `settings.gradle.kts` and wires it into the app. Then add an ADR and update `docs/architecture/`.

## Fixing an `assertModuleGraph` failure

The message names the edge (`:feature:profile -> :feature:settings`). Don't loosen the rule. Move the shared piece into `:feature:settings-api` (a `NavKey` or interface) or into middleware, depend on that, and bind the implementation in DI.

## Platform details

- Android native: `references/android.md`
- Kotlin Multiplatform: `references/kmp.md`
