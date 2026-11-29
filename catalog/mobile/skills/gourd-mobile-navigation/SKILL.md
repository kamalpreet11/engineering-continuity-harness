---
name: gourd-mobile-navigation
description: "Use whenever a screen is added, a screen opens another screen, a feature needs to navigate into a different feature, a deep link is added, or the back stack behaves wrongly in the Android or KMP app. Covers the single-activity Navigation 3 setup, NavKeys in feature -api modules, NavGraphProvider contributions from each feature, the Navigator, ViewModel scoping per entry, and NavKey serialization on iOS."
---

# Navigation

One activity (Android) or one root composable (KMP), one back stack, one `NavDisplay`. Each feature contributes its own destinations to that single graph through a **graph provider**, so the app module never lists screens and features never reference each other's implementations.

Library: **Navigation 3** (`androidx.navigation3` on Android, `org.jetbrains.androidx.navigation3` on Compose Multiplatform). The back stack is a plain observable list of `NavKey`s that we own.

## The pieces

| Piece | Lives in | What it is |
| --- | --- | --- |
| `NavKey`s | `:feature:<x>-api` | `@Serializable` destination keys, with their arguments as properties |
| `Navigator` | `:core:navigation` | `goTo(key)`, `goBack()`, `replaceAll(...)` on the app's back stack |
| `NavGraphProvider` | interface in `:core:navigation`, implementations in `:feature:<x>` | Registers the feature's entries: which composable a key shows |
| `NavDisplay` | `:app` (KMP: `:composeApp`) | Renders the back stack using every contributed provider |

```kotlin
// :core:navigation
class Navigator {
    private var backStack: MutableList<NavKey>? = null

    fun attach(stack: MutableList<NavKey>) { backStack = stack }
    fun detach(stack: MutableList<NavKey>) { if (backStack === stack) backStack = null }

    fun goTo(key: NavKey) { checkNotNull(backStack) { "Navigator not attached" }.add(key) }
    fun goBack() { backStack?.removeLastOrNull() }
    fun replaceAll(vararg keys: NavKey) { checkNotNull(backStack).apply { clear(); addAll(keys) } }
}

interface NavGraphProvider {
    fun EntryProviderScope<NavKey>.register()
}
```

The app creates the back stack with `rememberNavBackStack(...)` so it survives configuration changes and process death, and attaches the `Navigator` to it. Entries navigate through the `Navigator`; nothing else mutates the back stack.

## Rules

- **Keys are the feature's public API.** Put them in `-api`, `@Serializable`, implementing `NavKey`. Arguments are small values (ids, enums), never whole objects; the destination loads what it needs.
- **One provider per feature**, in its impl module, registered with DI (`@IntoSet` on Android, the Koin `navigation<T>` DSL on KMP). Adding a feature never edits the app's navigation code.
- **Cross-feature navigation**: feature A depends on `:feature:b-api` and calls `navigator.goTo(BKey(...))`. It never depends on `:feature:b`.
- **ViewModels don't navigate.** They post a side effect (gourd-mobile-orbit-mvi); the route maps it to a callback; the provider wires the callback to the `Navigator`. That keeps ViewModels testable without navigation.
- **Per-entry ViewModels**: `NavDisplay` gets `entryDecorators = listOf(rememberSaveableStateHolderNavEntryDecorator(), rememberViewModelStoreNavEntryDecorator())`, so each entry has its own ViewModel and saved state, cleared when it leaves the back stack.
- **Deep links** map a URI to a full back stack (for example `[Home, Profile, EditProfile(id)]`), contributed by the feature that owns the destination.
- **Adaptive layouts** (list-detail on tablets) use Navigation 3 scenes and entry metadata, not separate graphs.
- Bottom tabs: one back stack per tab is a design decision; record it in an ADR when you add tabs.

## Testing

- ViewModel: assert the navigation side effect with orbit-test (`expectSideEffect(ProfileSideEffect.OpenEdit(userId = "1"))`).
- `Navigator`: plain class; unit-test anything non-trivial (replace, deep link back stacks).
- The wiring (provider → screen) is covered by the Maestro smoke flow for the journey.

## Platform details

- Android (Hilt multibinding, activity setup, deep links): `references/android.md`
- KMP (Koin `navigation<T>`, `koinEntryProvider`, NavKey serializers for iOS): `references/kmp.md`

The official Android `navigation-3` skill (github.com/android/skills) covers migrating an existing Navigation 2 app.
