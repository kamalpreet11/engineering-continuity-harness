---
name: gourd-mobile-new-module
description: "Use when the Android or KMP app needs a new Gradle module: a new feature (screens a user navigates to), a new middleware service (data or capability shared by features), or a new core building block. Creates the -api and impl pair or the core module, applies the convention plugin, registers it, wires DI and navigation into the app, and adds the first tests and docs. Use it even when the request is just 'add a settings screen' and no settings feature exists yet."
---

# Add a module

Read gourd-mobile-modules first if you haven't; it decides whether this is core, middleware or a feature. Work on a branch with a plan (gourd-task).

## 1. Decide the kind and name

- Feature: something users navigate to. Name it for what the user does or sees: `profile`, `checkout`, `onboarding`.
- Middleware: a capability or data several features need: `user`, `auth`, `config`, `preferences`.
- Core: generic, app-agnostic, no internal dependencies: `logger`, `network`, `storage`.
- Check it doesn't exist already under another name (`ls core middleware feature`). Lowercase, kebab-case, singular.

## 2. Create the folders and build files

| Kind | Modules | Convention plugin (Android / KMP) |
| --- | --- | --- |
| Feature | `feature/<name>-api`, `feature/<name>` | `acme.feature.api` + `acme.feature.impl` / `acme.kmp.feature.api` + `acme.kmp.feature.impl` |
| Middleware | `middleware/<name>-api`, `middleware/<name>` (KMP: also `middleware/<name>-testing`) | `acme.middleware.api` + `acme.middleware.impl` / `acme.kmp.middleware.*` |
| Core | `core/<name>` | `acme.core` / `acme.kmp.core` |

Each `build.gradle.kts` is the plugin plus the module's own dependencies (gourd-mobile-build-logic). Add the modules to `settings.gradle.kts` (`include(":feature:<name>-api", ":feature:<name>")`). Package names follow the path: `com.acme.feature.<name>` and `com.acme.feature.<name>.api`.

## 3. Fill the -api

- Feature: the `NavKey`s (sealed per feature on KMP), and only the interfaces other features genuinely need.
- Middleware: the repository or service interface, domain models, error types. Plus fakes in `testFixtures` (Android) or the `-testing` module (KMP).
- No DI code, no implementation.

Templates: `references/templates.md`.

## 4. Fill the impl

- Feature: use cases in `domain/` (gourd-mobile-domain), one Orbit ViewModel per screen that depends only on those use cases (gourd-mobile-orbit-mvi), route + stateless screen (gourd-mobile-compose-ui) built from design-system components, the graph provider (gourd-mobile-navigation), the DI module (gourd-mobile-di). Use **gourd-mobile-new-screen** for each screen.
- Middleware: the implementation, data sources, DTOs and mappers (gourd-mobile-data), the DI module.
- Everything `internal` except the DI module.

## 5. Wire it into the app

- Android: add `implementation(projects.feature.<name>)` to `:app`. Hilt picks up the DI module; the `@IntoSet` graph provider appears in the `NavDisplay` automatically.
- KMP: add the impl to `:composeApp`'s `commonMain` dependencies and its Koin module value to `appModules`.
- Features that navigate here depend on `:feature:<name>-api` and call `navigator.goTo(...)`.

## 6. Tests and gates

- At least one ViewModel test per screen (orbit-test) or one repository test (Turbine) before the implementation (gourd-tdd).
- `./gradlew :feature:<name>:unitTests assertModuleGraph`, then `.gourd/bin/gourd verify`.
- If `assertModuleGraph` fails, fix the dependency, not the rule.

## 7. Docs

- ADR for a new middleware or core module (gourd-adr); a new feature needs one only if it brings a new dependency or pattern.
- Update `docs/architecture/overview.md` (module diagram) and, for features, the wiki page for the journey.
- If the feature emits analytics events, add them to `docs/analytics/events.yaml` (gourd-analytics).
